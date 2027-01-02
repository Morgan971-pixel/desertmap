"""Cut the map shapes for the scrolling story into small files under site/data/story/.

Usage: uv run python scripts/export_story_data.py <folder with the Census zip files>

Census files (www2.census.gov/geo/tiger): GENZ2010/gz_2010_{01,21,24,47}_140_00_500k.zip and
gz_2010_us_040_00_20m.zip; TIGER2011 ROADS and AREAWATER for the counties below, and
RAILS/tl_2011_us_rails.zip.
"""
import json
import math
import sys
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from shapely.geometry import box

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "data" / "story"
CITIES = {  # slug: (city, state, state code, counties)
    "birmingham": ("Birmingham", "AL", "01", ["01073"]),
    "louisville": ("Louisville", "KY", "21", ["21111"]),
    "nashville": ("Nashville", "TN", "47", ["47037"]),
    "baltimore": ("Baltimore", "MD", "24", ["24510", "24005"]),
}
# The opening pair, left then right as on the map: two Birmingham tracts with most of their land graded, one D and one A.
PAIR = [1073003900, 1073010802]
GRADES = list("ABCD")
CITY_W = 10000  # city sheets are this many units wide
US_W = 60000  # dot coordinates are stored as 16-bit integers


def graded_tracts() -> pd.DataFrame:
    """Predictions for every tract with an A to D grade, same filter as notebook 05."""
    holc = pd.read_csv(ROOT / "data/raw/holc_tract_crosswalk.csv")
    pred = pd.read_parquet(ROOT / "outputs/tract_predictions_shap.parquet")
    return pred.merge(holc[holc.holc_grade.isin(GRADES)], on="CensusTract")


def coords(ring, place) -> list:
    return [v for c in ring for v in place(c)]


def rings(geom, place, tol) -> list:
    geom = geom.simplify(tol)
    polys = [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon" and not g.is_empty]
    return [coords(r.coords, place) for g in polys for r in [g.exterior, *g.interiors]]


def strokes(df, frame, place, tol=0.00015) -> list:
    return [
        coords(part.coords, place)
        for g in df.clip(frame).geometry.simplify(tol)
        for part in getattr(g, "geoms", [g])
        if part.geom_type == "LineString" and part.length > 0.0008
    ]


def export_city(slug, zf, areas, rails, pred, owner) -> tuple:
    city, st, fips, counties = CITIES[slug]
    a = areas[(areas.city == city) & (areas.state == st) & areas.grade.isin(GRADES)].copy()
    a["geometry"] = a.geometry.buffer(1e-6)  # degrees; only closes hairline gaps between tract pieces
    a = a.dissolve("area_id", aggfunc="first").reset_index()
    x0, y0, x1, y1 = a.total_bounds
    px, py = (x1 - x0) * 0.05, (y1 - y0) * 0.05
    x0, x1, y0, y1 = x0 - px, x1 + px, y0 - py, y1 + py
    kx = math.cos(math.radians((y0 + y1) / 2))
    s = CITY_W / ((x1 - x0) * kx)

    def place(c):
        return round((c[0] - x0) * kx * s), round((y1 - c[1]) * s)

    frame = box(x0, y0, x1, y1)
    roads = pd.concat([zf(f"tl_2011_{c}_roads.zip") for c in counties])
    water = pd.concat([zf(f"tl_2011_{c}_areawater.zip") for c in counties])
    water = water[water.AWATER > 30000].clip(frame)
    t = zf(f"gz_2010_{fips}_140_00_500k.zip")
    t["CensusTract"] = (t.STATE + t.COUNTY + t.TRACT.str.ljust(6, "0")).astype("int64")
    mine = pred[pred.CensusTract.isin(owner[owner.place == city + st].tract)]
    t = t[["CensusTract", "geometry"]].merge(mine, on="CensusTract")
    assert len(t) == len(mine), f"{slug}: {len(mine) - len(t)} graded tracts have no outline"
    tiny = 0.00012
    data = {
        "city": city, "state": st, "w": CITY_W, "h": round((y1 - y0) * s),
        "areas": [{"g": r.grade, "l": (r.label or "").strip(), "r": rings(r.geometry, place, tiny)} for r in a.itertuples()],
        "tracts": [
            {"id": int(r.CensusTract), "g": r.holc_grade, "f": int(r.predicted_label),
             "p": round(float(r.prediction_probability), 3), "r": rings(r.geometry, place, tiny)}
            for r in t.itertuples()
        ],
        "streets": strokes(roads[roads.MTFCC == "S1400"], frame, place),
        "major": strokes(roads[roads.MTFCC.isin(["S1100", "S1200"])], frame, place),
        "rails": strokes(rails.cx[x0:x1, y0:y1], frame, place),
        "water": [rings(g, place, tiny) for g in water.geometry],
    }
    (OUT / f"{slug}.json").write_text(json.dumps(data, separators=(",", ":")))
    print(slug, len(data["areas"]), "areas,", len(t), "tracts")
    return x0, y0, x1, y1


def export_country(zf, boxes) -> None:
    """States and tract dots in an Albers layout, with Alaska and Hawaii as insets."""
    states = zf("gz_2010_us_040_00_20m.zip")
    states = states[states.STATE != "72"]
    tr = json.loads((ROOT / "site/data/tracts.json").read_text())
    dots = gpd.GeoSeries(gpd.points_from_xy(tr["lon"], tr["lat"]), crs=4326)
    fips = np.array(tr["id"]) // 10**9
    low48 = states[~states.STATE.isin(["02", "15"])].to_crs(5070)
    x0, y0, x1, y1 = low48.total_bounds
    k = US_W / (x1 - x0)
    height = round((y1 - y0) * k)
    xy = np.zeros((len(dots), 2))
    shapes = []

    def put(mask, state_rows, crs, scale, left, top):
        rows = state_rows.to_crs(crs)
        outlines = rows.geometry.simplify_coverage(3500 if scale == 1 else 9000)  # shared borders stay shared
        bx0, _, _, by1 = rows.total_bounds if scale != 1 else (x0, 0, 0, y1)
        f = k * scale

        def place(c):
            return round((c[0] - bx0) * f + left), round((by1 - c[1]) * f + top)

        pts = dots[mask].to_crs(crs)
        xy[mask, 0] = (pts.x - bx0) * f + left
        xy[mask, 1] = (by1 - pts.y) * f + top
        shapes.extend(r for g in outlines for r in rings(g, place, 0))

    put(~np.isin(fips, [2, 15]), states[~states.STATE.isin(["02", "15"])], 5070, 1, 0, 0)
    put(fips == 2, states[states.STATE == "02"].clip(box(-179.9, 50, -129, 72)), 3338, 0.34, US_W * 0.01, height * 0.79)
    hawaii = states[states.STATE == "15"].clip(box(-160.6, 18.5, -154.5, 22.5))
    put(fips == 15, hawaii, "ESRI:102007", 1.01, US_W * 0.27, height * 0.88)

    height = int(max(height, max(max(r[1::2]) for r in shapes)))
    buf = np.zeros((len(dots), 3), dtype="<u2")
    buf[:, :2] = np.clip(np.round(xy), 0, 65535)
    buf[:, 2] = np.array(tr["pred"]) + 2 * np.array(tr["actual"])
    (OUT / "dots.bin").write_bytes(buf.tobytes())

    where = {}
    for slug, (bx0, by0, bx1, by1) in boxes.items():
        mid = gpd.GeoSeries.from_xy([(bx0 + bx1) / 2], [(by0 + by1) / 2], crs=4326).to_crs(5070).iloc[0]
        wide = (bx1 - bx0) * math.cos(math.radians((by0 + by1) / 2)) * 111320
        where[slug] = [round((mid.x - x0) * k, 1), round((y1 - mid.y) * k, 1), round(wide * k, 1)]

    # Raw Atlas values: the modeling table caps outliers, and these numbers are shown to readers.
    c = pd.read_csv(ROOT / "data/raw/FoodAccessResearchAtlasData2019.csv", index_col="CensusTract",
                    usecols=["CensusTract", "MedianFamilyIncome", "TractHUNV", "OHU2010", "LILATracts_1And10"])
    g = graded_tracts().set_index("CensusTract")
    pair = [
        {"id": t, "grade": g.holc_grade[t], "flag": int(g.predicted_label[t]), "actual": int(c["LILATracts_1And10"][t]),
         "income": float(c.MedianFamilyIncome[t]), "nocar": round(100 * float(c.TractHUNV[t]) / float(c.OHU2010[t]), 1)}
        for t in PAIR
    ]
    us = {"w": US_W, "h": height, "n": len(dots), "flagged": int(sum(tr["pred"])), "actual": int(sum(tr["actual"])),
          "cities": where, "pair": pair, "states": shapes}
    (OUT / "us.json").write_text(json.dumps(us, separators=(",", ":")))
    print("country", us["n"], "dots,", us["flagged"], "flagged,", us["actual"], "actual", pair)


def main(src: Path) -> None:
    def zf(name):
        return gpd.read_file(f"zip://{src / name}").to_crs(4326)

    OUT.mkdir(parents=True, exist_ok=True)
    areas = gpd.read_file(ROOT / "data/raw/MIv3Areas_2010TractCrosswalk.geojson").to_crs(4326)
    rails, pred = zf("tl_2011_us_rails.zip"), graded_tracts()
    # A tract belongs to the city that holds most of its graded land.
    owner = areas.dropna(subset=["GEOID10"]).assign(tract=lambda d: d.GEOID10.astype("int64"), place=lambda d: d.city + d.state)
    owner = owner.groupby(["tract", "place"]).calc_area.sum().reset_index().sort_values("calc_area").drop_duplicates("tract", keep="last")
    boxes = {slug: export_city(slug, zf, areas, rails, pred, owner) for slug in CITIES}
    export_country(zf, boxes)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
