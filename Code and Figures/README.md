# Relaxing proportional hazards vs machine learning for breast cancer survival prediction

Code, per-fold results and manuscript for the paper **"Relaxing Proportional Hazards versus Machine Learning for Survival Prediction in Breast Cancer: A Nested Cross-Validation Comparison"** (submitted to QPAIN, IEEE Bangladesh).

> **Research code. Not for clinical use.** The cohorts are public primary breast cancer datasets; nothing here is validated for patient care.

## What this repository does

It compares nine survival models under one nested cross-validation protocol with comparable tuning effort, on two public cohorts:

| Group | Models |
|---|---|
| Standard baseline | Cox PH (ridge, tuned) |
| Cox-family extensions | spline Cox, interaction Cox, piecewise Cox (period-specific coefficients), spline+piecewise Cox, elastic-net Cox |
| Machine learning | random survival forest (RSF), gradient-boosted Cox (GB-Cox), neural Cox (NumPy MLP, DeepSurv-style) |

| Cohort | n | Events | Endpoint |
|---|---|---|---|
| GBSG2 | 686 | 299 | recurrence-free survival (node-positive primary breast cancer) |
| METABRIC (curated file) | 1,903 | 1,103 | survival (the curated file does not document the endpoint) |

Neither cohort is metastatic and neither records progression-free survival (PFS). The conclusions concern the modelling question, not metastatic PFS.

### Evaluation
- **Nested CV:** outer 5-fold stratified by event, repeated 3 times (15 test folds); inner 3-fold tuning on Harrell's C.
- **Metrics:** Harrell's C, Uno's C, time-dependent AUC (36/60 months for GBSG2; 60/120 for METABRIC), IPCW integrated Brier score.
- **Comparison with Cox:** Nadeau–Bengio corrected resampled t-test, Holm and Benjamini–Hochberg adjustment (32 tests per cohort), equivalence test at ±0.02 in C (author-chosen margin), minimum detectable effect, patient-level bootstrap.
- **Calibration:** slope with bootstrap CI (100 resamples) and grouped calibration error, from the first repeat only.
- **Other:** Schoenfeld tests/plots, permutation importance, tuned learning curves on both cohorts.

## Main results (mean of 15 outer folds)

| Model | GBSG2 C | GBSG2 IBS | METABRIC C | METABRIC IBS |
|---|---|---|---|---|
| Cox | .684 | .151 | .636 | .183 |
| Spline Cox | .690 | .151 | .649 | .181 |
| Piecewise Cox | .686 | .151 | .644 | .180 |
| Spline+piecewise Cox | .690 | .151 | .656 | .177 |
| RSF | .689 | .151 | .646 | .180 |
| GB-Cox | .692 | .150 | .645 | .183 |
| Neural Cox | .680 | .154 | .648 | .181 |

- GBSG2: no model differed from Cox (all Holm p = 1.00).
- METABRIC (where proportional hazards are violated): piecewise Cox beat Cox in C (+0.008, 95% CI +0.005 to +0.011, Holm p = 0.005); spline+piecewise Cox gained more (+0.019, BH q = 0.021, Holm p = 0.11). The ML models showed nominal gains of +0.009 to +0.011 with intervals including zero, and power for RSF and GB-Cox was limited.
- No consistent small-sample advantage for ML in the tuned learning curves.

Full tables, figures and caveats are in the paper (`paper/`).

### Caveats you should know
- The piecewise models were motivated by diagnostics on the same data, and the 36-month sensitivity change point and the spline+piecewise model were added after seeing earlier results. Treat the METABRIC gains as exploratory until externally validated.
- The ±0.02 equivalence margin is not derived from clinical outcomes.
- The neural model is a custom NumPy implementation. It was checked numerically (finite-difference gradient error 1.3e-9; its linear form reproduces Cox PH) but not against a reference package such as pycox.
- GB-Cox has a narrower tuning grid than the other models.

## Repository layout

```
.
├── README.md
├── requirements.txt          # pinned versions (Python 3.12.3)
├── paper/                    # manuscript (.docx and .pdf)
├── data/                     # created by code/get_data.sh (git-ignored)
└── code/
    ├── surv_lib.py           # data loaders, NumPy neural Cox, metrics
    ├── models.py             # all model definitions and tuning grids (make_model)
    ├── validate_nn.py        # gradient check + linear-equivalence check of the neural model
    ├── run_cv.py             # nested CV, one dataset x one model (resumable)
    ├── learning_curve.py     # tuned learning curves
    ├── aggregate.py          # Tables I-II statistics -> res2/all9.pkl
    ├── stats_extra.py        # patient-level bootstrap; Schoenfeld effect sizes
    ├── calibration.py        # calibration slope / grouped error with bootstrap CIs
    ├── make_figures.py       # regenerates figs/*.png and prints Table III
    ├── build_paper.js        # rebuilds the .docx (Node, `npm i docx`)
    ├── get_data.sh, run_all.sh
    ├── res2/                 # per-fold CV results (committed), calibration results
    ├── lc3/                  # per-fold learning-curve results (committed)
    └── figs/                 # figures used in the paper
```

## Setup

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cd code
bash get_data.sh            # downloads the curated METABRIC file; GBSG2 is bundled with scikit-survival
```

## Reproduce

**Quick (uses the committed per-fold results, no refitting):**
```bash
cd code
python validate_nn.py       # numerical checks of the neural Cox model
python aggregate.py         # Tables I-II statistics
python stats_extra.py       # bootstrap and Schoenfeld effect sizes
python make_figures.py      # figures and Table III
```

**Full re-run:** `bash run_all.sh`. Several hours on one CPU (RSF and gradient boosting on METABRIC dominate). `run_cv.py` skips folds that already have a result file, so it can be interrupted and resumed; the second argument is a time budget in seconds.

**Seeds:** outer CV `2026 + repeat`; inner CV and all models `2026`; patient bootstrap `7`; calibration bootstrap `11`; learning-curve subsets `RandomState(1000*rep + fold)`.

**Rebuild the paper:** `cd code && npm i docx && node build_paper.js` (writes `paper/…docx`).

## Reproducibility check
Refitting GBSG2 / Cox / repeat 0 / fold 0 from scratch reproduced the stored metrics to machine precision, and re-running the extra-model calibration bootstrap for GBSG2 reproduced the reported slopes. The complete pipeline was not re-run end to end after packaging.

## Data sources and terms
- **GBSG2:** Schumacher et al., *J Clin Oncol* 12(10):2086–2093, 1994; distributed with scikit-survival.
- **METABRIC:** Curtis et al., *Nature* 486:346–352, 2012; the curated `metabric_IHC4_clinical_train_test.h5` file from the [DeepSurv repository](https://github.com/jaredleekatzman/DeepSurv). Check the original data terms before redistributing it; this repository does not include the file.

## Citation
```
@misc{breast-cancer-survival-2026,
  title  = {Relaxing Proportional Hazards versus Machine Learning for Survival Prediction in Breast Cancer: A Nested Cross-Validation Comparison},
  author = {[Author names]},
  year   = {2026},
  howpublished = {\url{https://github.com/TAMIM-IQBAL0110/Breast-Cancer-survival}}
}
```

## License
No license has been chosen yet. Add a `LICENSE` file (e.g. MIT for the code) before others reuse it.
