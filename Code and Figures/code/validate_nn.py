import numpy as np, warnings
warnings.filterwarnings('ignore')
from surv_lib import NeuralCox, load_gbsg2
from sksurv.linear_model import CoxPHSurvivalAnalysis
from sksurv.metrics import concordance_index_censored
from sksurv.util import Surv
from sklearn.preprocessing import StandardScaler
# 1) finite-difference gradient check of the partial-likelihood gradient (with tied times)
rng=np.random.RandomState(0); n=60
X=rng.randn(n,4); t=rng.randint(1,15,n).astype(float); e=rng.rand(n)<.6
y=Surv.from_arrays(e,t)
def loss(m,X,e,t):
    o=np.argsort(t,kind='stable'); X,e,t=X[o],e[o],t[o]
    h=m.risk(X); L=0
    for i in range(len(t)):
        if e[i]: L-= h[i]-np.log(np.exp(h[t>=t[i]]).sum())
    return L/len(t)
m=NeuralCox(hidden=(5,),l2=0.0,epochs=1,lr=0.0); m.fit(X,y)   # lr=0: weights stay at init
# analytic gradient replicated by taking one epoch with SGD-free path: recompute via module internals
import types
def analytic_grad(m,X,y):
    X=np.asarray(X,float); e_,t_=m._names(y); o=np.argsort(t_,kind='stable'); X,e_,t_=X[o],e_[o],t_[o]; n=len(t_)
    uniq,first=np.unique(t_,return_index=True); grp=np.searchsorted(uniq,t_); last=np.append(first[1:],n)-1
    fi,li=first[grp],last[grp]; acts=m._forward(X); h=acts[-1].ravel(); eh=np.exp(h-h.max())
    S=np.cumsum(eh[::-1])[::-1][fi]; A=np.cumsum(e_/S)[li]; g=((-e_+eh*A)/n)[:,None]
    gW=[None]*len(m.W_)
    for i in range(len(m.W_)-1,-1,-1):
        gW[i]=acts[i].T@g
        if i>0: g=(g@m.W_[i].T)*(acts[i]>0)
    return gW
gW=analytic_grad(m,X,y); worst=0
for li_ in range(len(m.W_)):
    for _ in range(6):
        a,b=rng.randint(m.W_[li_].shape[0]),rng.randint(m.W_[li_].shape[1]); eps=1e-5
        m.W_[li_][a,b]+=eps; Lp=loss(m,X,e,t); m.W_[li_][a,b]-=2*eps; Lm=loss(m,X,e,t); m.W_[li_][a,b]+=eps
        num=(Lp-Lm)/(2*eps); worst=max(worst,abs(num-gW[li_][a,b])/(abs(num)+1e-8))
print('max relative gradient error (finite diff vs analytic, with ties):',f'{worst:.2e}')
# 2) linear network (no hidden layer) should reproduce Cox PH on GBSG2
Xd,yd=load_gbsg2(); Xs=StandardScaler().fit_transform(Xd.values)
ref=CoxPHSurvivalAnalysis(alpha=1e-6).fit(Xs,yd); lin=NeuralCox(hidden=(),l2=0.0,lr=0.05,epochs=4000).fit(Xs,yd)
r1,r2=ref.predict(Xs),lin.predict(Xs)
print('linear NeuralCox vs CoxPH: corr of risk scores',round(np.corrcoef(r1,r2)[0,1],5),
      '| C',round(concordance_index_censored(yd['cens'] if 'cens' in yd.dtype.names else yd['event'],yd[yd.dtype.names[1]],r2)[0],4),
      'vs',round(concordance_index_censored(yd[yd.dtype.names[0]],yd[yd.dtype.names[1]],r1)[0],4))
