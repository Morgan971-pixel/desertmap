"""The story's city files must show the same tracts, grades and predictions as the audit."""
import json
import pathlib

import pandas as pd
import pytest

ROOT = pathlib.Path(__file__).resolve().parents[1]
STORY = ROOT / "site" / "data" / "story"


@pytest.fixture(scope="module")
def audit():
    holc = pd.read_csv(ROOT / "data/raw/holc_tract_crosswalk.csv")
    pred = pd.read_parquet(ROOT / "outputs/tract_predictions_shap.parquet", columns=["CensusTract", "predicted_label"])
    return pred.merge(holc, on="CensusTract").set_index("CensusTract")


@pytest.mark.parametrize("slug", ["birmingham", "louisville", "nashville", "baltimore"])
def test_city_file_matches_audit(slug, audit):
    tracts = json.loads((STORY / f"{slug}.json").read_text())["tracts"]
    assert len({t["id"] for t in tracts}) == len(tracts)
    for t in tracts:
        row = audit.loc[t["id"]]
        assert (t["g"], t["f"]) == (row.holc_grade, row.predicted_label)


def test_flips_file_matches_the_audit():
    flips = json.loads((STORY / "flips.json").read_text())
    audit = json.loads((ROOT / "outputs/fairness_metrics.json").read_text())
    assert (flips["flipped"], flips["total"]) == (audit["counterfactual_flipped"], audit["counterfactual_n_predicted"])
    pred = pd.read_parquet(ROOT / "outputs/tract_predictions_shap.parquet").set_index("CensusTract")
    rows = [dict(zip(flips["fields"], r)) for r in flips["rows"]]
    assert len({r["id"] for r in rows}) == len(rows) == 301
    for r in rows:
        row = pred.loc[r["id"]]
        assert row.predicted_label == 1
        assert r["before"] == pytest.approx(row.prediction_probability, abs=0.0006)
        assert r["changed"] == int(r["after"] < 0.5) or abs(r["after"] - 0.5) < 0.001
        assert [r[c] for c in flips["median"]] == pytest.approx([row[c] for c in flips["median"]], abs=0.06)


def test_the_first_flip_is_the_birmingham_tract_the_page_describes():
    flips = json.loads((STORY / "flips.json").read_text())
    first = dict(zip(flips["fields"], flips["rows"][0]))
    sheet = {t["id"]: t for t in json.loads((STORY / "birmingham.json").read_text())["tracts"]}
    assert first["changed"] == 1
    assert sheet[first["id"]]["g"] == "D"


def test_counties_cover_every_dot_in_order():
    counties = json.loads((STORY / "counties.json").read_text())
    ids = json.loads((ROOT / "site/data/tracts.json").read_text())["id"]
    names = pd.read_csv(ROOT / "data/raw/FoodAccessResearchAtlasData2019.csv", index_col="CensusTract",
                        usecols=["CensusTract", "State", "County"])
    at = 0
    for state, rows in counties.items():
        for county, n in rows:
            here = names.loc[ids[at:at + n]]
            assert set(here.County) == {county} and set(here.State) == {state}
            at += n
    assert at == len(ids)
