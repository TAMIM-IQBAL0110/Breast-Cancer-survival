#!/usr/bin/env bash
# Full pipeline. Run from this folder (code/). Cross-validation steps are resumable: finished folds are skipped.
# Expect several hours on one CPU (RSF and gradient boosting on METABRIC dominate).
set -e
mkdir -p res2 lc3 figs
bash get_data.sh
python validate_nn.py                                           # gradient check + linear-equivalence check
for ds in gbsg2 metabric; do
  for m in cox spl int pw splpw pw_alt coxnet rsf gbs nn; do python run_cv.py $ds $m 1000000; done   # nested CV, 3x5 outer folds
  for m in cox spl pw nn gbs rsf; do python learning_curve.py $m 1000000 $ds; done                   # tuned learning curves
  python calibration.py $ds cox,spl,pw,coxnet,rsf,gbs,nn main                                       # slopes + bootstrap CIs
  python calibration.py $ds int,splpw extra
done
python aggregate.py        # Tables I-II statistics -> res2/all9.pkl
python stats_extra.py      # patient-level bootstrap, Schoenfeld effect sizes
python make_figures.py     # figs/*.png and Table III
# Paper (needs Node + `npm i docx`): node build_paper.js
