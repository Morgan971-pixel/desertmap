"""The one list of model inputs. Every notebook and script imports it from here.

Race groups follow the USDA Food Access Research Atlas 2019 (2010 Census counts):
White, Black, Asian, and "All other" (Native Hawaiian and Other Pacific Islander,
American Indian and Alaska Native, Other/Multiple race). These four shares sum to
100% of a tract's population. Hispanic is an ethnicity counted on top of race, so
pct_hisp10 overlaps the four race shares.
"""
from __future__ import annotations

import pandas as pd

TARGET = "LILATracts_1And10"
TRACT = "CensusTract"
RANDOM_STATE = 42

RACE_SHARES = ["pct_white10", "pct_black10", "pct_asian10", "pct_other10"]
ETHNICITY_SHARES = ["pct_hisp10"]
# Removed or reset together in the audit: the four race shares sum to 100%, so any
# three reveal the fourth, and Hispanic overlaps all of them.
RACE_ETHNICITY = RACE_SHARES + ETHNICITY_SHARES
BLACK_HISP = ["pct_black10", "pct_hisp10"]

FEATURES = [
    "MedianFamilyIncome",
    "PovertyRate",
    "pct_black10",
    "pct_hisp10",
    "pct_white10",
    "pct_asian10",
    "pct_other10",
    "pct_hunv10",
    "pct_snap16",
    "Pop2010",
    "Urban",
]

FEATURE_LABELS = {
    "MedianFamilyIncome": "Median Family Income",
    "PovertyRate": "Poverty Rate",
    "pct_black10": "% Black Population",
    "pct_hisp10": "% Hispanic Population",
    "pct_white10": "% White Population",
    "pct_asian10": "% Asian Population",
    "pct_other10": "% All Other Races",
    "pct_hunv10": "% Households, No Vehicle",
    "pct_snap16": "% SNAP-Enrolled Households",
    "Pop2010": "Total Population (2010)",
    "Urban": "Urban Tract (yes/no)",
}

# Outlier capping applies only to these. Race and ethnicity shares are bounded at
# 0 to 100 and are never capped: capping % Black at its IQR fence (35.4%) made a
# 36% Black tract and a 95% Black tract look identical to the model.
CAPPED_FEATURES = [f for f in FEATURES if f != "Urban" and f not in RACE_ETHNICITY]

_RACE_COUNTS = {
    "pct_white10": ["TractWhite"],
    "pct_black10": ["TractBlack"],
    "pct_asian10": ["TractAsian"],
    "pct_other10": ["TractNHOPI", "TractAIAN", "TractOMultir"],
    "pct_hisp10": ["TractHispanic"],
}


def add_share_columns(atlas: pd.DataFrame) -> pd.DataFrame:
    """Add the percentage inputs to a raw Atlas frame (in place) and return it."""
    pop = atlas["Pop2010"].replace(0, float("nan"))
    ohu = atlas["OHU2010"].replace(0, float("nan"))
    for col, sources in _RACE_COUNTS.items():
        counts = atlas[sources].apply(pd.to_numeric, errors="coerce").sum(axis=1, min_count=len(sources))
        atlas[col] = (counts / pop * 100).clip(upper=100)
    atlas["pct_hunv10"] = (atlas["TractHUNV"] / ohu * 100).clip(upper=100)
    atlas["pct_snap16"] = (atlas["TractSNAP"] / ohu * 100).clip(upper=100)
    return atlas
