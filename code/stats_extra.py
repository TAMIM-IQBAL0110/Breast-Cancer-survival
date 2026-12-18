"""Patient-level paired bootstrap of C differences (first-repeat folds) and Spearman effect sizes for Schoenfeld residuals."""
import pickle, numpy as np, warnings
from scipy import stats
from lifelines import CoxPHFitter
from sksurv.metrics import concordance_index_censored
from surv_lib import LOADERS
warnings.filterwarnings('ignore')
A = pickle.load(open('res2/all9.pkl', 'rb')); M = list(A['gbsg2'].keys()); rng = np.random.RandomState(7); B = 500
for ds in A:
    X, y = LOADERS[ds](); e = y[y.dtype.names[0]]; t = y[y.dtype.names[1]]
    cb = {m: np.zeros(B) for m in M}
    for f in range(5):
        idx = A[ds]['cox']['oof'][f]['idx']; n = len(idx)
        for b in range(B):
            s = rng.randint(0, n, n); ii = idx[s]
            for m in M: cb[m][b] += concordance_index_censored(e[ii], t[ii], A[ds][m]['oof'][f]['risk'][s])[0] / 5
    print('==', ds, 'patient-level bootstrap dC vs Cox [2.5,97.5]%')
    for m in M[1:]:
        d = cb[m] - cb['cox']; print(f'  {m:7s} {d.mean():+.4f} [{np.percentile(d, 2.5):+.4f},{np.percentile(d, 97.5):+.4f}]')
for ds in A:
    X, y = LOADERS[ds](); d = (X - X.mean()) / X.std(); d['T'] = y[y.dtype.names[1]]; d['E'] = y[y.dtype.names[0]].astype(int)
    cph = CoxPHFitter(penalizer=0.001).fit(d, 'T', 'E'); res = cph.compute_residuals(d, 'scaled_schoenfeld')
    tt = d.loc[res.index, 'T']
    print('Schoenfeld Spearman rho (scaled residual vs time),', ds, {c: round(stats.spearmanr(res[c], tt)[0], 3) for c in X.columns})
