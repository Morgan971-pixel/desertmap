# Fairness Audit: DesertMap

**Model audited:** Random Forest food desert classifier (100 trees, max depth 20, class-balanced weights)  
**Target variable:** `LILATracts_1And10` (USDA 1-mile urban / 10-mile rural threshold)  
**Audit data:** test set (20% holdout, N = 14,507 census tracts); the HOLC audit uses all 72,531 tracts  
**Audit notebook:** `notebooks/05_fairness_audit.ipynb`  
**Last rerun:** December 2026, after the race-share correction below

---

## Correction (December 2026)

The first version of this audit had two problems with how race was measured.

1. **Capped race shares.** Notebook 02 capped every continuous feature at its 1.5 IQR fence. That cut % Black at 35.4% for 9,022 tracts and % Hispanic at 41.6% for 8,137, and floored % White at 7.4% for 2,408. A tract that was 95% Black looked identical to one that was 40% Black. Race and ethnicity shares are now left uncapped.
2. **Missing groups.** The model saw % White, % Black and % Hispanic only. It now sees all four USDA race categories (White, Black, Asian, and all other races: Native Hawaiian and Pacific Islander, American Indian and Alaska Native, other and multiracial), which sum to exactly 100% of each tract, plus % Hispanic, an ethnicity that overlaps them.

The model was retuned with the same grid search and every number below comes from the retrained model. The headline results held: the HOLC rate ratio moved from 1.53x to 1.52x and the Black false positive gap stayed at 3.47x. The Asian quartile analysis (section 4) is new.

---

## Methodology

The audit applies four methods to the same fitted model, so they probe one set of predictions from several angles.

1. **Race-removed model comparison**: retrain with all five race and ethnicity shares excluded; measure the performance change
2. **Quartile analysis**: split the test set into quartiles by % Black, % Hispanic and % Asian; compute precision, recall, F1 and false positive rate per quartile
3. **Counterfactual probe**: for tracts predicted food deserts, set all five shares to their held-out median and count how many predictions flip
4. **HOLC post-prediction audit**: join predictions to the Mapping Inequality HOLC crosswalk; compare predicted food desert rates across 1930s redlining grades A through D

**Critical design note:** HOLC grade was never a training feature. The audit uses it only as a grouping variable after prediction, so any link between HOLC grade and predicted food desert status comes from patterns the model learned from modern data.

---

## 1. Race-Removed Model Comparison

| Metric | Full Model | Race-Removed | Change |
|--------|-----------|--------------|-------|
| F1 (food desert class) | 0.542 | 0.488 | -0.054 |
| Precision | 0.458 | 0.375 | -0.083 |
| Recall | 0.664 | 0.698 | +0.034 |
| ROC-AUC | 0.890 | 0.860 | -0.030 |

All five shares are removed together. The four race shares sum to exactly 100%, so any one left in can be rebuilt from the others. Removing them cuts F1 by 5.4 points and ROC-AUC by 3.0 points. Removing only % Black and % Hispanic costs 0.6 F1 points, because % Asian and % all other races still carry most of the signal.

Precision falls further (-8.3 points) than recall rises (+3.4 points): without racial composition the model flags more tracts, and more of those flags are wrong. Racial composition carries signal that income, poverty, vehicle access and SNAP enrollment do not fully replace.

---

## 2. Quartile Analysis: % Black Population

Test-set tracts were split into quartiles by % Black using rank-based assignment.

| Quartile | N tracts | Precision | Recall | F1 | False Positive Rate |
|----------|----------|-----------|--------|----|---------------------|
| Q1 (lowest) | 3,627 | 0.520 | 0.611 | 0.562 | 6.8% |
| Q2 | 3,627 | 0.428 | 0.613 | 0.504 | 7.2% |
| Q3 | 3,626 | 0.424 | 0.626 | 0.506 | 10.5% |
| Q4 (highest) | 3,627 | 0.460 | 0.729 | 0.564 | 23.4% |

**Primary finding:** the false positive rate rises at every step from Q1 to Q4, from 6.8% to 23.4%, a 3.47x gap. In tracts where Black residents make up the largest share, the model is about three and a half times as likely to wrongly flag a food desert. Recall also rises (0.611 to 0.729), so the model flags more tracts in heavily Black areas and more of those flags are false alarms.

---

## 3. Quartile Analysis: % Hispanic Population

| Quartile | N tracts | Precision | Recall | F1 | False Positive Rate |
|----------|----------|-----------|--------|----|---------------------|
| Q1 (lowest) | 3,627 | 0.471 | 0.647 | 0.545 | 11.1% |
| Q2 | 3,627 | 0.485 | 0.739 | 0.586 | 11.0% |
| Q3 | 3,626 | 0.428 | 0.708 | 0.534 | 12.0% |
| Q4 (highest) | 3,627 | 0.447 | 0.581 | 0.505 | 12.2% |

The Hispanic pattern is flat: the false positive rate stays between 11.0% and 12.2% (Q4/Q1 = 1.10x). Recall is lowest in the most Hispanic quartile (58.1%), so the model misses somewhat more real food deserts there. Heavily Hispanic tracts include both dense urban neighborhoods and rural farming communities, which may explain the mixed signal.

---

## 4. Quartile Analysis: % Asian Population

| Quartile | N tracts | Precision | Recall | F1 | False Positive Rate |
|----------|----------|-----------|--------|----|---------------------|
| Q1 (lowest) | 3,627 | 0.498 | 0.710 | 0.586 | 18.1% |
| Q2 | 3,627 | 0.467 | 0.744 | 0.574 | 16.3% |
| Q3 | 3,626 | 0.390 | 0.602 | 0.474 | 10.3% |
| Q4 (highest, 4.3% to 88.1% Asian) | 3,627 | 0.376 | 0.346 | 0.361 | 3.1% |

**Finding: the error runs the opposite way.** In the most Asian quartile the model catches only 34.6% of real food deserts, against 71.0% in the least Asian quartile, and its F1 falls to 0.361. False alarms there are rare (3.1% against 18.1%). For heavily Black tracts the model over-flags; for heavily Asian tracts it under-flags, so real need goes unseen. A missed food desert is a neighborhood that would not be offered help.

**Context:** across all tracts at or above the Q4 cutoff, 97.2% are urban and only 5.3% are food deserts, against 12.8% nationally. The model sees few positive examples that look like these tracts, which may explain the low recall. % Asian is also the strongest race feature in the model by global SHAP importance (5th of 11), likely because it tracks dense urban areas. This is a pattern to investigate; its cause is unproven.

---

## 5. Counterfactual Probe

Starting from the 2,697 held-out tracts predicted as food deserts, all five race and ethnicity shares were replaced with their held-out medians while every other feature (income, poverty, vehicle access, SNAP, population, urban status) stayed fixed.

| | Count | Rate |
|-|-------|------|
| Food desert predictions | 2,697 | n/a |
| Predictions that flip to non-food-desert | 579 | 21.5% |

With every socioeconomic and geographic feature held constant, changing racial composition alone reverses about one in five food desert predictions. The first version of this audit reported 16.4%; the rise reflects the uncapped shares and the added groups, which give the model more racial detail to use. Resetting only % Black and % Hispanic flips 19.1% (515), but it leaves race shares that no longer sum to 100%, so part of that effect comes from impossible inputs.

---

## 6. HOLC Post-Prediction Audit

Predictions for all 72,531 tracts were joined to the Mapping Inequality v3 HOLC crosswalk (2010 census tract boundaries). The crosswalk covers 16,421 tracts in cities HOLC graded; rural areas and ungraded cities are excluded.

| HOLC Grade | N tracts | Predicted food desert rate | Actual food desert rate |
|------------|----------|---------------------------|------------------------|
| A (Best) | 1,171 | 7.9% | 3.8% |
| B (Still Desirable) | 3,341 | 14.7% | 6.9% |
| C (Declining) | 7,361 | 18.6% | 9.4% |
| D (Hazardous) | 4,548 | 21.2% | 13.7% |

**C+D prediction rate:** 19.6%  
**A+B prediction rate:** 12.9%  
**Rate ratio (C+D vs A+B):** 1.52x

The predicted rate rises at every step from A to D. Tracts graded "Hazardous" in the 1930s are 3.6x as likely to be actual food deserts today as grade A tracts (13.7% vs 3.8%) and 2.7x as likely to be predicted food deserts (21.2% vs 7.9%).

About 80% of crosswalk tracts were training tracts, so the 1.52x ratio mixes in-sample and held-out predictions. On the 3,290 held-out crosswalk tracts alone, the predicted rate is 20.7% for C+D and 15.6% for A+B, a ratio of 1.33x. The true labels show a larger gap than either: 11.1% for C+D against 6.1% for A+B, a ratio of 1.82x. The model follows a real gap in food access and predicts it somewhat flatter than the data shows.

The model learned from income, poverty, racial composition, vehicle access, SNAP enrollment, population and urban status. That it reproduces HOLC boundaries anyway means present-day conditions in formerly redlined neighborhoods still differ in structure from those in formerly favored ones, and a model trained on those conditions returns the 1930s map as output.

---

## Interpretation

Four checks point the same way: the model's predictions skew by race. It produces more false positives in heavily Black tracts (3.47x the false positive rate in Q4 vs Q1), depends on racial composition for about one in five positive predictions (21.5%), and reproduces HOLC redlining grades it never saw (1.52x predicted rate ratio, 1.33x on held-out tracts, against 1.82x in the true labels).

The Asian quartile analysis adds a second, opposite pattern: in heavily Asian, mostly urban tracts the model misses about two thirds of real food deserts. The errors do not fall evenly, and their direction depends on the group. A single fairness fix aimed at false positives would leave this gap untouched.

The model performs well at its stated task (ROC-AUC 0.890). The disparities show that food insecurity in the United States is geographically patterned by past policy, and a classifier trained on modern conditions inherits that pattern. The finding is both a method concern (the model is less accurate for some groups) and a substantive one (present food access conditions reproduce past discriminatory policy).

**Proposed mitigations:**
1. Add store-level data (distance to the nearest supermarket) for a direct access signal less tied to racial composition
2. Apply post-processing (equalized odds or per-group thresholds) that targets both error types: false positives in heavily Black tracts and missed food deserts in heavily Asian tracts
3. Report predictions with uncertainty intervals; never use point predictions alone to target policy
4. Monitor false positive rate and recall by racial composition quartile for any deployed model

---

## Files

| File | Description |
|------|-------------|
| `notebooks/05_fairness_audit.ipynb` | Full audit code and outputs |
| `outputs/fairness_metrics.json` | Key metrics in machine-readable format |
| `outputs/figures/05_quartile_black.png` | Error rates by Black population quartile |
| `outputs/figures/05_quartile_hispanic.png` | Error rates by Hispanic population quartile |
| `outputs/figures/05_quartile_asian.png` | Error rates by Asian population quartile |
| `outputs/figures/05_holc_audit.png` | Predicted food desert rate by HOLC grade |
| `scripts/features.py` | Feature list and race-share definitions shared by every notebook and script |
| `data/raw/holc_tract_crosswalk.csv` | HOLC-to-census-tract crosswalk (Mapping Inequality v3, 2010 tracts) |
