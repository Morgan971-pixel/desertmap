"""Write the data behind two parts of the story that readers operate themselves.

flips.json     flagged held-out tracts, each with the model's probability before and after all five race
               and ethnicity shares are set to the held-out median. Same test as notebook 05.
counties.json  how many dots of dots.bin belong to each county, in the same order as the dots.

    uv run python scripts/export_play_data.py
"""
from __future__ import annotations

import json
from itertools import groupby
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split

from features import FEATURES, RACE_ETHNICITY, RANDOM_STATE, TARGET, TRACT

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "data" / "story"
FIRST = 1073011901  # Birmingham, graded D. Chosen because its answer changes, and the page says so.
SAMPLE = 300  # the other tracts are a random draw


def dump(name: str, data) -> None:
    (OUT / name).write_text(json.dumps(data, separators=(",", ":"), ensure_ascii=False))


def export_flips(names: pd.DataFrame) -> None:
    df = pd.read_csv(ROOT / "data/processed/modeling_data_clean.csv")
    X_train, X_test, y_train, _ = train_test_split(
        df[FEATURES], df[TARGET], test_size=0.20, stratify=df[TARGET], random_state=RANDOM_STATE)
    params = json.loads((ROOT / "outputs/rf_best_params.json").read_text())["best_params"]
    rf = RandomForestClassifier(**params, random_state=RANDOM_STATE, n_jobs=4).fit(X_train, y_train)

    flagged = X_test[rf.predict(X_test) == 1]
    median = X_test[RACE_ETHNICITY].median()
    reset = flagged.assign(**median)
    out = pd.DataFrame({
        "id": df.loc[flagged.index, TRACT],
        "before": rf.predict_proba(flagged)[:, 1].round(3),
        "after": rf.predict_proba(reset)[:, 1].round(3),
        "changed": (rf.predict(reset) == 0).astype(int),
        **{c: flagged[c].round(1) for c in RACE_ETHNICITY},
    })
    out.insert(1, "place", [f"{names.County[t]}, {names.State[t]}" for t in out.id])

    audit = json.loads((ROOT / "outputs/fairness_metrics.json").read_text())
    got = (int(out.changed.sum()), len(out))
    if got != (audit["counterfactual_flipped"], audit["counterfactual_n_predicted"]):
        raise ValueError(f"flips {got} do not match notebook 05")

    others = out[out.id != FIRST]
    pick = np.random.default_rng(RANDOM_STATE).choice(len(others), SAMPLE, replace=False)
    shown = pd.concat([out[out.id == FIRST], others.iloc[pick]])
    dump("flips.json", {
        "flipped": got[0], "total": got[1], "median": {c: round(float(median[c]), 1) for c in RACE_ETHNICITY},
        "fields": list(shown.columns), "rows": json.loads(shown.to_json(orient="values")),
    })
    print("flips", got, "changed in the first 100 random tracts:", int(shown.changed.iloc[1:101].sum()))


def export_counties(names: pd.DataFrame) -> None:
    ids = json.loads((ROOT / "site/data/tracts.json").read_text())["id"]
    counties: dict[str, list] = {}
    for _, tracts in groupby(ids, key=lambda t: t // 10**6):
        tracts = list(tracts)
        counties.setdefault(names.State[tracts[0]], []).append([names.County[tracts[0]], len(tracts)])
    dump("counties.json", counties)
    print("counties", sum(map(len, counties.values())))


def main() -> None:
    names = pd.read_csv(ROOT / "data/raw/FoodAccessResearchAtlasData2019.csv", index_col=TRACT,
                        usecols=[TRACT, "State", "County"])
    export_flips(names)
    export_counties(names)


if __name__ == "__main__":
    main()
