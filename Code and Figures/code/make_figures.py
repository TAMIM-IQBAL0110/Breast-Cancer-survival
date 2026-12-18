"""Regenerates all figures (figs/*.png) and prints the calibration table (Table III) from saved results."""
import os, pickle, numpy as np, pandas as pd, warnings
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from lifelines import CoxPHFitter
from surv_lib import LOADERS, HORIZONS
warnings.filterwarnings('ignore'); os.makedirs('figs', exist_ok=True)
plt.rcParams.update({'font.size': 6.5, 'font.family': 'serif'})
A = pickle.load(open('res2/all9.pkl', 'rb'))
M = ['cox', 'spl', 'int', 'pw', 'splpw', 'coxnet', 'rsf', 'gbs', 'nn']
FS = {'cox': 'Cox', 'spl': 'Spl', 'int': 'Int', 'pw': 'PW', 'splpw': 'S+PW', 'coxnet': 'EN', 'rsf': 'RSF', 'gbs': 'GB', 'nn': 'NN'}
SH = {'cox': 'Cox', 'spl': 'Spline-Cox', 'pw': 'Piecewise-Cox', 'rsf': 'RSF', 'gbs': 'GB-Cox', 'nn': 'NeuralCox'}
TL = {'gbsg2': 'GBSG2 (n=686)', 'metabric': 'METABRIC (n=1903)'}
# Fig 1: C-index distributions
fig, ax = plt.subplots(2, 1, figsize=(3.4, 3.5))
for a, ds in zip(ax, A):
    data = [A[ds][m]['df'].c_harrell.values for m in M]
    a.boxplot(data, tick_labels=[FS[m] for m in M], widths=.55)
    for i, v in enumerate(data): a.scatter(np.random.RandomState(i).normal(i + 1, .05, len(v)), v, s=4, alpha=.5, c='k')
    a.set_title(TL[ds]); a.set_ylabel("Harrell's C"); a.tick_params(axis='x', labelsize=5.5)
plt.tight_layout(); plt.savefig('figs/fig1_cindex.png', dpi=300); plt.close()
# Fig 2: calibration (four representative models) + Table III
rows, curves = [], {}
for tag in ['main', 'extra']:
    for ds in A:
        p = f'res2/cal_{tag}_{ds}.pkl'
        if os.path.exists(p):
            r, c = pickle.load(open(p, 'rb')); rows += r; curves.update(c)
if rows:
    print(pd.DataFrame(rows).round(3).to_string(index=False))
    fig, ax = plt.subplots(2, 2, figsize=(3.4, 3.5))
    for j, ds in enumerate(A):
        for hi, h in enumerate(HORIZONS[ds]):
            a = ax[hi, j]; a.plot([0, 1], [0, 1], 'k--', lw=.8)
            for m in ['cox', 'pw', 'rsf', 'nn']:
                pr, ob = curves[(ds, h, m)]; a.plot(pr, ob, 'o-', ms=3, lw=1, label=SH[m] if m != 'nn' else 'NeuralCox')
            a.set_xlabel(f'Predicted S({int(h)} mo)'); a.set_ylabel('Observed (KM)'); a.set_title(f'{ds.upper()}, {int(h)} mo', fontsize=6.5)
    ax[0, 0].legend(fontsize=4.5, loc='upper left'); plt.tight_layout(); plt.savefig('figs/fig2_calibration.png', dpi=300); plt.close()
# Fig 3: Schoenfeld-based time-varying coefficient (file fig5_schoenfeld.png is cited as Fig. 3 in the paper)
fig, ax = plt.subplots(2, 2, figsize=(3.4, 3.2))
for a, (ds, col) in zip(ax.ravel(), [('metabric', 'age'), ('metabric', 'EGFR'), ('metabric', 'hormone_tx'), ('gbsg2', 'age')]):
    X, y = LOADERS[ds](); d = (X - X.mean()) / X.std(); d['T'] = y[y.dtype.names[1]]; d['E'] = y[y.dtype.names[0]].astype(int)
    cph = CoxPHFitter(penalizer=0.001).fit(d, 'T', 'E'); res = cph.compute_residuals(d, 'scaled_schoenfeld')[col] + cph.params_[col]
    tt = d.loc[res.index, 'T'].values; a.scatter(tt, res.values, s=1.5, alpha=.25, c='gray')
    g = pd.DataFrame({'t': tt, 'r': res.values, 'q': pd.qcut(tt, 8, duplicates='drop')}).groupby('q', observed=True)
    se = g.r.std() / np.sqrt(g.r.count()); a.errorbar(g.t.mean(), g.r.mean(), yerr=1.96 * se, fmt='o-', ms=3, lw=1, c='C3', capsize=1.5)
    a.axhline(cph.params_[col], ls='--', lw=.8, c='k'); a.set_xlim(0, np.percentile(tt, 99)); a.set_title(f'{ds.upper()}: {col}', fontsize=6.5)
    a.set_xlabel('Time (months)'); a.set_ylabel('Estimated log-HR per SD'); a.set_ylim(*np.percentile(res, [2, 98]))
plt.tight_layout(); plt.savefig('figs/fig5_schoenfeld.png', dpi=300); plt.close()
# Fig 4: permutation importance
SHOW = ['cox', 'pw', 'rsf', 'nn']; fig, ax = plt.subplots(2, 1, figsize=(3.4, 4.6))
for a, ds in zip(ax, A):
    nm = list(LOADERS[ds]()[0].columns); w = .2
    for i, m in enumerate(SHOW): a.barh(np.arange(len(nm)) + i * w, A[ds][m]['imps'].mean(0), height=w, label=SH[m])
    a.set_yticks(np.arange(len(nm)) + 1.5 * w); a.set_yticklabels(nm, fontsize=5.5); a.set_title(TL[ds]); a.set_xlabel('Mean drop in C (permutation)')
ax[0].legend(fontsize=5); plt.tight_layout(); plt.savefig('figs/fig3_importance.png', dpi=300); plt.close()
# Fig 5: tuned learning curves with +-1 SE bands
fig, ax = plt.subplots(1, 2, figsize=(3.4, 2.4))
for a, ds, sizes, full_n in [(ax[0], 'gbsg2', [50, 100, 200, 400], 548), (ax[1], 'metabric', [100, 200, 400, 800], 1522)]:
    for m in ['cox', 'spl', 'pw', 'rsf', 'gbs', 'nn']:
        arr = np.array([[pickle.load(open(f'lc3/{ds}_{m}_r{r}f{f}.pkl', 'rb'))[s] for s in sizes] for r in range(2) for f in range(5)])
        arr = np.hstack([arr, A[ds][m]['df'].query('rep<2').c_harrell.values[:, None]])
        mu = arr.mean(0); se = arr.std(0, ddof=1) / np.sqrt(len(arr)); xs = sizes + [full_n]
        a.plot(xs, mu, 'o-', ms=2.5, lw=1, label=SH[m]); a.fill_between(xs, mu - se, mu + se, alpha=.12)
        print(ds, m, mu.round(3).tolist())
    a.set_xscale('log'); a.set_xlabel('Training size'); a.set_title(ds.upper(), fontsize=6.5)
ax[0].set_ylabel("Held-out Harrell's C"); ax[0].legend(fontsize=4.2)
plt.tight_layout(); plt.savefig('figs/fig4_learning.png', dpi=300); plt.close()
