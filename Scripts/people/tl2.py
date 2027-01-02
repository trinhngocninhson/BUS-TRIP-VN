# pattern-cut tops: torso rows rise to the neckline, then split into two sleeves (the trouser pattern upside down). Clean hems, clean texture grid.
VA0=V[:NB]+[0,0,LIFT]; VA=VA0.copy(); JA=lambda n:J(n+'____head')+[0,0,LIFT]
WL=R3['hips'][2]+(.115 if NU else .075); nk=JA('neck01'); sh=JA('upperarm01.L'); el=JA('lowerarm01.L'); wr=JA('wrist.L'); ZC=sh[2]-.075; YC=.02 if not NU else .0
ZT_=np.arange(CR+.0,ZC+.001,.01); RT0=np.array([torso_ring(z,72,0,YC)[0] for z in ZT_])
hipx=lambda z:.036*float(np.clip((WL-z)/.13,0,1)) # room for the trousers underneath
def outline(loose): # loose = how strictly the cloth hangs straight down from the widest point above
    RT=RT0+(np.array([hipx(z) for z in ZT_])[:,None] if loose>.5 else 0)
    for i in range(len(ZT_)-2,-1,-1): RT[i]=np.maximum(RT[i],RT[i+1]*loose)
    for _ in range(2): RT=(np.roll(RT,1,1)+2*RT+np.roll(RT,-1,1))/4
    def f(z,a):
        i=np.clip((z-ZT_[0])/.01,0,len(ZT_)-1.001); k=(a%(2*math.pi))/(2*math.pi)*72; i0=int(i); k0=int(k)%72; u,w=i-i0,k-int(k); k1=(k0+1)%72; return (RT[i0,k0]*(1-w)+RT[i0,k1]*w)*(1-u)+(RT[i0+1,k0]*(1-w)+RT[i0+1,k1]*w)*u
    return f
o_=outline(0.); 
for i in np.nonzero((ARM<.3)&(VA0[:,2]<ZC)&(VA0[:,2]>CR+.02))[0]: # collider: bridge the hollows of the chest
    x,y,z=VA0[i]; d=math.hypot(x,y-YC); R=o_(z,math.atan2(x,-(y-YC)))+hipx(z)*.9; k=max(d,(R-.003)*min(1,(ZC-z)/.03)+d*(1-min(1,(ZC-z)/.03)))/max(d,1e-5); VA[i]=[x*k,YC+(y-YC)*k,z]
CB=BVHTree.FromPolygons(VA.tolist(),bfv.tolist()); ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1)); AR=(lambda t:np.interp(t,[-.3,0,.5,1,1.3,1.8,2],[.075,.066,.056,.048,.049,.036,.031])) if not NU else (lambda t:np.interp(t,[-.3,0,.5,1,1.3,1.8,2],[.058,.050,.043,.037,.038,.028,.025]))
def armc(t):
    if t<0: return sh+np.array([t*.27,0,t*.02]),(el-sh)/np.linalg.norm(el-sh)*(1-min(1,-t*4))+np.array([1,0,-.12])*min(1,-t*4)
    if t<1: return sh+(el-sh)*t,el-sh
    return el+(wr-el)*(t-1),wr-el
class Top:
    def __init__(s,hem,tend,ease,rs,zf=-.015,zb=.012,zs=.022,nr=.078,nd=1.05,loose=.99,open_=None,arm=-.125,M=34,NI_=22,vpow=1.15,dz=.017,sq=1.):
        s.M,s.N=M,M+NI_; N=s.N; f=outline(loose); zf,zb,zs=nk[2]+zf,nk[2]+zb,nk[2]+zs; za=sh[2]+arm; RB=s.RB=int((zb-hem)/dz); L=max(2,int((max(.05,(tend+.25))*.27)/(dz*.95))); s.RS=L; s.rows=RB+1+L; s.hem=hem; s.tend=tend; s.t=np.zeros(s.rows)-1
        G_=np.zeros((s.rows,N,3))
        for i in range(RB+1):
            q=i/RB
            for j in range(M+1):
                b=math.pi*j/M; c=math.cos(b); zt=za+((zf if c>0 else zb)-za)*abs(c)**vpow; z=hem+(zt-hem)*q; a0=0.
                if open_ is not None: e=open_(z); a0=math.asin(min(.9,e/max(.08,f(min(z,ZC),0)+ease(z)))); 
                a=a0+(math.pi-a0)*j/M; R=f(min(z,ZC),a)+ease(z)
                if z>ZC: k=((z-ZC)/(max(zf,zb)-ZC+.001))**1.3; R=R*(1-k)+(nr*nd)*k; yo=YC+(nk[1]-YC)*k
                else: yo=YC
                x=math.sin(a)*R; y=yo-math.cos(a)*R
                if open_ is not None and j==0: x=open_(z)
                if j in(0,M) and (open_ is None or j==M): x=0
                G_[i,j%N]=(x,y,z)
            if i==RB:
                pf,pb=G_[i,0].copy(),G_[i,M].copy()
                for j in range(M+1,N):
                    u=(j-M)/(N-M); psi=math.pi*(1-u); ca=math.cos(psi); x=abs(math.sin(psi))**sq*nr; y=nk[1]+.004-ca*nr*nd; z=zs+((pf[2] if ca>0 else pb[2])-zs)*abs(ca)**1.5; k=abs(ca)**4; p=np.array([x+(pf[0]*(1-u)*0 if open_ is None else pf[0]*max(0,ca)**3),y,z]); e_=pf if ca>0 else pb; p[1]=p[1]*(1-k)+e_[1]*k; G_[i,j]=p
        P0=G_[RB]
        for n in range(1,L+1):
            q=n/L; t=-.25+(tend+.25)*q; c,d=armc(max(t,-.25)); d=d/np.linalg.norm(d); uu=np.array([-d[2],0,d[0]]); uu/=np.linalg.norm(uu); uu=uu if uu[2]>0 else -uu; r=rs(t); w=ss((t+.25)/(.42 if tend>.3 else tend+.25)); s.t[RB+n]=t
            for j in range(N):
                al=math.radians(112-224*j/M) if j<=M else math.radians(-112-136*(j-M)/(N-M)); p=c-uu*math.cos(al)*r-np.array([0,1,0])*math.sin(al)*r; G_[RB+n,j]=P0[j]*(1-w)+p*w
        s.G=G_; s.weld=open_ is None; v=[];A=[];I={}
        def vid(i,j,sg):
            p=G_[i,j%N]; one=i<=RB and (j%N==M or (j%N==0 and s.weld)); key=(i,j%N,0 if one else sg)
            if key not in I: I[key]=len(v); v.append((p[0]*sg,p[1],p[2]))
            return I[key]
        s.fi=[]
        for sg in(1,-1):
            for i in range(s.rows-1):
                for j in range(M if i<RB else N):
                    q=[vid(i,j,sg),vid(i,j+1,sg),vid(i+1,j+1,sg),vid(i+1,j,sg)]; h=[(i,j),(i,j+1),(i+1,j+1),(i+1,j)]
                    if sg<0: q=q[::-1]; h=h[::-1]
                    A.append(q); s.fi.append((sg,h))
        s.v=np.array(v,float); s.A=A; s.I=I; s.ri=np.array([k[0] for k in I]); s.ci=np.array([k[1] for k in I]); s.sd=np.array([k[2] for k in I])
        n=normals(s.v,A); 
        if (n*(s.v-[0,YC,0])*[1,1,0])[s.ri<RB//2].sum()<0: s.A=[q[::-1] for q in A]; s.fi=[(a,h[::-1]) for a,h in s.fi]
    def wrap(s,off,it=10,f=.5,keep=None):
        """relax while staying outside the body by off(point, arm position)"""
        v=s.v; T=tris_(s.A); from collections import Counter
        ed=Counter(tuple(sorted(e)) for q in s.A for e in zip(q,q[1:]+q[:1])); bd=np.zeros(len(v),bool); [bd.__setitem__(list(e),True) for e,c in ed.items() if c==1]; s.bd=bd
        for _ in range(it):
            v=smooth(v,s.A,1,f,keep=bd if keep is None else bd|keep)
            for i in range(len(v)):
                h=CB.find_nearest(Vector(v[i])); n=np.array(h[1]); d=(v[i]-np.array(h[0]))@n; o=off(v[i],s.t[s.ri[i]])
                if d<o: v[i]=np.array(h[0])+n*o
            v[(s.sd==0),0]=0
        s.v=v; return s
    def drape(s,F=36,**k):
        s.a=s.v.copy(); k.setdefault('col','AA'); n=normals(s.v,s.A); t=s.t[s.ri]
        pn=np.where(s.ri>=s.RB-1,np.where(s.ri<=s.RB,1.,0),0)*(s.ri>=s.RB-1); pn=np.maximum(pn,(s.ri>s.RB)*(np.clip(n[:,2]*1.6-.2,0,1))*np.clip((.35-t)/.3,0,1)); pn[(s.ri<=s.RB)&(s.ri>=s.RB-1)&(np.abs(s.v[:,2]-(sh[2]-.125))<.05)]*=0; pn[(s.ri<s.RB)]*=.0; k['pin']=np.maximum(pn,k.get('pin',0)); s.v=cloth(s.v,s.A,k.pop('pin'),F=F,**k); s.v[(s.sd==0),0]*=.3; return s
    def finish(s,name,paint,tris,rect=(0,0,PX,PX),at=None,sh0=.28,gam=1.3,cav=10,lay=.5,hide=None,slot='top',layer=None,norm=78,**kw):
        """paint(Z, X, T, S, side) gets maps in pixels: height, across, arm position (−1 torso), column 0..1"""
        r=s.v; f=shade(r,s.A,cav=cav,body=False); f=np.where(np.isfinite(f),f,1); f=np.clip(f/np.percentile(f,norm),0,1.12); x0,y0,x1,y1=rect; W2=(x1-x0)//2; H=y1-y0; at_=at or Atlas(); N=s.N; ref=getattr(s,'a',r)
        def gm(val,h): g_=np.full((s.rows,N+1),np.nan); m=(s.sd==(1 if h==0 else -1))|(s.sd==0); g_[s.ri[m],s.ci[m]]=val[m]; g_[:,N]=g_[:,0]; g_[:s.RB,s.M+1:]=g_[s.RB,s.M+1:]; return g_
        jj=np.arange(W2)/(W2-1)*N; ii=np.arange(H)/(H-1)*(s.rows-1)
        def samp(g_): j0=np.minimum(jj.astype(int),N-1); i0=np.minimum(ii.astype(int),s.rows-2); a=jj-j0; b=(ii-i0)[:,None]; t=g_[i0][:,j0]*(1-a)+g_[i0][:,j0+1]*a; q=g_[i0+1][:,j0]*(1-a)+g_[i0+1][:,j0+1]*a; return t*(1-b)+q*b
        for h in(0,1):
            sh_=np.asarray(Image.fromarray(gm(f,h).astype(np.float32)).resize((W2,H),Image.BICUBIC),float); Z,X,Y=samp(gm(ref[:,2],h)),samp(gm(ref[:,0],h)),samp(gm(ref[:,1],h)); T=np.interp(ii,np.arange(s.rows),s.t)[:,None]*np.ones(W2); T[ii<=s.RB]=-1; S_=np.ones(H)[:,None]*(jj/N); s.Y=Y; s.side=h; s.row=ii[:,None]*np.ones(W2)
            I=paint(Z,X,T,S_,h); al=None
            if isinstance(I,tuple): I,al=I
            at_.put((x0+h*W2,y0,x0+(h+1)*W2,y1),np.clip(I*np.clip(sh0+(1-sh0)*sh_**gam,0,1.08)[...,None],0,1),al)
        U=[[((x0+(0 if sg>0 else W2)+.8+(W2-1.6)*j/N)/PX,(y0+.8+(H-1.6)*i/(s.rows-1))/PX) for i,j in h] for sg,h in s.fi]
        d,k_=cKDTree(VA0).query(s.v,k=4); wf=WF[k_].mean(1); t=s.t[s.ri]; tm=(t<-.9); armi=[i for i,n in enumerate(names) if n.startswith(('upperarm','lowerarm','wrist','finger'))]; lw=tm&(r[:,2]<ZC-.05); q_=wf[np.ix_(lw,armi)].sum(1); wf[np.ix_(lw,armi)]=0; wf[np.nonzero(lw)[0],NI['spine03']]+=q_
        li=[i for i,n in enumerate(names) if n.startswith(('upperleg','lowerleg','foot','toe','pelvis'))]; wf[:,NI['root']]+=wf[:,li].sum(1); wf[:,li]=0; hi_=[i for i,n in enumerate(names) if n.startswith(('head','jaw'))]; wf[:,NI['neck01']]+=wf[:,hi_].sum(1); wf[:,hi_]=0; wf=smoothw(wf,s.A,2)
        p=pose(r-[0,0,LIFT],wf)+[0,0,LIFT]; w=F15(wf); w[:,bx['chest']]+=w[:,bx['neck']]*.7; w[:,bx['neck']]*=.3; tl=np.clip((R3['legL'][2]+.03-p[:,2])/.10,0,1)*lay*tm; q=np.clip(p[:,0]/.12+.5,0,1); w*=(1-tl)[:,None]; w[:,bx['legL']]+=tl*q; w[:,bx['legR']]+=tl*(1-q); w/=w.sum(1,keepdims=True); s.p=p; s.w=w
        if s.t.max()<.3 and name!='halter': sx=R3['armL'][0]-.012; ov=np.maximum(0,np.abs(p[:,0])-sx)*(p[:,2]>R3['armL'][2]-.09); p=p.copy(); p[:,0]-=np.sign(p[:,0])*ov*.25; p[:,2]-=ov*.50 # shoulder edge follows the arm instead of standing out
        s.p=p; piece(name,p,w,s.A,U,tris,layer=layer,slot=slot,img=None if at else at_.image(),hide=hide,**kw); return s
def smoothw(w,A,it): return smooth(w,A,it,.5)
ARMP=np.array([(lambda a:( (a-sh)@(el-sh)/((el-sh)@(el-sh)) if (a-sh)@(el-sh)/((el-sh)@(el-sh))<1 else 1+max(0,(a-el)@(wr-el)/((wr-el)@(wr-el)))))(np.array([abs(c[0]),c[1],c[2]])) for c in VA0])
def cover(sl,zlo,ztop=None,xmin=0): # skin fully under the garment
    zt=nk[2]-.045 if ztop is None else ztop; tor=(ARMP<.0)|(ARM<.5); return (HEADW<.2)&(VP[:NB,2]>zlo)&np.where(tor,(VA0[:,2]<zt)&(np.abs(VA0[:,0])>=xmin)&((VA0[:,2]<ZC+.02)|(sl>.3)|(np.abs(VA0[:,0])<sh[0]*.62)),ARMP<sl-.13)

# ---- colours for small parts: 16×2 swatches, bright at the top and dark at the bottom, so v carries the shading
SWN=['white','cream','black','gold','silver','pearl','red','green','pink','grey','brown','tan','petal','leaf','rose','ink', 'solew','soleb','chrome','navy','denim','lilac','ice','fur','furhi','skin','blue','mint','wine','sand','steel','yellow']
SWC=['#f6f5f2','#e9e0cf','#232326','#d9b45c','#c9ccd2','#f3ece2','#a8121d','#a9cf7c','#f1b9c3','#8d9097','#5a3a2c','#b98d62','#fbfaf4','#7fa65a','#c02638','#111113','#e4e1d9','#19191b','#b4b8bf','#22304f','#5b7da8','#b9a5d8','#dfe8ef','#1d1b1c','#3a3638','#e2b492','#3a78b8','#a9dcc9','#6b1f2b','#cdbb9b','#6d7178','#ffd21c']
def swuv(name,s): i=SWN.index(name); return ((i%16+.5)/16,((i//16)+.06+.88*float(np.clip(s,0,1)))/2)
def swatch():
    y,x=np.mgrid[0:PX,0:PX]; c=np.array([rgb(q) for q in SWC]); k=(x//32)+16*(y//256); f=((y%256)/255-.06)/.88; I=c[k]*(.32+.74*np.clip(f,0,1))[...,None]; return Image.fromarray((np.clip(I,0,1)[::-1]*255).astype(np.uint8)).convert('RGBA')
class Bits: # collects little solid pieces in swatch colours
    def __init__(s): s.v=[];s.A=[];s.U=[];s.w=[]
    def add(s,v,A,col,w=None,ao=None):
        v=np.asarray(v,float); n=normals(v,A) if len(A) else v; o=len(s.v); a=(.72+.22*n[:,2]) if ao is None else np.broadcast_to(ao,len(v)); s.v+=v.tolist(); s.A+=[[o+k for k in q] for q in A]; col=[col]*len(A) if isinstance(col,str) else col; s.U+=[[swuv(c,a[k]) for k in q] for q,c in zip(A,col)]; w=nearw(v) if w is None else (np.broadcast_to(w,(len(v),15))); s.w+=np.asarray(w).tolist(); return s
    def out(s,name,slot='deco',tris=None,**k): piece(name,np.array(s.v),np.array(s.w),s.A,s.U,tris,layer='SW',slot=slot,**k)
def bone(**k): w=np.zeros(15); [w.__setitem__(bx[b],x) for b,x in k.items()]; return w
def ball(c,r,n=8,m=5,sq=(1,1,1)): 
    P=np.array([[np.asarray(c)+np.array([math.cos(e)*math.sin(a)*sq[0],-math.cos(e)*math.cos(a)*sq[1],math.sin(e)*sq[2]])*r for a in np.linspace(0,2*math.pi,n,endpoint=False)] for e in np.linspace(-1.5,1.5,m)]); v,A,_=gridp(P); return v,A
def flower(c,n,r,k=5,cup=.35): # petals facing direction n
    n=np.asarray(n,float)/np.linalg.norm(n); u=np.cross(n,[0,0,1.]); u/=np.linalg.norm(u)+1e-9; w=np.cross(n,u); v=[];A=[]
    for i in range(k):
        a=2*math.pi*i/k; d=u*math.cos(a)+w*math.sin(a); t=np.cross(n,d); o=len(v); v+=[c,c+d*r*.55+t*r*.42+n*r*cup*.5,c+d*r+t*r*.18+n*r*cup,c+d*r-t*r*.18+n*r*cup,c+d*r*.55-t*r*.42+n*r*cup*.5]; A.append([o,o+1,o+2,o+3,o+4])
    return np.array(v),A
def tube(P,rect,paint,at,cl=True): # P rows×cols closed ring grid → posed-space verts with painted, shaded texture
    v,A,U=gridp(P,cl); n=normals(v,A); c=v.mean(0)
    if ((v-c)*n*[1,1,0]).sum()<0: A=[q[::-1] for q in A]; U=[q[::-1] for q in U]
    return v,A,uvr(U,rect)
def shadeput(at,rect,f,shape,paint,P,cl=True,sh0=.30,gam=1.2,norm=75):
    R,C=shape; f=np.clip(f/np.percentile(f,norm),0,1.1).reshape(R,C); f=np.concatenate([f,f[:,:1]],1) if cl else f; x0,y0,x1,y1=rect; W,H=x1-x0,y1-y0; s=up(f,W,H); P=np.concatenate([P,P[:,:1]],1) if cl else P; Z=up(P[...,2],W,H); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P.mean(0),axis=0),axis=1))]; Um=np.interp(np.arange(W)/(W-1)*(P.shape[1]-1),np.arange(P.shape[1]),L)[None]*np.ones((H,1)); T=(np.arange(H)/(H-1))[:,None]*np.ones(W); S=np.ones((H,1))*(np.arange(W)/(W-1)); I=paint(Z,Um,T,S); al=None
    if isinstance(I,tuple): I,al=I
    at.put(rect,np.clip(I*np.clip(sh0+(1-sh0)*s**gam,0,1.08)[...,None],0,1),al)
