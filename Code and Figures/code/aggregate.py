"""Aggregate per-fold results (res2/*.pkl) -> res2/all9.pkl and print Table I/II statistics
(corrected resampled t-test, Holm, Benjamini-Hochberg, TOST equivalence at +-0.02, minimum detectable effect)."""
import pickle, numpy as np, pandas as pd, warnings
from scipy import stats
warnings.filterwarnings('ignore')
M = ['cox', 'spl', 'int', 'pw', 'splpw', 'coxnet', 'rsf', 'gbs', 'nn']
A = {}
for ds in ['gbsg2', 'metabric']:
    R = {}
    for m in M:
        recs, oof, imps = [], {}, {}
        for r in range(3):
            for f in range(5):
                d = pickle.load(open(f'res2/{ds}_{m}_r{r}f{f}.pkl', 'rb')); recs.append(d['record'])
                if r == 0:
                    oof[f] = dict(idx=d['idx'], risk=d['risk'], S=d['S']); imps[f] = d['imp']
        R[m] = dict(df=pd.DataFrame(recs).sort_values(['rep', 'fold']).reset_index(drop=True),
                    oof=[oof[f] for f in range(5)], imps=np.array([imps[f] for f in range(5)]))
    A[ds] = R
pickle.dump(A, open('res2/all9.pkl', 'wb'))
DEL = 0.02
for ds in A:
    base = A[ds]['cox']['df']; ntr, nte = base.n_train[0], base.n_test[0]
    ks = ['c_harrell', 'auc_36', 'auc_60', 'ibs'] if ds == 'gbsg2' else ['c_harrell', 'auc_60', 'auc_120', 'ibs']
    print('==', ds, '(Table I: mean over 15 folds)')
    print(pd.DataFrame({m: {k: f"{A[ds][m]['df'][k].mean():.3f}" for k in ['c_harrell', 'c_uno'] + ks[1:]} for m in M}).T.to_string())
    lab, ps = [], []
    for m in M[1:]:
        for k in ks:
            d = A[ds][m]['df'][k] - base[k]; K = len(d)
            se = np.sqrt((1 / K + nte / ntr) * d.var(ddof=1)); p = 2 * stats.t.sf(abs(d.mean() / se), K - 1)
            lab.append((m, k, d.mean(), se)); ps.append(p)
    ps = np.array(ps); n = len(ps); o = np.argsort(ps)
    holm = np.empty(n); run = 0
    for r, i in enumerate(o): run = max(run, min(1, (n - r) * ps[i])); holm[i] = run
    bh = np.empty(n); run = 1
    for r, i in list(enumerate(o))[::-1]: run = min(run, ps[i] * n / (r + 1)); bh[i] = run
    t95, t90, tp = stats.t.ppf(.975, 14), stats.t.ppf(.95, 14), stats.t.ppf(.8, 14)
    print('-- paired comparisons vs Cox (Table II)')
    for (m, k, mu, se), p, h, b in zip(lab, ps, holm, bh):
        if k == 'c_harrell':
            eq = (mu - t90 * se > -DEL) and (mu + t90 * se < DEL)
            print(f"{m:6s} dC={mu:+.4f} [{mu - t95 * se:+.4f},{mu + t95 * se:+.4f}] p={p:.3f} holm={h:.3f} bh={b:.3f} eq={'Y' if eq else 'N'} MDE80={(t95 + tp) * se:.3f}")
        else:
            print(f"      {m:6s} {k:8s} d={mu:+.4f} p={p:.3f} holm={h:.3f} bh={b:.3f}")
