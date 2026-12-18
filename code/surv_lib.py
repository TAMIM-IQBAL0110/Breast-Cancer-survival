import numpy as np, pandas as pd, h5py, warnings
from sklearn.base import BaseEstimator
from sksurv.util import Surv
from sksurv.metrics import (concordance_index_censored, concordance_index_ipcw,
                            cumulative_dynamic_auc, integrated_brier_score)

DAYS_PER_MONTH = 30.4375


# ----------------------------------------------------------------- data
def load_gbsg2():
    from sksurv.datasets import load_gbsg2 as _l
    X, y = _l()
    d = pd.DataFrame({
        "age": X["age"].astype(float),
        "log_estrec": np.log1p(X["estrec"].astype(float)),
        "log_progrec": np.log1p(X["progrec"].astype(float)),
        "log_pnodes": np.log1p(X["pnodes"].astype(float)),
        "tsize": X["tsize"].astype(float),
        "horTh_yes": (X["horTh"] == "yes").astype(float),
        "menopausal_post": (X["menostat"] == "Post").astype(float),
        "grade_II": (X["tgrade"] == "II").astype(float),
        "grade_III": (X["tgrade"] == "III").astype(float),
    })
    yy = Surv.from_arrays(y["cens"].astype(bool), y["time"] / DAYS_PER_MONTH)
    return d, yy


import os
METABRIC_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "metabric.h5")


def load_metabric(path=METABRIC_PATH):
    f = h5py.File(path, "r")
    xs = np.vstack([f["train"]["x"][:], f["test"]["x"][:]]).astype(float)
    t = np.concatenate([f["train"]["t"][:], f["test"]["t"][:]]).astype(float)
    e = np.concatenate([f["train"]["e"][:], f["test"]["e"][:]]).astype(bool)
    cols = ["MKI67", "EGFR", "PGR", "ERBB2", "hormone_tx", "radiotherapy",
            "chemotherapy", "ER_positive", "age"]
    d = pd.DataFrame(xs, columns=cols)
    keep = t > 0
    return d[keep].reset_index(drop=True), Surv.from_arrays(e[keep], t[keep])


LOADERS = {"gbsg2": load_gbsg2, "metabric": load_metabric}
HORIZONS = {"gbsg2": (36.0, 60.0), "metabric": (60.0, 120.0)}  # months


# ------------------------------------------------- neural Cox (DeepSurv-style)
class NeuralCox(BaseEstimator):
    """Fully-connected network trained on the Cox partial likelihood (Breslow
    ties), pure NumPy with manual back-prop and Adam. Equivalent in spirit to
    DeepSurv (Katzman et al., 2018) without dropout/batch-norm."""

    def __init__(self, hidden=(32, 16), l2=1e-2, lr=2e-3, epochs=250, seed=0):
        self.hidden = hidden
        self.l2 = l2
        self.lr = lr
        self.epochs = epochs
        self.seed = seed

    # -- helpers
    def _init(self, d):
        rng = np.random.RandomState(self.seed)
        sizes = [d, *self.hidden, 1]
        self.W_ = [rng.randn(a, b) * np.sqrt(2.0 / a) for a, b in zip(sizes[:-1], sizes[1:])]
        self.b_ = [np.zeros(b) for b in sizes[1:]]

    def _forward(self, X):
        acts = [X]
        h = X
        for i, (W, b) in enumerate(zip(self.W_, self.b_)):
            h = h @ W + b
            if i < len(self.W_) - 1:
                h = np.maximum(h, 0)
            acts.append(h)
        return acts

    def risk(self, X):
        return self._forward(np.asarray(X, float))[-1].ravel()

    @staticmethod
    def _names(y):
        n = y.dtype.names
        return y[n[0]].astype(float), y[n[1]].astype(float)

    def fit(self, X, y):
        X = np.asarray(X, float)
        e, t = self._names(y)
        order = np.argsort(t, kind="stable")
        X, e, t = X[order], e[order], t[order]
        n = len(t)
        # tie groups: last index (ascending) of each tied block, first index for risk set
        uniq, first = np.unique(t, return_index=True)
        grp = np.searchsorted(uniq, t)
        last = np.append(first[1:], n) - 1
        first_idx = first[grp]       # first position with the same t -> risk set start
        last_idx = last[grp]
        self._init(X.shape[1])
        m = [np.zeros_like(w) for w in self.W_] + [np.zeros_like(b) for b in self.b_]
        v = [np.zeros_like(w) for w in self.W_] + [np.zeros_like(b) for b in self.b_]
        L = len(self.W_)
        b1, b2, eps = 0.9, 0.999, 1e-8
        for ep in range(1, self.epochs + 1):
            acts = self._forward(X)
            h = acts[-1].ravel()
            h = h - h.max()
            eh = np.exp(h)
            # S_i = sum_{j: t_j >= t_i} exp(h_j)   (suffix cumsum from first index of tie block)
            suf = np.cumsum(eh[::-1])[::-1]
            S = suf[first_idx]
            w = e / S
            # A_i = sum_{k: t_k <= t_i, event} 1/S_k  (prefix cumsum up to end of tie block)
            A = np.cumsum(w)[last_idx]
            grad_h = (-e + eh * A) / n
            # back-prop
            g = grad_h[:, None]
            gW, gb = [None] * L, [None] * L
            for i in range(L - 1, -1, -1):
                gW[i] = acts[i].T @ g + self.l2 * self.W_[i]
                gb[i] = g.sum(0)
                if i > 0:
                    g = (g @ self.W_[i].T) * (acts[i] > 0)
            grads = gW + gb
            params = self.W_ + self.b_
            for k, (p, gr) in enumerate(zip(params, grads)):
                m[k] = b1 * m[k] + (1 - b1) * gr
                v[k] = b2 * v[k] + (1 - b2) * gr ** 2
                p -= self.lr * (m[k] / (1 - b1 ** ep)) / (np.sqrt(v[k] / (1 - b2 ** ep)) + eps)
        # Breslow baseline cumulative hazard on training data
        h = self.risk(X)
        eh = np.exp(h - h.max())
        suf = np.cumsum(eh[::-1])[::-1]
        S = suf[first_idx] * np.exp(h.max())
        ev_t = uniq
        dH = np.zeros(len(uniq))
        np.add.at(dH, grp, e / S)
        self.unique_times_ = ev_t
        self.H0_ = np.cumsum(dH)
        self._ref = 0.0
        return self

    def predict(self, X):
        return self.risk(X)

    def surv_at(self, X, times):
        h = self.risk(X)
        idx = np.searchsorted(self.unique_times_, times, side="right") - 1
        H0 = np.where(idx >= 0, self.H0_[np.clip(idx, 0, None)], 0.0)
        return np.exp(-np.outer(np.exp(np.clip(h, -30, 30)), H0))

    def score(self, X, y):
        e, t = self._names(y)
        return concordance_index_censored(e.astype(bool), t, self.risk(X))[0]


# ----------------------------------------------------------- evaluation
def surv_at(model, X, times):
    """Survival probabilities S(t|x) at `times` for any model used here."""
    if hasattr(model, "surv_at"):
        return model.surv_at(X, times)
    fns = model.predict_survival_function(X)
    out = np.ones((len(fns), len(times)))
    for i, fn in enumerate(fns):
        idx = np.searchsorted(fn.x, times, side="right") - 1
        out[i] = np.where(idx >= 0, fn.y[np.clip(idx, 0, None)], 1.0)
    return out


def evaluate(model, Xtr, ytr, Xte, yte, horizons):
    """All metrics for one fitted model on one test fold."""
    res = {}
    e_te, t_te = yte[yte.dtype.names[0]], yte[yte.dtype.names[1]]
    risk = np.asarray(model.predict(Xte)).ravel()
    res["c_harrell"] = concordance_index_censored(e_te, t_te, risk)[0]
    tau = min(np.percentile(ytr[ytr.dtype.names[1]], 90), t_te.max() * 0.999)
    try:
        res["c_uno"] = concordance_index_ipcw(ytr, yte, risk, tau=tau)[0]
    except Exception:
        res["c_uno"] = np.nan
    for h in horizons:
        try:
            rh = np.asarray(model.risk_at(Xte, h)).ravel() if hasattr(model, "risk_at") else risk
            auc, _ = cumulative_dynamic_auc(ytr, yte, rh, [h])
            res[f"auc_{int(h)}"] = float(auc[0])
        except Exception:
            res[f"auc_{int(h)}"] = np.nan
    lo, hi = np.percentile(t_te[e_te], [10, 80])
    times = np.linspace(lo, hi, 25)
    try:
        S = surv_at(model, Xte, times)
        res["ibs"] = integrated_brier_score(ytr, yte, S, times)
    except Exception:
        res["ibs"] = np.nan
    return res
