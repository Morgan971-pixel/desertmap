# DesertMap

[![CI](https://github.com/Morgan971-pixel/desertmap/actions/workflows/ci.yml/badge.svg)](https://github.com/Morgan971-pixel/desertmap/actions/workflows/ci.yml)
[![Live site](https://img.shields.io/badge/live-desertmap.vercel.app-0d9488)](https://desertmap.vercel.app)
[![Model card](https://img.shields.io/badge/model%20card-PDF-0d9488)](docs/model_card/desertmap_model_card.pdf)
[![Reproducible](https://img.shields.io/badge/numbers-reproducible-brightgreen)](#reproducing-the-full-pipeline)
![Python](https://img.shields.io/badge/python-3.11-blue)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**Predicting food desert status across 72,531 U.S. census tracts and auditing the model for redlining-era racial bias**

AI4ALL Ignite Accelerator portfolio project

---

## The Finding

We trained a Random Forest classifier to predict which census tracts qualify as USDA-defined food deserts using 11 modern socioeconomic and demographic features. No historical redlining data was included.

When we overlaid the model's predictions on 1930s HOLC redlining maps, a stark pattern emerged. Tracts historically graded C or D ("Declining" / "Hazardous") are **1.52 times more likely** to be predicted food deserts than A or B graded tracts (19.6% vs. 12.9%). The model learned the geography of 1930s discrimination from present-day data, without ever being shown it. That geography is real: actual food desert rates differ by 1.82x between the same grades.

Four separate bias audits point the same way. A fifth finding runs in the opposite direction: in tracts with the most Asian residents, the model misses most real food deserts. Responsible deployment requires detecting both.

---

## Dataset

**Source:** USDA Food Access Research Atlas 2019, national scope, census tract level

| Split | Tracts | Class balance |
|---|---|---|
| Training (80%) | 58,024 | ~12.8% food desert |
| Test (20%) | 14,507 | ~12.8% food desert |

**Target variable:** `LILATracts_1And10`: low income AND low access at 1-mile urban / 10-mile rural threshold

**Features (11):** Median family income, poverty rate, % White, % Black, % Asian, % all other races, % Hispanic, % households with no vehicle, % SNAP-enrolled households, total population (2010), urban/rural flag

The four race shares follow the USDA atlas categories: White, Black, Asian, and all other races (Native Hawaiian and Pacific Islander, American Indian and Alaska Native, other and multiracial). They sum to exactly 100% of each tract's population. % Hispanic is an ethnicity and overlaps them. All feature definitions live in one place, `scripts/features.py`, and every notebook and script imports them from there.

**Correction (December 2026):** earlier versions capped every continuous feature at its 1.5 IQR fence, which cut % Black at 35.4% for 9,022 tracts and % Hispanic at 41.6% for 8,137. That erased the difference between a tract that is 40% Black and one that is 95% Black. Race and ethnicity shares are now left uncapped; income, poverty and the other continuous features are still capped. The earlier model also left out % Asian and the remaining race categories. Every number below comes from the retrained model.

No HOLC redlining data, ZIP codes, or neighborhood names were used in training.

---

## Model Results

| Model | F1 | Precision | Recall | ROC-AUC |
|---|---|---|---|---|
| Logistic Regression (baseline) | 0.443 | 0.305 | 0.809 | 0.842 |
| **Random Forest** | **0.542** | **0.458** | **0.664** | **0.890** |

F1 is the primary metric given the roughly 7:1 class imbalance. The Random Forest (100 trees, max depth 20, chosen by 3-fold grid search on F1) improves F1 by 9.9 points and precision by 15.2 points over the baseline, with a 0.890 ROC-AUC. The baseline has higher recall because it flags far more tracts.

![ROC and PR curves](outputs/figures/03_roc_pr_curves.png)

![Confusion matrix: Random Forest](outputs/figures/04_confusion_matrix_rf.png)

---

## Explainability

SHAP (SHapley Additive exPlanations) values come from path-dependent TreeSHAP on all 72,531 tracts (`scripts/tract_shap.py`); each tract's values plus the base rate add up to its predicted probability.

**Global feature importance:** Median family income and poverty rate are the dominant drivers. By mean absolute SHAP value, % Asian is the strongest race or ethnicity share (5th of 11), followed by % Black (7th), % all other races (8th), % Hispanic (9th) and % White (11th). Global rank measures average influence; the audit below measures how much these features still move individual predictions.

![SHAP bar: global importance](outputs/figures/04_shap_bar.png)

![SHAP summary (beeswarm)](outputs/figures/06_shap_beeswarm.png)

**Tract-level explanations:** The waterfall plots below show individual predictions: a true positive (correctly flagged food desert) and a false positive (incorrectly flagged).

![Waterfall: true positive](outputs/figures/06_waterfall_tp.png)

![Waterfall: false positive](outputs/figures/06_waterfall_fp.png)

---

## Bias Audit

Four methods on the same tuned model all point the same way. A quartile check on % Asian found a second, opposite error pattern (section 5).

### 1. Race-Removed Model Delta

Retraining the model with all five race and ethnicity shares removed reduces F1 by **5.4 points** (0.542 to 0.488). All five are removed together because the four race shares sum to exactly 100%, so any one left in can be rebuilt from the others. Removing only % Black and % Hispanic costs 0.6 points, because the remaining shares still carry most of the signal. Racial composition carries predictive signal beyond income and poverty rate.

### 2. Quartile False Positive Rate Analysis

Census tracts were grouped into quartiles by Black population share. The false positive rate in the highest quartile is **3.5 times** that of the lowest (23.4% vs. 6.8%). The same comparison by % Hispanic shows almost no gap (1.1x).

![False positive rate by Black population quartile](outputs/figures/05_quartile_black.png)

### 3. Counterfactual Racial Composition Probe

For each of the 2,697 held-out tracts predicted as food deserts, all five race and ethnicity shares were set to their held-out median with every other feature fixed. **21.5% of those predictions flipped** to "not a food desert" (579 of 2,697). Race alone decides about one in five positive predictions. Resetting only % Black and % Hispanic flips 19.1%, but it leaves race shares that no longer add up.

### 4. HOLC Post-Prediction Overlay

The HOLC crosswalk (Mapping Inequality v3, Nelson et al. 2023) maps 1930s neighborhood grades to 2010 census tract boundaries. This data was never used in training. Tracts overlapping C- or D-graded areas have a **1.52x higher predicted food desert rate** than those overlapping A- or B-graded areas (19.6% vs. 12.9%). On held-out tracts alone the ratio is 1.33x; actual food desert rates show 1.82x, so the model tracks a real gap and predicts it slightly flatter.

![Food desert prediction rate by HOLC grade](outputs/figures/05_holc_audit.png)

### 5. Missed Food Deserts in Heavily Asian Tracts

Grouping held-out tracts by % Asian shows the opposite error. In the top quartile (4.3% Asian or more) the model catches **34.6% of real food deserts**, against 71.0% in the bottom quartile. False alarms there are rare (3.1% vs. 18.1%). For the Black quartiles the model over-flags; here it under-flags, so real need goes unseen.

| % Asian quartile | Tracts | Recall | False positive rate | F1 |
|---|---|---|---|---|
| Q1 (fewest) | 3,627 | 71.0% | 18.1% | 0.586 |
| Q2 | 3,627 | 74.4% | 16.3% | 0.574 |
| Q3 | 3,626 | 60.2% | 10.3% | 0.474 |
| Q4 (most) | 3,627 | 34.6% | 3.1% | 0.361 |

These tracts are 97.2% urban, and only 5.3% of them are food deserts, so the model sees few positive examples like them. This is a pattern to investigate; its cause is unproven.

![Error rates by Asian population quartile](outputs/figures/05_quartile_asian.png)

---

## Limitations & Interpretation

**The confounding variable challenge:** Redlined areas became low-income areas; low-income areas have poor food access. The overlap with HOLC maps might simply reflect income concentration rather than race.

The counterfactual test addresses this directly. All five race and ethnicity shares were set to their held-out median while holding income, poverty rate, and all other features constant. 21.5% of positive predictions flipped. If the pattern were purely income geography, removing race should not move individual predictions. It does.

Even if the pattern is income geography, that geography aligns with 90-year-old federal grading maps, and the explanation for that match is the redlining story.

**How tracts count as graded:** The 1.52x gap counts any tract that touches a graded area, and it shrinks under a stricter rule: 1.27x when at least half of a tract's land was graded, and 1.10x at three quarters.

**What this study can and cannot claim:** This is observational. Causation is not established. The finding is that (1) the pattern shows up in four tests, (2) racial composition carries predictive signal beyond income and poverty, (3) the model's errors run in opposite directions for different groups, and (4) that is sufficient reason to audit the model before any deployment affecting food access decisions. Responsible use calls for disclosing the disparity, whether or not the causation question is settled.

---

## Interactive Site

A static web app maps predictions for 72,506 of the 72,531 tracts (the other 25 have no Census coordinates), with tract-level SHAP explanations. The two-page [model card](docs/model_card/desertmap_model_card.pdf) summarizes the model, data, metrics and limits.

![DesertMap interactive map: 72,506 U.S. census tracts colored by predicted food desert probability](outputs/figures/app_map_preview.png)

**Live site:** [desertmap.vercel.app](https://desertmap.vercel.app)

Run it locally:

```bash
uv sync
uv run python scripts/export_static_data.py
cd site && python3 -m http.server 8000
```

Then open http://localhost:8000. Rebuild the model card (needs `brew install tectonic`):

```bash
uv run python docs/model_card/make_assets.py && tectonic docs/model_card/model_card.tex
```

Then copy `docs/model_card/model_card.pdf` to `docs/model_card/desertmap_model_card.pdf` and `site/model-card.pdf`.

Tests: `npm test` (site JavaScript) and `uv run pytest tests -q` (export and data checks).

---

## Reproducing the Full Pipeline

One command reruns every notebook, the per-tract SHAP values, the site export, the tests and the model card (about 30 minutes on a laptop):

```bash
uv sync
scripts/refresh.sh
```

Or run the notebooks by hand, in order:

```bash
uv sync
uv run jupyter lab

# 01_eda.ipynb          exploratory analysis and class distribution
# 02_cleaning.ipynb     feature engineering and data quality
# 03_baseline_model.ipynb logistic regression baseline
# 04_random_forest.ipynb  random forest + SHAP
# 05_fairness_audit.ipynb fairness audit: HOLC overlay, quartile error rates
# 06_xai.ipynb          deep XAI: beeswarm, dependence, waterfalls, heatmap
```

All output figures write to `outputs/figures/`. Predictions and SHAP values write to `outputs/tract_predictions_shap.parquet`.

---

## Repository Structure

```
desertmap/
├── data/
│   ├── raw/                    # USDA Atlas, HOLC crosswalk, census centroids
│   └── processed/              # Cleaned and merged data
├── notebooks/
│   ├── 01_eda.ipynb
│   ├── 02_cleaning.ipynb
│   ├── 03_baseline_model.ipynb
│   ├── 04_random_forest.ipynb
│   ├── 05_fairness_audit.ipynb
│   └── 06_xai.ipynb
├── site/
│   ├── index.html
│   ├── styles.css
│   ├── js/
│   ├── data/
│   └── model-card.pdf
├── scripts/
│   ├── features.py             # feature list and race-share definitions
│   ├── tract_shap.py
│   ├── export_static_data.py
│   ├── export_story_data.py    # city maps and dots for the scrolling story
│   ├── export_play_data.py     # data for the needle and the county finder
│   └── refresh.sh              # reruns the whole pipeline in order
├── tests/
├── docs/
│   ├── model_card/
│   ├── proposal.md
│   ├── smart_goals.md
│   ├── bias_identification.md
│   └── fairness_audit.md
├── outputs/
│   ├── figures/
│   ├── tract_predictions_shap.parquet
│   ├── baseline_metrics.json
│   ├── rf_metrics.json
│   └── fairness_metrics.json
├── pyproject.toml
├── uv.lock
└── README.md
```

---

## Data Sources

| Dataset | Source |
|---|---|
| USDA Food Access Research Atlas 2019 | ers.usda.gov |
| HOLC Neighborhood Grades Crosswalk | Mapping Inequality v3, Nelson et al. (2023) |
| Census Tract Population Centroids | U.S. Census Bureau, 2010 |

## CodeRabbit Integration
Testing CodeRabbit PR review automation.

