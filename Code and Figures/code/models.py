import numpy as np
from sklearn.base import BaseEstimator
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler, SplineTransformer, PolynomialFeatures
from sksurv.linear_model import CoxPHSurvivalAnalysis, CoxnetSurvivalAnalysis
from sksurv.ensemble import RandomSurvivalForest, GradientBoostingSurvivalAnalysis
from sksurv.metrics import concordance_index_censored
from sksurv.util import Surv
from surv_lib import NeuralCox, surv_at, HORIZONS

CONT = {"gbsg2": [0, 1, 2, 3, 4], "metabric": [0, 1, 2, 3, 8]}


class PiecewiseCox(BaseEstimator):
    """Cox model with period-specific coefficients (piecewise proportional hazards):
    one Cox model on [0, cut], another on (cut, inf). Relaxes PH at a single change point."""
    def __init__(self, alpha=0.1, cut=60.0, risk_h=120.0):
        self.alpha, self.cut, self.risk_h = alpha, cut, risk_h

    def fit(self, X, y):
        e, t = y[y.dtype.names[0]], y[y.dtype.names[1]]
        y1 = Surv.from_arrays(e & (t <= self.cut), np.minimum(t, self.cut))
        self.m1_ = CoxPHSurvivalAnalysis(alpha=self.alpha).fit(X, y1)
        late = t > self.cut
        y2 = Surv.from_arrays(e[late], t[late] - self.cut)
        self.m2_ = CoxPHSurvivalAnalysis(alpha=self.alpha).fit(X[late], y2)
        return self

    def surv_at(self, X, times):
        times = np.asarray(times, float)
        S = surv_at(self.m1_, X, np.minimum(times, self.cut))
        late = times > self.cut
        if late.any():
            S[:, late] = S[:, late] * surv_at(self.m2_, X, times[late] - self.cut)
        return S

    def risk_at(self, X, h):
        return -self.surv_at(X, [h])[:, 0]

    def predict(self, X):
        return self.risk_at(X, self.risk_h)

    def score(self, X, y):
        return concordance_index_censored(y[y.dtype.names[0]], y[y.dtype.names[1]], self.predict(X))[0]


def make_model(mname, ds, seed=2026):
    """Return (sklearn Pipeline, param_grid). Identical grids are used for the main CV and the learning curve."""
    h1, h2 = HORIZONS[ds]
    sc = ("sc", StandardScaler())
    if mname == "cox":
        return Pipeline([sc, ("m", CoxPHSurvivalAnalysis())]), {"m__alpha": [1e-3, 1e-1, 1.0, 10.0]}
    if mname == "spl":
        ct = ColumnTransformer([("s", SplineTransformer(n_knots=4, degree=3), CONT[ds])], remainder="passthrough")
        return Pipeline([sc, ("tr", ct), ("m", CoxPHSurvivalAnalysis())]), {"m__alpha": [1e-1, 1.0, 10.0]}
    if mname == "pw":
        return Pipeline([sc, ("m", PiecewiseCox(cut=h1, risk_h=h2))]), {"m__alpha": [1e-1, 1.0, 10.0]}
    if mname == "int":      # all pairwise interactions + ridge Cox
        return (Pipeline([sc, ("tr", PolynomialFeatures(degree=2, interaction_only=True, include_bias=False)), ("m", CoxPHSurvivalAnalysis())]),
                {"m__alpha": [1.0, 10.0, 100.0]})
    if mname == "splpw":    # splines + period-specific coefficients
        ct = ColumnTransformer([("s", SplineTransformer(n_knots=4, degree=3), CONT[ds])], remainder="passthrough")
        return Pipeline([sc, ("tr", ct), ("m", PiecewiseCox(cut=h1, risk_h=h2))]), {"m__alpha": [1.0, 10.0, 30.0]}
    if mname == "pw_alt":   # sensitivity: change point placed earlier than the first evaluation horizon
        return Pipeline([sc, ("m", PiecewiseCox(cut=0.6 * h1, risk_h=h2))]), {"m__alpha": [1e-1, 1.0, 10.0]}
    if mname == "coxnet":
        return (Pipeline([sc, ("m", CoxnetSurvivalAnalysis(fit_baseline_model=True, max_iter=100000))]),
                {"m__alphas": [[a] for a in (0.001, 0.003, 0.01, 0.03, 0.1, 0.3)], "m__l1_ratio": [0.1, 0.5, 0.9]})
    if mname == "rsf":
        return (Pipeline([sc, ("m", RandomSurvivalForest(n_estimators=100, n_jobs=1, random_state=seed))]),
                {"m__min_samples_leaf": [5, 15, 40]})
    if mname == "gbs":
        return (Pipeline([sc, ("m", GradientBoostingSurvivalAnalysis(learning_rate=0.05, subsample=0.7, random_state=seed))]),
                {"m__max_depth": [1, 2, 3], "m__n_estimators": [100, 200]})
    if mname == "nn":
        return (Pipeline([sc, ("m", NeuralCox())]),
                {"m__hidden": [(16,), (32, 16), (64, 32)], "m__l2": [1e-3, 1e-2, 1e-1], "m__epochs": [150, 300]})
    raise ValueError(mname)
