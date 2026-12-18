import sys, os, time, pickle, warnings, numpy as np
from sklearn.model_selection import StratifiedKFold, KFold, GridSearchCV
from surv_lib import *
from models import make_model
warnings.filterwarnings("ignore")
ds, mname = sys.argv[1], sys.argv[2]
BUDGET = float(sys.argv[3]) if len(sys.argv) > 3 else 230
SEED = 2026
X, y = LOADERS[ds](); Xv = X.values; ev = y[y.dtype.names[0]]; horizons = HORIZONS[ds]
t0 = time.time(); done = 0; total = 15
for rep in range(3):
    skf = StratifiedKFold(5, shuffle=True, random_state=SEED + rep)
    for fold, (tr, te) in enumerate(skf.split(Xv, ev)):
        fn = f"res2/{ds}_{mname}_r{rep}f{fold}.pkl"
        if os.path.exists(fn): done += 1; continue
        if time.time() - t0 > BUDGET: continue
        pipe, grid = make_model(mname, ds, SEED)
        gs = GridSearchCV(pipe, grid, cv=KFold(3, shuffle=True, random_state=SEED), refit=True, error_score="raise")
        gs.fit(Xv[tr], y[tr]); best = gs.best_estimator_
        pre, m = best[:-1], best[-1]
        Xtr_s, Xte_s = pre.transform(Xv[tr]), pre.transform(Xv[te])
        r = evaluate(m, Xtr_s, y[tr], Xte_s, y[te], horizons)
        r.update(rep=rep, fold=fold, n_train=len(tr), n_test=len(te), params=str(gs.best_params_))
        out = dict(record=r)
        if rep == 0:
            out["idx"] = te; out["risk"] = np.asarray(m.predict(Xte_s)).ravel()
            out["S"] = surv_at(m, Xte_s, np.array(horizons))
            rng = np.random.RandomState(SEED + fold); e_te, t_te = y[te][y.dtype.names[0]], y[te][y.dtype.names[1]]
            drop = []
            for j in range(Xv.shape[1]):
                dd = []
                for _ in range(5):
                    Xp = Xv[te].copy(); Xp[:, j] = rng.permutation(Xp[:, j])
                    dd.append(r["c_harrell"] - concordance_index_censored(e_te, t_te, np.asarray(m.predict(pre.transform(Xp))).ravel())[0])
                drop.append(np.mean(dd))
            out["imp"] = drop
        pickle.dump(out, open(fn, "wb")); done += 1
        print(f"{ds} {mname} r{rep}f{fold} C={r['c_harrell']:.3f} t={time.time()-t0:.0f}s", flush=True)
print(f"{ds} {mname}: {done}/{total} folds complete")
