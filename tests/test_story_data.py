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
