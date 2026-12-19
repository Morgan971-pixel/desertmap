"""The shared input list: one definition, used everywhere, with honest shares."""
import json
import pathlib
import re

import pandas as pd
import pytest

import features as F

ROOT = pathlib.Path(__file__).resolve().parent.parent
ATLAS = ROOT / "data" / "raw" / "FoodAccessResearchAtlasData2019.csv"
PROCESSED = ROOT / "data" / "processed" / "modeling_data_clean.csv"
CONSUMERS = sorted((ROOT / "notebooks").glob("0[1-6]_*.ipynb")) + [
    ROOT / "scripts" / "tract_shap.py",
    ROOT / "scripts" / "export_static_data.py",
    ROOT / "docs" / "model_card" / "make_assets.py",
]


def _source(path: pathlib.Path) -> str:
    if path.suffix == ".ipynb":
        cells = json.loads(path.read_text())["cells"]
        return "\n".join("".join(c["source"]) for c in cells if c["cell_type"] == "code")
    return path.read_text()


@pytest.fixture(scope="module")
def atlas():
    cols = ["Pop2010", "OHU2010", "TractHUNV", "TractSNAP", "TractWhite", "TractBlack", "TractAsian",
            "TractNHOPI", "TractAIAN", "TractOMultir", "TractHispanic"]
    df = pd.read_csv(ATLAS, usecols=cols, na_values=["NULL"])
    return F.add_share_columns(df)


def test_four_race_shares_sum_to_100(atlas):
    ok = atlas[F.RACE_SHARES].notna().all(axis=1) & (atlas["Pop2010"] > 0)
    total = atlas.loc[ok, F.RACE_SHARES].sum(axis=1)
    assert ok.sum() > 72_000
    assert (total - 100).abs().max() < 0.01


def test_labels_cover_every_feature():
    assert list(F.FEATURE_LABELS) == F.FEATURES
    assert set(F.RACE_ETHNICITY) <= set(F.FEATURES)


def test_race_shares_are_never_capped():
    assert not set(F.CAPPED_FEATURES) & set(F.RACE_ETHNICITY)


@pytest.mark.skipif(not PROCESSED.exists(), reason="processed data is built by notebook 02, not in CI")
def test_processed_data_has_exactly_the_shared_inputs_uncapped():
    df = pd.read_csv(PROCESSED)
    assert [c for c in df.columns if c not in (F.TRACT, F.TARGET)] == F.FEATURES
    for col in F.RACE_SHARES:
        assert df[col].max() > 90, f"{col} looks capped (max {df[col].max():.1f})"
    total = df[F.RACE_SHARES].sum(axis=1)
    assert ((total - 100).abs() < 0.01).mean() > 0.999


@pytest.mark.parametrize("path", CONSUMERS, ids=lambda p: p.name)
def test_consumers_import_the_shared_list(path):
    src = _source(path)
    assert "pct_nh" not in src, "old non-Hispanic column names are still referenced"
    assert re.search(r"\bfeatures\b", src), "does not import scripts/features.py"
    # A hand-written list of quoted names; derived lists (comprehensions) are fine.
    assert not re.search(r"FEATURES\s*=\s*\[\s*['\"]", src), "defines its own feature list"
