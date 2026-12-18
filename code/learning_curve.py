import sys, os, time, pickle, warnings, numpy as np
from sklearn.model_selection import StratifiedKFold, KFold, GridSearchCV
from surv_lib import *
from models import make_model
warnings.filterwarnings('ignore')
mn=sys.argv[1]; BUDGET=float(sys.argv[2]); ds=sys.argv[3]; SEED=2026
X,y=LOADERS[ds](); Xv=X.values; ev=y[y.dtype.names[0]]; SIZES={'gbsg2':[50,100,200,400],'metabric':[100,200,400,800]}[ds]; t0=time.time(); done=0
for rep in range(2):
    for fold,(tr,te) in enumerate(StratifiedKFold(5,shuffle=True,random_state=SEED+rep).split(Xv,ev)):
        fn=f'lc3/{ds}_{mn}_r{rep}f{fold}.pkl'
        if os.path.exists(fn): done+=1; continue
        if time.time()-t0>BUDGET: continue
        rng=np.random.RandomState(1000*rep+fold); out={}
        for s in SIZES:
            sub=rng.choice(tr,s,replace=False)
            pipe,grid=make_model(mn,ds,SEED)
            gs=GridSearchCV(pipe,grid,cv=KFold(3,shuffle=True,random_state=SEED),refit=True).fit(Xv[sub],y[sub])
            b=gs.best_estimator_; r=np.asarray(b[-1].predict(b[:-1].transform(Xv[te]))).ravel()
            out[s]=concordance_index_censored(y[te][y.dtype.names[0]],y[te][y.dtype.names[1]],r)[0]
        pickle.dump(out,open(fn,'wb')); done+=1
print(mn,done,'/10 folds',round(time.time()-t0))
