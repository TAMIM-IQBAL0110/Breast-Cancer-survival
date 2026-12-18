#!/usr/bin/env bash
# GBSG2 ships with scikit-survival. METABRIC (curated, DeepSurv repository) is downloaded here.
set -e
mkdir -p ../data
curl -L -o ../data/metabric.h5 "https://raw.githubusercontent.com/jaredleekatzman/DeepSurv/master/experiments/data/metabric/metabric_IHC4_clinical_train_test.h5"
