import sys, pickle, numpy as np, pandas as pd, warnings, time
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from lifelines import CoxPHFitter
from surv_lib import LOADERS, HORIZONS
warnings.filterwarnings('ignore')
A=pickle.load(open('res2/all9.pkl','rb')); M=sys.argv[2].split(',')
SH={'cox':'Cox','spl':'Spline-Cox','pw':'Piecewise-Cox','coxnet':'EN-Cox','rsf':'RSF','gbs':'GB-Cox','nn':'NeuralCox'}
plt.rcParams.update({'font.size':6.5,'font.family':'serif'})
def km_at(t,e,h):
    o=np.argsort(t); t,e=t[o],e[o]; n=len(t); s=1.0
    for i in np.where(e)[0]:
        if t[i]>h: break
        s*=1-1/(n-i)      # ties handled approximately (sequential)
    return s
def grouped(S,t,e,h,g=5):
    q=pd.qcut(S,g,labels=False,duplicates='drop'); pr=[];ob=[]
    for k in np.unique(q):
        m=q==k; pr.append(S[m].mean()); ob.append(km_at(t[m],e[m],h))
    return np.array(pr),np.array(ob)
def slope(S,t,e):
    lp=np.log(-np.log(np.clip(S,1e-6,1-1e-6))); d=pd.DataFrame({'lp':lp,'T':t,'E':e.astype(int)})
    try: return CoxPHFitter().fit(d,'T','E').params_['lp']
    except Exception: return np.nan
DS=sys.argv[1]; rng=np.random.RandomState(11); B=100; t0=time.time(); rows=[]; curves={}
for ds in [DS]:
    X,y=LOADERS[ds](); e=y[y.dtype.names[0]]; t=y[y.dtype.names[1]]
    for hi,h in enumerate(HORIZONS[ds]):
        for m in M:
            o=A[ds][m]['oof']; idx=np.concatenate([x['idx'] for x in o]); S=np.vstack([x['S'] for x in o])[:,hi]
            tt,ee=t[idx],e[idx]; pr,ob=grouped(S,tt,ee,h); mae=np.mean(np.abs(pr-ob)); sl=slope(S,tt,ee)
            curves[(ds,h,m)]=(pr,ob); bm=[];bs=[]
            for b in range(B):
                s=rng.randint(0,len(idx),len(idx)); p2,o2=grouped(S[s],tt[s],ee[s],h); bm.append(np.mean(np.abs(p2-o2))); bs.append(slope(S[s],tt[s],ee[s]))
            rows.append(dict(ds=ds,h=h,model=m,mae=mae,mae_lo=np.percentile(bm,2.5),mae_hi=np.percentile(bm,97.5),slope=sl,sl_lo=np.nanpercentile(bs,2.5),sl_hi=np.nanpercentile(bs,97.5)))
        print(ds,h,round(time.time()-t0),'s',flush=True)
pickle.dump((rows,curves),open(f'res2/cal_{sys.argv[3]}_{DS}.pkl','wb')); print('saved',DS)
