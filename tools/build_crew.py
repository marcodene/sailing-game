# Costruisce i due velisti dal modello umano di MakeHuman (CC0): corpo, muta, giubbino, guanti, calzari, cappellino, occhiali.
import json, numpy as np, base64, sys, trimesh
A='/tmp/mh/a/'; rng=np.random.default_rng(5)
V=[];UV=[];F={};g=None
for l in open(A+'base.obj'):
    if l.startswith('v '): V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith('g '): g=l.split()[1]; F.setdefault(g,[])
    elif l.startswith('f '): F[g].append([int(x.split('/')[0])-1 for x in l.split()[1:]])
V=np.array(V); quads=np.array([f if len(f)==4 else f+[f[2]] for f in F['body']]); NB=quads.max()+1
def target(n):
    D=np.zeros_like(V)
    for l in open(A+n+'.target'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); D[int(a[0])]=[float(x) for x in a[1:4]]
    return D
sk=json.load(open(A+'default.mhskel')); wj=json.load(open(A+'default_weights.mhw'))['weights']
BN=['hips','spine','chest','neck','head','clavL','clavR','uarmL','uarmR','farmL','farmR','handL','handR','thighL','thighR','shinL','shinR','footL','footR']; ix={b:i for i,b in enumerate(BN)}
def mapb(b):
    s='L' if b.endswith('.L') else 'R'; n=b.rsplit('.',1)[0]
    if n in('root','pelvis','spine05'): return 'hips'
    if n in('spine04','spine03'): return 'spine'
    if n in('spine02','spine01','breast'): return 'chest'
    if n.startswith('neck'): return 'neck'
    if n in('clavicle','shoulder01'): return 'clav'+s
    if n.startswith('upperarm'): return 'uarm'+s
    if n.startswith('lowerarm'): return 'farm'+s
    if n.startswith(('wrist','finger','metacarpal')): return 'hand'+s
    if n.startswith('upperleg'): return 'thigh'+s
    if n.startswith('lowerleg'): return 'shin'+s
    if n.startswith(('foot','toe')): return 'foot'+s
    return 'head'
W=np.zeros((len(V),len(BN)));
for b,l in wj.items():
    j=ix[mapb(b)]
    for i,w in l: W[int(i),j]+=w
W=W[:NB]; W/=np.maximum(W.sum(1,keepdims=True),1e-9)
tri=np.vstack([quads[:,[0,1,2]],quads[:,[0,2,3]]]); tri=tri[(tri[:,0]!=tri[:,1])&(tri[:,1]!=tri[:,2])&(tri[:,2]!=tri[:,0])]
edges=np.unique(np.sort(np.vstack([tri[:,[0,1]],tri[:,[1,2]],tri[:,[2,0]]]),1),axis=0)
import scipy.sparse as sp
Adj=sp.coo_matrix((np.ones(len(edges)*2),(np.r_[edges[:,0],edges[:,1]],np.r_[edges[:,1],edges[:,0]])),(NB,NB)).tocsr(); deg=np.asarray(Adj.sum(1)).ravel(); deg[deg==0]=1
def smooth(X,mask,n,k=.5):
    X=X.copy()
    for _ in range(n): X+= (k*mask)[:,None]*((Adj@X)/deg[:,None]-X)
    return X
def smooths(x,n):
    for _ in range(n): x=.5*x+.5*(Adj@x)/deg
    return x
def normals(P,T=tri):
    n=np.zeros_like(P); f=np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]])
    for k in range(3): np.add.at(n,T[:,k],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def clip(t,f,*arr):
    '''tiene f>=0, tagliando i triangoli; restituisce triangoli e array estesi con i nuovi vertici'''
    arr=[a.copy() for a in arr]; n=len(f); new={}; ext=[]; out=[]
    def cut(a,b):
        k=(min(a,b),max(a,b))
        if k not in new: q=f[a]/(f[a]-f[b]); new[k]=n+len(ext); ext.append((a,b,q))
        return new[k]
    pos=f>=0; c=pos[t].sum(1); out+=t[c==3].tolist()
    for tr in t[(c>0)&(c<3)]:
        tr=list(tr)
        while not (pos[tr[0]] and not pos[tr[2]]) : tr=tr[1:]+tr[:1]
        a,b,d=tr
        if pos[b]: x=cut(b,d); y=cut(a,d); out+=[[a,b,x],[a,x,y]]
        else: x=cut(a,b); y=cut(a,d); out+=[[a,x,y]]
    if ext:
        A_=np.array([e[0] for e in ext]);B_=np.array([e[1] for e in ext]);Q=np.array([e[2] for e in ext])[:,None]; arr=[np.vstack([a,a[A_]*(1-Q)+a[B_]*Q]) for a in arr]
    return np.array(out,int).reshape(-1,3),arr
def border(t):
    e=np.vstack([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]); k=np.sort(e,1); _,i,c=np.unique(k,axis=0,return_index=True,return_counts=True); return e[i[c==1]]
def shell(t,outer,inner,uv,col,w,dark=.35):
    '''superficie esterna piu' bordo con spessore'''
    n=len(outer); r=[]
    for a,b in border(t): r+=[[a,a+n,b],[b,a+n,b+n]]
    return np.vstack([outer,inner]),np.vstack([t,np.array(r)]),np.vstack([uv,uv]),np.vstack([col,col*dark]),np.vstack([w,w])
ss=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def rot(ax,a): ax=ax/np.linalg.norm(ax); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K

def build(mix, skin, hair, who):
    P=V.copy()
    for n,k in mix: P+=target(n)*k
    J=lambda n:P[sk['joints'][n]].mean(0); H=lambda b:J(sk['bones'][b]['head']); T_=lambda b:J(sk['bones'][b]['tail'])
    P0=P.copy()
    # mani chiuse sulla scotta
    for s in 'LR':
        k=H('finger2-1.'+s); l=H('finger5-1.'+s); wr=H('wrist.'+s); across=l-k; fw=(k+l)/2-wr; pn=np.cross(across,fw)*(1 if s=='L' else -1); pn/=np.linalg.norm(pn)
        for f in range(2,6):
            Q=[(H(f'finger{f}-{i}.{s}'),T_(f'finger{f}-{i}.{s}')) for i in (1,2,3)]; d=Q[0][1]-Q[0][0]; ax=np.cross(d,pn); M=np.eye(4)
            for i,a in enumerate((1.05,1.45,.75)):
                R=np.eye(4); c=Q[i][0]; r=rot(ax,a*SGN); R[:3,:3]=r; R[:3,3]=c-r@c; M=M@R
                ids=np.array([int(q[0]) for q in wj[f'finger{f}-{i+1}.{s}']]); ws=np.array([q[1] for q in wj[f'finger{f}-{i+1}.{s}']]); P[ids]+=ws[:,None]*((P0[ids]@M[:3,:3].T+M[:3,3])-P0[ids])
        Q=[(H(f'finger1-{i}.{s}'),) for i in (1,2,3)]; 
        P0b=P.copy()
    Pm=P0  # articolazioni dalla posa di partenza
    jo=lambda n: Pm[sk['joints'][n]].mean(0)*.1
    H2=lambda b: jo(sk['bones'][b]['head']); T2=lambda b: jo(sk['bones'][b]['tail'])
    P=P[:NB]*.1; low=P[:,1].min(); 
    seg={'hips':(H2('root'),H2('spine04')),'spine':(H2('spine04'),H2('spine02')),'chest':(H2('spine02'),H2('neck01')),'neck':(H2('neck01'),H2('head')),'head':(H2('head'),H2('head')+[0,.2,0])}
    for s in 'LR':
        S='.'+s; seg['clav'+s]=(H2('clavicle'+S),H2('upperarm01'+S)); seg['uarm'+s]=(H2('upperarm01'+S),H2('lowerarm01'+S)); seg['farm'+s]=(H2('lowerarm01'+S),H2('wrist'+S)); seg['hand'+s]=(H2('wrist'+S),T2('finger3-1'+S)); seg['thigh'+s]=(H2('upperleg01'+S),H2('lowerleg01'+S)); seg['shin'+s]=(H2('lowerleg01'+S),H2('foot'+S)); seg['foot'+s]=(H2('foot'+S),T2('toe2-1'+S))
    hy=seg['head'][0][1]; w=W; wa=lambda *b: w[:,[ix[x] for x in b]].sum(1); N=normals(P); x,y,z=P.T
    head=wa('head'); arm=wa('uarmL','uarmR','farmL','farmR','handL','handR'); hand=wa('handL','handR'); foot=wa('footL','footR'); neck=wa('neck'); torso=wa('hips','spine','chest','clavL','clavR'); leg=wa('thighL','thighR','shinL','shinR')
    # viso: riferimenti
    fm=(head>.9); top=y[fm].max(); eyeY=(P[F['helper-l-eye'][0][0]] if 0 else None); el=np.array(sorted(set(i for f in F['helper-l-eye'] for i in f))); er=np.array(sorted(set(i for f in F['helper-r-eye'] for i in f))); cL=Pm[el].mean(0)*.1; cR=Pm[er].mean(0)*.1; eY=(cL[1]+cR[1])/2; eZ=(cL[2]+cR[2])/2; ipd=cL[0]-cR[0]; chinY=y[(head>.5)&(z>eZ-.02)&(np.abs(x)<.02)].min()
    # --- muta: liscia, un filo piu' spessa della pelle
    nk=seg['neck'][0]; fcol=y-(nk[1]+.004-.16*(z-nk[2])) # colletto: piu' basso davanti
    trunk=(1-ss(.35,.65,hand))*(1-foot)*ss(.012,-.02,fcol); S1=smooth(P,trunk,6,.45); suit=S1+normals(S1)*(.0040*trunk+.0035*np.exp(-(fcol/.012)**2)*(neck>.1))[:,None]; gl=smooth(P,(hand>.4)*1.,1,.3)+N*.0024
    base=np.where((hand>.5)[:,None],gl,suit); out=[]; Z2=np.zeros((NB,2)); fh=hand-.5+.0
    tips=np.zeros(NB)
    for s in 'LR':
        for f in range(1,6):
            for q,k in ((3,1.),(2,.62)):
                for i,wv in wj[f'finger{f}-{q}.{s}']:
                    if i<NB: tips[int(i)]=max(tips[int(i)],wv*k)
    fsk=np.where((neck+head)>.02,fcol,-.05)
    # colore della pelle
    def skincol():
        c=np.tile(np.array(skin),(NB,1)); X=P; face=ss(eZ-.07,eZ+.005,z)*(head>.5); red=np.array([1.10,.80,.76]); n1=np.exp(-(((np.abs(x)-.040)/.020)**2+((y-(eY-.042))/.020)**2))*face; nose=np.exp(-((x/.014)**2+((y-(eY-.040))/.018)**2))*face; c*=1+(red-1)*(np.clip(n1*.75+nose*.8,0,1))[:,None]
        mY=eY-(eY-chinY)*.635; lip=np.exp(-((x/.021)**4+((y-mY)/.0068)**2))*ss(eZ-.01,eZ+.012,z); c=c*(1-lip[:,None]*.85)+np.array(skin)*np.array([.90,.58,.56])*lip[:,None]*.85
        beard=ss(eY-.040,eY-.075,y)*ss(chinY-.05,chinY-.01,y)*(head>.4)*ss(eZ-.10,eZ-.05,z)*(1-lip); c*=1-beard[:,None]*np.array([.20,.17,.13])*who['beard']
        br=np.exp(-(((np.abs(x)-.031)/.016)**4+((y-(eY+.0215+.004*np.cos((np.abs(x)-.03)*60)))/.0045)**2))*face; c=c*(1-br[:,None]*.8)+np.array(hair)*br[:,None]*.8
        ear=ss(.062,.076,np.abs(x))*(head>.8)*(y>eY-.06)*(y<eY+.03); c*=1+(np.array([1.06,.84,.80])-1)*ear[:,None]; c*=(1+rng.normal(0,.018,(NB,1))); return np.clip(c,0,1)
    sc=skincol(); add=lambda t,p,uv,c,m,ww: out.append((p,t,uv,c,m,ww))
    scalp=np.where(head>.5,.016-(y-(eY+.043+(z-eZ)*.16)),1); t,(p,c,ww)=clip(tri,np.minimum(fsk,scalp),P,sc,w); add(t,p,np.zeros((len(p),2)),c,'face',ww); t,(p,c,ww)=clip(tri[(hand[tri]>.4).all(1)],tips-.5,gl,sc,w); add(t,p,np.zeros((len(p),2)),c,'skin',ww)
    # muta: pannelli neri e grigi
    lat=np.abs(N[:,0]); blk=np.array([.020,.021,.025]); gry=np.array([.075,.080,.092]); k=np.zeros(NB); k=np.maximum(k,ss(.55,.9,wa('uarmL','uarmR','farmL','farmR'))*.9*who['sleeve']); kn=np.exp(-(((y-seg['shinL'][0][1]-.01)/.085)**2))*ss(-.2,.35,N[:,2])*(leg>.5); k=np.maximum(k,kn*.75); sideP=ss(.72,.86,lat)*(leg>.4)*ss(.05,.25,y-low-.1); k=np.maximum(k,sideP*.55*who['side']); col=blk*(1-k[:,None])+gry*k[:,None]; ank=np.minimum(y-(seg['footL'][0][1]+.095),9); body=~((hand[tri]>.62).all(1))&~((y[tri]<seg['footL'][0][1]+.05).all(1)); suit_=(tri[body],-fsk+.004,suit,col,w)
    # guanti a mezze dita, con polsino
    cg=np.tile(np.array(who['glove']),(NB,1))*(.72+.28*ss(0,.5,np.abs(N[:,2])))[:,None]; th=tri[(hand[tri]>.02).any(1)]; gp=gl+N*(.0016+.0030*np.exp(-((hand-.45)/.14)**2))[:,None]; t,(p,c,ww,g2)=clip(th,hand-.30,gp,cg,w,tips[:,None]); t,(p,c,ww)=clip(t,.5-g2[:,0],p,c,ww); add(t,p,np.zeros((len(p),2)),c,'glove',ww)
    # calzari: gambale sulla caviglia, scarpa dalla forma chiusa del piede
    bl=smooth(P,((foot>.02)|(y<seg['footL'][0][1]+.16))*1.,8,.5); bl=bl+normals(bl)*.0085; cb=np.tile(np.array([.020,.020,.023]),(NB,1)); fb=seg['footL'][0][1]+.115-y; tb=tri[(y[tri]>seg['footL'][0][1]-.015).any(1)]; t,(p,c,ww)=clip(tb,np.where(leg+foot>.5,fb,-.05),bl,cb,w); add(t,p,np.zeros((len(p),2)),c+.05*np.exp(-((p[:,1:2]-seg['footL'][0][1]-.108)/.006)**2),'boot',ww)
    for s in 'LR':
        fp=P[(w[:,ix['foot'+s]]>.35)&(y<seg['foot'+s][0][1]+.012)]; hl=trimesh.convex.convex_hull(fp).subdivide_to_size(.018); hp,ht=np.asarray(hl.vertices).copy(),np.asarray(hl.faces); he=np.vstack([ht[:,[0,1]],ht[:,[1,2]],ht[:,[2,0]]]); nn=len(hp); aa=sp.coo_matrix((np.ones(len(he)),(he[:,0],he[:,1])),(nn,nn)).tocsr(); dg=np.asarray(aa.sum(1)).ravel()[:,None]
        for _ in range(9): hp=hp*.5+.5*(aa@hp)/dg
        hn=normals(hp,ht); hp=hp+hn*np.where(hp[:,1:2]<low+.03,.007,.0095); hp[:,1]=np.maximum(hp[:,1],low-.010); so=ss(low+.021,low+.015,hp[:,1])[:,None]; hc=np.array([.020,.020,.023])*(1-so)+np.array([.20,.21,.22])*so; toe=ss(.03,.07,hp[:,2]-seg['foot'+s][0][2]-.05)[:,None]*(1-so); hc=hc+toe*.030; hw_=np.zeros((nn,len(BN))); up_=ss(seg['foot'+s][0][1]-.01,seg['foot'+s][0][1]+.03,hp[:,1]); hw_[:,ix['foot'+s]]=1-up_*.4; hw_[:,ix['shin'+s]]=up_*.4; add(ht,hp,np.zeros((nn,2)),hc,'boot',hw_)
    # --- giubbino salvagente: schiuma sopra il busto, giromanica e scollo tagliati puliti
    yT=seg['chest'][1][1]; yB=seg['spine'][0][1]-.045; tm=((torso+arm)>.5)*(neck<.9); B=smooth(P,tm*(1-ss(.45,.75,wa('uarmL','uarmR'))),160,.5); B=B+(P-B)*ss(yT-.10,yT-.02,y)[:,None]*.35; Nv=normals(B); Nv=smooth(Nv,np.ones(NB),45,.6); Nv/=np.linalg.norm(Nv,axis=1,keepdims=True); ax_=np.abs(P[:,0]); shx=abs(seg['uarmL'][0][0]); shy=seg['uarmL'][0][1]
    armh=np.hypot((ax_-(shx+.008))/.074,(y-(shy-.036))/.112)-1; armh=np.where(ax_>shx+.012,-1,armh); fneck=np.hypot(P[:,0]/.082,(y-(yT+.050-.10*ss(-.02,.06,z-nk[2])))/.085)-1; hem=(y-yB)/.05; fv=np.minimum.reduce([armh*.075,fneck*.08,hem*.05]); wv=w.copy()
    for q in ('uarmL','uarmR'): wv[:,ix[q]]*=.25
    wv/=wv.sum(1,keepdims=True); wv=smooth(wv,tm*1.,10); ang=np.arctan2(P[:,0],z-np.median(z[(torso>.9)])); uvv=np.c_[ang/(2*np.pi)+.5,(y-yB)/(yT+.06-yB)]
    # sotto il giubbino la muta non serve: toglierla evita che spunti fuori quando il braccio si alza
    ht_,hf_,*ha_=suit_; under=np.where((torso+arm)>.5,.016-fv,1); t,(p,c,ww)=clip(ht_,np.minimum(hf_,under),*ha_); add(t,p,np.zeros((len(p),2)),c,'suit',ww)
    d_=np.clip(fv,0,1); gap=np.maximum(0,((P-B)*Nv).sum(1)); gap=smooths(np.minimum(gap,.03),70); th_=gap+.012+.024*np.sqrt(ss(0,.055,d_)); sel=tri[((torso+arm)[tri]>.5).all(1)&(ax_[tri]<shx+.02).all(1)&~((ang[tri].max(1)-ang[tri].min(1))>3)]; seamT=tri[((torso+arm)[tri]>.5).all(1)&(ax_[tri]<shx+.02).all(1)&((ang[tri].max(1)-ang[tri].min(1))>3)]
    uv2=uvv.copy(); uv2[uv2[:,0]<.5,0]+=1.0 # cucitura dietro
    for tt,uu in ((np.vstack([sel]),uvv),(seamT,np.minimum(uv2,.9999))):
        if not len(tt): continue
        t,(p,inn,u,c,ww)=clip(tt,fv,B+Nv*th_[:,None],P+N*.0045,uu,np.ones((NB,3))*(.70+.30*ss(0,.02,d_))[:,None],wv); add(t,p,u,c,'vest',ww)
    t,(p,inn,u,c,ww)=clip(np.vstack([sel,seamT]),fv,B+Nv*th_[:,None],P+N*.0045,uvv,np.ones((NB,3))*.6,wv); r=[]; n0=len(p)
    for a_,b_ in border(t): r+=[[a_,a_+n0,b_],[b_,a_+n0,b_+n0]]
    add(np.array(r),np.vstack([p,inn]),np.vstack([u*0+.02,u*0+.02]),np.vstack([c,c*.4]),'vest',np.vstack([ww,ww]))
    # imbrago del trapezio
    if who['harness']:
        yc=seg['hips'][0][1]+.035; hb=smooth(P,((torso+leg)>.5)*1.,22,.5); hb=hb+normals(hb)*.0125; tz=(y-yc)/.078; fh_=1-np.abs(tz)-.25*ss(.0,.09,-(z-np.median(z[torso>.9])))*0; st=np.exp(-((np.abs(tz)-.62)/.16)**2); hc=np.array([.030,.032,.038])+st[:,None]*np.array([.075,.08,.09]); t,(p,inn,c,ww)=clip(tri[(arm[tri]<.05).all(1)],fh_,hb,P,hc,w); o_,t_o,u_,c_,w_=shell(t,p,inn+normals(P)[0]*0,np.zeros((len(p),2)),c,ww); add(t_o,o_,u_,c_,'boot',w_)
    # capelli e cappellino, tagliati lungo una linea pulita
    capL=eY+.043+(z-eZ)*.16; fcap=np.where(head>.5,y-capL,-.05); back=ss(eZ-.070,eZ-.115,z); hl_=eY+.046-.105*back; side_=np.where((np.abs(x)>.060)&(z>eZ-.118),y-(eY+.018),1); fhair=np.where(head+neck>.5,np.minimum(y-hl_,side_),-.05); HS=smooth(P,(head>.5)*1.,5); hp=HS+normals(HS)*(.0045+.006*back*who['hair']+.004*ss(eY+.03,top,y))[:,None]; hc=np.tile(np.array(hair),(NB,1))*(.65+.7*rng.random((NB,1))); t,(p,inn,c,ww)=clip(tri,np.minimum(fhair,.012-fcap),hp,P,hc,w); o_,t_o,u_,c_,w_=shell(t,p,inn,np.zeros((len(p),2)),c,ww); add(t_o,o_,u_,c_,'hair',w_)
    CB=smooth(P,(head>.5)*ss(eY-.01,eY+.03,y),14,.5); Nc=normals(CB); cp=CB+Nc*(.0125+.011*ss(0,.07,fcap))[:,None]; seam=np.abs(np.mod(np.arctan2(x,z-(eZ-.09))/(2*np.pi)*6,1)-.5); ccol=np.tile(np.array(who['cap']),(NB,1))*(1-.25*np.exp(-((seam-.5)/.03)**2)*ss(0,.01,fcap))[:,None]*(1-.18*ss(.012,.006,fcap))[:,None]; t,(p,inn,c,ww)=clip(tri,fcap,cp,P,ccol,w); o_,t_o,u_,c_,w_=shell(t,p,inn,np.zeros((len(p),2)),c,ww); add(t_o,o_,u_,c_,'cap',w_); cu=(fcap>-.004)*1.
    fz=cp[(cu>0)&(np.abs(x)<.012)&(y<capL+.02),2].max(); fyb=eY+.047; hwX=np.abs(cp[(cu>0)&(y<capL+.018)&(z>eZ-.05),0]).max()*.93
    nb_=18; mb=6; vb=[];cb_=[];tb=[]
    for lay in (0,1):
        for i in range(nb_+1):
            a=(i/nb_*2-1); th=a*1.18; ex=np.sin(th)/np.sin(1.18)*hwX; ez=fz-.004-(1-np.cos(th))*.092
            for j in range(mb+1):
                q=j/mb; ln=.066*(1-abs(a)**2.4)+.002; px=ex*(1+.02*q); pz=ez+ln*q; py=fyb+.004-.010*q-.020*(a**2)-.010*q*q-(.0035 if lay else 0); vb.append([px,py,pz]); cb_.append(np.array(who['cap'])*(1 if lay==0 else .45))
    o=(nb_+1)*(mb+1)
    for lay in (0,1):
        for i in range(nb_):
            for j in range(mb):
                a0=lay*o+i*(mb+1)+j; q=[a0,a0+mb+1,a0+mb+2,a0+1]; t=[[q[0],q[2],q[1]],[q[0],q[3],q[2]]]; tb+= t if lay==0 else [r[::-1] for r in t]
    for i in range(nb_): a0=i*(mb+1)+mb; b0=a0+mb+1; tb+=[[a0,a0+o,b0],[b0,a0+o,b0+o]]
    wh=np.zeros((len(vb),len(BN))); wh[:,ix['head']]=1; out.append((np.array(vb),np.array(tb),np.zeros((len(vb),2)),np.array(cb_),'cap',wh))
    # occhiali avvolgenti
    fr=P[(head>.9)&(np.abs(y-eY)<.012)&(z>eZ-.10)]; zf=fr[:,2].max(); hw=np.abs(fr[np.abs(fr[:,2]-(eZ-.05))<.02,0]).max(); vb=[];tb=[];cbb=[]; nx,ny=34,8; zg=max(P[(head>.9)&(np.abs(y-(eY+.012))<.014)&(np.abs(x)<.05),2].max()+.006,eZ+.030)
    for i in range(nx+1):
        a=i/nx*2-1; th=a*1.32; ex=np.sin(th)*(hw+.008)*1.02; ez=zg-(1-np.cos(th))*.092; nosez=np.exp(-(ex/.011)**2)
        for j in range(ny+1):
            q=j/ny*2-1; hgt=.0235*(1-.45*abs(a)**2.2); cy=eY+.004+.004*abs(a); py=cy+q*hgt+(nosez*.012*(q<0)*(-q)); vb.append([ex,py,ez-.007*q*q-.0]); edge=1 if (j in(0,ny)) else 0; cbb.append([.012,.012,.014] if not edge else who['frame'])
    for i in range(nx):
        for j in range(ny): a0=i*(ny+1)+j; tb+=[[a0,a0+ny+1,a0+ny+2],[a0,a0+ny+2,a0+1]]
    for sgn in (-1,1): # stanghette
        b=len(vb)
        for t_ in np.linspace(0,1,6):
            for dy in (-.004,.004): vb.append([sgn*(hw+.009+.002*t_),eY+.009+dy-.006*t_**3,eZ-.050-.075*t_]); cbb.append(who['frame'])
        for i in range(5): a0=b+i*2; tb+=[[a0,a0+1,a0+2],[a0+1,a0+3,a0+2]]
    wh=np.zeros((len(vb),len(BN))); wh[:,ix['head']]=1; out.append((np.array(vb),np.array(tb),np.zeros((len(vb),2)),np.array(cbb,float),'lens',wh))
    return out,seg,low
def pack(out,seg,low,name):
    order=['face','skin','suit','glove','boot','vest','hair','cap','lens']; vs=[];ns=[];cs=[];us=[];wi=[];ww=[];idx=[];groups=[];nv=0
    parts=[]
    for m in order:
        st=sum(len(i) for i in idx)*3
        for (p,t,u,c,mm,w) in out:
            if mm!=m: continue
            n=normals(p,t); used,inv=np.unique(t,return_inverse=True); t2=inv.reshape(t.shape)+nv; nv+=len(used); vs.append(p[used]);ns.append(n[used]);cs.append(c[used]);us.append(u[used]); q=w[used]; o=np.argsort(-q,1)[:,:4]; qq=np.take_along_axis(q,o,1); qq/=qq.sum(1,keepdims=True); wi.append(o);ww.append(qq);idx.append(t2)
        groups.append([m,st,sum(len(i) for i in idx)*3-st])
    P=np.vstack(vs);Nn=np.vstack(ns);C=np.vstack(cs);U=np.vstack(us);I=np.vstack(idx); mesh=trimesh.Trimesh(P,I,process=False); 
    # occlusione ambientale
    k=96; d=rng.normal(size=(k,3)); d/=np.linalg.norm(d,axis=1,keepdims=True); hit=np.zeros(len(P)); tot=np.zeros(len(P))
    for v in d:
        dd=Nn@v; s=dd>.05; o=P[s]+Nn[s]*.004; h=mesh.ray.intersects_any(o,np.tile(v,(len(o),1))); hit[s]+=h*dd[s]; tot[s]+=dd[s]
    ao=1-hit/np.maximum(tot,1e-6); ao=.28+.72*ao; C=C*1.0
    P=P-np.array([0,low,0]); lo=P.min(0); hi=P.max(0); q=np.round((P-lo)/(hi-lo)*65535).astype('<u2'); nq=np.clip(np.round(Nn*127),-127,127).astype(np.int8); srgb=np.where(C<=.0031308,C*12.92,1.055*np.clip(C,1e-9,1)**(1/2.4)-.055); cq=np.c_[np.clip(srgb*255,0,255),ao*255].astype(np.uint8); uq=np.clip(np.round((U%1.0001)*65535),0,65535).astype('<u2'); wq=np.round(np.vstack(ww)*255).astype(np.uint8); b=lambda a:base64.b64encode(a.tobytes()).decode()
    print(name,len(P),'vertici',len(I),'triangoli',groups,'altezza',hi[1]-lo[1])
    return {'n':len(P),'lo':lo.round(5).tolist(),'hi':hi.round(5).tolist(),'pos':b(q),'nor':b(nq),'col':b(cq),'uv':b(uq),'si':b(np.vstack(wi).astype(np.uint8)),'sw':b(wq),'idx':b(I.astype('<u4') if len(P)>65535 else I.astype('<u2')),'groups':groups,'bones':{k:[(a-[0,low,0]).round(5).tolist(),(b_-[0,low,0]).round(5).tolist()] for k,(a,b_) in seg.items()}}
SGN=1
if __name__=='__main__':
    h=build([('caucasian-male-young',.8),('african-male-young',.2),('universal-male-young-maxmuscle-averageweight',.55),('universal-male-young-averagemuscle-averageweight',.45),('male-young-averagemuscle-averageweight-idealproportions',.6),('male-young-averagemuscle-averageweight-maxheight',.10)],[.52,.300,.200],[.035,.020,.012],dict(beard=.9,glove=[.10,.105,.115],cap=[.80,.81,.82],frame=[.02,.02,.022],harness=False,sleeve=1,side=1,hair=.4))
    c=build([('caucasian-male-young',.65),('asian-male-young',.35),('universal-male-young-averagemuscle-minweight',.35),('universal-male-young-maxmuscle-averageweight',.35),('male-young-averagemuscle-averageweight-idealproportions',.8),('male-young-averagemuscle-averageweight-maxheight',.22)],[.60,.365,.255],[.14,.075,.032],dict(beard=.15,glove=[.45,.52,.06],cap=[.035,.045,.075],frame=[.62,.60,.05],harness=True,sleeve=.35,side=.4,hair=1))
    json.dump({'nota':'Corpi derivati da MakeHuman (makehumancommunity.org), risorse rilasciate CC0.','ossa':BN,'timoniere':pack(*h,'timoniere'),'prodiere':pack(*c,'prodiere')},open('data/crew.json','w'))
