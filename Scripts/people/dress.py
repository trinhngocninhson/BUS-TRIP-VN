exec(open('tl.py').read()); exec(open('tl2.py').read()); K_=sys.argv[2]; WD=WL+.045; F0=outline(0.); COLS=108
def ringR(z,n=COLS): return np.array([F0(z,2*math.pi*j/n) for j in range(n)])
def pts(R,z,yc=YC): a=np.arange(len(R))*2*math.pi/len(R); return np.stack([np.sin(a)*R,yc-np.cos(a)*R,np.broadcast_to(z,len(R))],1)
def bodice(zlo,top,ease=.012,rows=26): # top(angle) → height
    a=np.arange(COLS)*2*math.pi/COLS; P=np.zeros((rows,COLS,3))
    for i in range(rows):
        for j in range(COLS):
            z=zlo+(top(a[j])-zlo)*i/(rows-1); R=F0(min(z,ZC),a[j])+ease
            if z>ZC: R*=1-.9*(z-ZC)
            P[i,j]=(math.sin(a[j])*R,YC-math.cos(a[j])*R,z)
    return P
def skirt(z0,z1,flare,waves,amp,prof=lambda t:t**.75,rows=22,seed=1,ease=.008,ph=0.,wprof=lambda t:t**1.3,zw=.0):
    r=np.random.default_rng(seed); a=np.arange(COLS)*2*math.pi/COLS; P=np.zeros((rows,COLS,3)); base=ringR(z0)+ease; mean=base.mean(); w=np.cos(waves*a+ph+.5*np.sin(2*a+seed)+.35*np.sin(3*a+seed*2)); w=np.sign(w)*np.abs(w)**.8*(1+.25*np.sin(a*2+seed))
    for i in range(rows):
        t=i/(rows-1); z=z0+(z1-z0)*t; R=np.maximum(base*(1-t*.6)+mean*t*.6+flare*prof(t),ringR(max(z,CR+.02))+ease if z>CR else 0)+amp*wprof(t)*w; P[i]=pts(R,z+zw*wprof(t)*w)
    return P[::-1] # hem first, so v runs upwards
SHD=[]
def build(name,parts,at,hidez,tris,slot='full',bits=None,cov=None,layer=None):
    """parts: (P or Top, rect, paint). Everything is shaded together so tiers darken each other."""
    M_=[];o=0
    for P,rect,paint in parts: v,A,U=tube(P,rect,paint,at); M_.append((v,A,U))
    for k,((P,rect,paint),(v,A,U)) in enumerate(zip(parts,M_)):
        oth=[(m[0],m[1]) for i,m in enumerate(M_) if i!=k]; shadeput(at,rect,shade(v,A,others=oth,cav=8,dist=.12),P.shape[:2],paint,P)
    vs=np.concatenate([m[0] for m in M_]); A=[];U=[];o=0
    for v,a,u in M_: A+=[[k+o for k in q] for q in a]; U+=u; o+=len(v)
    up_=vs[:,2]>R3['hips'][2]+.04; w=np.where(up_[:,None],nearw(vs),panelw(vs,.10)); w=smooth(w,A,4,.5); w/=w.sum(1,keepdims=True)
    lo,hi=hidez; h=(VP[:NB,2]>lo)&(VP[:NB,2]<hi)&(ARM<.45); piece(name,vs,w,A,U,tris,layer=layer,slot=slot,img=at.image(),hide=h if cov is None else h|cov); return vs
def sheen(h,w,c,n=.012,seed=1): return flat(h,w,c,n,seed)*(1+.06*(noise(h,w,60,seed,2)-.5))[...,None]
def lace_edge(I,T,U,h=.10,per=.022): # scalloped hem with holes (alpha)
    x=(U%per)/per-.5; al=np.ones(T.shape); e=.035+.03*np.abs(np.sin(U/per*math.pi)); al[T<.055*(1-np.abs(np.sin(U/per*math.pi)))]=0
    r=np.hypot(x*per/.0042,(T-h*.55)/.018); al[(r<1)&(r>.45)]=0; r=np.hypot((np.abs(x)-.5)*per/.003,(T-h*.95)/.012); al[r<1]=0; return I,al
dots=lambda U,Z,p,r:(np.hypot((U%p)-p/2,(Z%p)-p/2)<r)|(np.hypot(((U+p/2)%p)-p/2,((Z+p/2)%p)-p/2)<r)
swh=lambda b,t:float(np.interp(b,t[0],t[1]))
def ztop(front,side,back,dip=0.,w=.32): # neckline height by angle with a sweetheart dip
    def f(a): c=math.cos(a); d=min(a,2*math.pi-a); z=side+((front if c>0 else back)-side)*abs(c)**1.3; return z-dip*math.exp(-(d/w)**2)
    return f
def puff(t0,t1,r,gath=.03,rows=16,C=30,pinch=.009,wv=0): # sleeve band on the (lowered) arm, both sides
    out=[]
    for s in(1,-1):
        P=np.zeros((rows,C,3)); k=lambda n:HP[n+('.L' if s>0 else '.R')]; a,b=k('upperarm01'),k('lowerarm01'); d=(b-a)/np.linalg.norm(b-a); L=np.linalg.norm(b-a); u=np.array([s*1.,0,0]); u-=d*(u@d); u/=np.linalg.norm(u); w=np.cross(d,u)
        for i in range(rows):
            q=i/(rows-1); t=t0+(t1-t0)*q; R=AR(t)+pinch+gath*math.sin(math.pi*min(1,q*1.02))**.7
            for j in range(C): an=2*math.pi*j/C; rr=R*(1+.05*math.sin(an*9+wv)*math.sin(math.pi*q)); P[i,j]=a+d*L*t+(u*math.cos(an)+w*math.sin(an))*rr
        out.append(P[::-1])
    return out
def armw(P,s): v=P.reshape(-1,3); w=nearw(v,src=np.nonzero((ARM>.3)&(VP[:NB,0]*s>0))[0],W=W15[:NB]); return w
def addsleeves(name,Ps,rect,paint,at,tris,layer,only,neckmix=0):
    vs=[];A=[];U=[];W=[];o=0
    for P,s in zip(Ps,(1,-1)):
        v,a,u=tube(P,rect,paint,at)
        if s>0: shadeput(at,rect,shade(v,a,body=False,cav=9),P.shape[:2],paint,P)
        vs.append(v);W.append(armw(P,s));A+=[[k+o for k in q] for q in a];U+=u;o+=len(v)
    piece(name,np.concatenate(vs),np.concatenate(W),A,U,tris,layer=layer,slot='deco',only=only,img=at.image())
at=Atlas()
if K_=='d_pink':
    c='#f3bcc6'; sat=lambda Z,U,T,S:sheen(*Z.shape,c)
    B=bodice(WD-.004,ztop(sh[2]-.045,sh[2]-.075,sh[2]-.10,.022)); S1=skirt(WD,.735,.178,9,.026,lambda t:t**.62,seed=2)
    tul=lambda Z,U,T,S:(lace_edge(flat(*Z.shape,'#fdf6f4',.03)*(1-.07*(np.sin(U*900)*np.sin(Z*900)>.3))[...,None],T,U))
    T1=skirt(WD-.03,.675,.150,17,.014,lambda t:t**.6,seed=4); T2=skirt(WD-.05,.632,.142,19,.013,lambda t:t**.6,seed=6); T3=skirt(WD-.06,.592,.128,21,.013,lambda t:t**.6,seed=8)
    build('d_pink',[(B,(0,330,352,512),sat),(S1,(0,170,512,328),sat),(T1,(0,114,512,168),tul),(T2,(0,58,512,112),tul),(T3,(0,2,512,56),tul)],at,(.64,sh[2]-.092),5600)
    addsleeves('s_pink',puff(.06,.52,0,.030,pinch=.012),(354,330,512,512),sat,at,900,'d_pink','d_pink')
if K_=='d_milk':
    c='#fbfaf7'; cl=lambda Z,U,T,S:sheen(*Z.shape,c,.02)
    def bod(Z,U,T,S):
        I=cl(Z,U,T,S); L=U.max(); x=np.minimum(U,L-U)
        for sg in range(7): z0=WD+.02+sg*.022; I[(np.abs(np.abs(Z-z0)-x*.55)<.0016)&(x<.020)]*=.62
        I[np.abs(x-.021)<.0012]*=.7; I[np.abs(x-.075-.02*np.sin((Z-WD)*9))<.0012]*=.8; I[np.abs(T-.60-.02*np.cos(S*4*math.pi))<.006]*=.72; I[T>.95]*=.93; return I
    B=bodice(WD-.004,ztop(sh[2]-.050,sh[2]-.060,sh[2]-.085,.010)); S1=skirt(WD,.625,.155,10,.026,lambda t:t**.66,seed=3); S2=skirt(WD-.02,.588,.128,14,.010,lambda t:t**.66,seed=5)
    fr=lambda Z,U,T,S:lace_edge(cl(Z,U,T,S),T,U,.6)
    F=bodice(sh[2]-.115,ztop(sh[2]-.045,sh[2]-.055,sh[2]-.080,.010),.010,6); a=np.arange(COLS)*2*math.pi/COLS; F[0,:,:2]*=1+.045*(1+np.cos(a*16))[:,None]*.6+.03; 
    build('d_milk',[(B,(0,330,352,512),bod),(S1,(0,170,512,328),cl),(S2,(0,90,512,168),lambda Z,U,T,S:lace_edge(cl(Z,U,T,S),T,U,.16)),(F,(0,40,512,88),fr)],at,(.66,sh[2]-.092),5200)
    addsleeves('s_milk',puff(-.02,.46,0,.034,pinch=.007),(354,330,512,512),cl,at,900,'d_milk','d_milk')
if K_=='d_green':
    c='#bfe08d'
    def bod(Z,U,T,S): I=sheen(*Z.shape,c,.02); k=np.sin((Z*1.0+np.where(S<.5,S,1-S)*.55)*420); I*=(.93+.07*k)[...,None]; return I
    def tu(Z,U,T,S): I=flat(*Z.shape,'#cdeaa0',.025); return I*(1+.05*np.sin(U*260+np.sin(Z*20)))[...,None]
    B=bodice(WD-.004,ztop(sh[2]-.050,sh[2]-.075,sh[2]-.095,.026)); bl=lambda t:1.18*math.sin(min(1,t*1.02)*math.pi*.80)**.75
    S1=skirt(WD,.640,.180,15,.013,bl,seed=2,wprof=lambda t:math.sin(math.pi*min(1,t*1.0))*.8+.25); S2=skirt(WD-.02,.655,.120,19,.012,lambda t:t**.6,seed=7)
    vs=build('d_green',[(B,(0,330,352,512),bod),(S1,(0,130,512,328),tu),(S2,(0,60,512,128),tu)],at,(.69,sh[2]-.092),4600)
    b=Bits(); r=np.random.default_rng(4); BV_=BVHTree.FromPolygons(S1.reshape(-1,3).tolist(),gridp(S1)[1]); BB=BVHTree.FromPolygons(B.reshape(-1,3).tolist(),gridp(B)[1])
    def fl(an,z,R,T_=BV_):
        d=Vector((math.sin(an),-math.cos(an),0)); h=T_.ray_cast(Vector((0,YC,z))+d*.6,-d)
        if h[0]: 
            for q,(k,rr) in enumerate(((6,R),(5,R*.62))): v,A=flower(np.array(h[0])+np.array(d)*(.004+.006*q),np.array(d)+[0,0,.25],rr,k,.38); b.add(v,A,'petal',ao=np.tile([.55]+[.95]*4,k))
            v,A=ball(np.array(h[0])+np.array(d)*.013,.0055,6,4); b.add(v,A,'yellow')
    for an in np.linspace(-1.15,1.15,8): fl(an,WD-.004+r.normal(0,.007),.030+.007*r.random())
    for an,z in((-.42,WD-.085),(-.60,WD-.15),(-.30,WD-.21)): fl(an,z,.036)
    fl(-.62,sh[2]-.10,.036,BB); b.w=nearw(np.array(b.v)).tolist(); q=np.array(b.v)[:,2]<WD-.05; W_=np.array(b.w); W_[q]=panelw(np.array(b.v)[q],.10); b.w=W_.tolist(); b.out('f_green',only='d_green')
if K_=='d_tier':
    c='#f8f7f5'; cl=lambda Z,U,T,S:sheen(*Z.shape,c,.012); f=lambda t:t**.8; pr=[]; z=[WD,.905,.79,.675,.560]; ze=[.885,.765,.645,.525,.415]; fa=[.035,.060,.080,.098,.112]
    y=[(0,232,512,328),(0,176,512,230),(0,120,512,174),(0,64,512,118),(0,4,512,62)]
    def tir(Z,U,T,S): I=cl(Z,U,T,S); I[(T>.04)&(T<.065)]*=.75; return I
    for k in range(5): 
        a=np.arange(COLS)*2*math.pi/COLS; zt=min(WD,z[k]+.012); n_=14 if k==0 else 10; P=np.zeros((n_,COLS,3)); b0=ringR(WD)+.010
        for i in range(n_):
            t=i/(n_-1); zz=zt+(ze[k]-zt)*t; g=max(0,(WD-zz)/(WD-ze[4])); R=np.maximum(b0+.105*g**.62,np.maximum(ringR(max(zz,CR+.02))+.012,0))+(4-k)*.0045*min(1,g*9)+.011*t*t+(.004+.007*g)*np.cos(9*a+.5*np.sin(2*a))*min(1,g*3); P[i]=pts(R,zz)
        pr.append((P[::-1],y[k],tir))
    s=Top(WD-.006,.78,lambda z:.006,lambda t:AR(t)+.012+.007*math.sin(math.pi*min(1,max(0,(t+.15)/.93))),zf=-.024,nr=.076,loose=0.).wrap(lambda c,t:.0045,6)
    def tp(Z,X,T,S,h): I=flat(*Z.shape,c,.012,h); I[(T>-.05)]*=.955; ax=np.abs(X); I[(ax<.0016)&(T<0)&(Z>nk[2]-.11)&(S<.3)]*=.55; I[np.abs(s.row-s.rows+2.6)<.12]*=.75; d=(np.abs(ax-.035-(nk[2]-.06-Z)*.42)<.0016)&(T<0)&(S<.5)&(Z<nk[2]-.05); I[d]*=.72; return I
    s.finish('b_tier',tp,2000,rect=(0,330,512,512),at=at,hide=cover(.6,WD),slot='deco',layer='d_tier',only='d_tier')
    build('d_tier',pr,at,(.50,WD+.03),4200)
    b=Bits(); B_=BVHTree.FromPolygons(s.p.tolist(),s.A); c0=np.array([0,0,nk[2]-.062])
    for (dx,dz),R,cc in(((.036,.016),.040,'silver'),((-.036,.016),.040,'silver'),((.026,-.024),.034,'ice'),((-.026,-.024),.034,'chrome')):
        P_=[];
        for k in range(10): a=2*math.pi*k/10; e=np.array([math.cos(a)*.62*R,math.sin(a)*.40*R]); an=math.atan2(dz,dx); x=dx+e[0]*math.cos(an)-e[1]*math.sin(an); zz=dz+e[0]*math.sin(an)+e[1]*math.cos(an); h=B_.ray_cast(Vector((x,-1,c0[2]+zz)),Vector((0,1,0))); P_.append((x,(h[0].y if h[0] else -.08)-.007,c0[2]+zz))
        b.add(P_,[list(range(10))],cc,ao=[.95 if k%2 else .6 for k in range(10)])
    h=B_.ray_cast(Vector((0,-1,c0[2])),Vector((0,1,0))); v,A=ball([0,h[0].y-.010,c0[2]],.009); b.add(v,A,'pearl'); b.out('brooch',only='d_tier')
if K_=='d_bow':
    c='#fbfaf8'
    def pat(U,Z,H,W):
        I=flat(H,W,c,.012); I*=(1-.09*(np.abs(((U/.0075)%1)-.5)<.12))[...,None]; p=.036
        for ox,oz in((0,0),(p/2,p/2)): x=((U+ox)%p)-p/2; z=((Z+oz)%p)-p/2; ang=.5*np.sign(ox-.001); x,z=x*math.cos(ang)-z*math.sin(ang),x*math.sin(ang)+z*math.cos(ang); m=(np.abs(z)<np.abs(x)*.75+.0006)&(np.abs(x)<.0055); I[m]=rgb('#1a1a1f')
        return I
    B=bodice(WD-.004,ztop(sh[2]-.045,sh[2]-.045,sh[2]-.055,.024,.30)); S1=skirt(WD,.560,.135,7,.034,lambda t:t**.85,seed=5,rows=26)
    def bod(Z,U,T,S): I=pat(U,Z,*Z.shape); I[T>.965]*=.85; I[T<.02]*=.8; return I
    sk=lambda Z,U,T,S:pat(U,Z,*Z.shape)*np.where(T<.03,.85,1.)[...,None]
    build('d_bow',[(B,(0,330,352,512),bod),(S1,(0,40,512,328),sk)],at,(.62,sh[2]-.092),4400)
    addsleeves('s_bow',puff(-.04,.46,0,.026,pinch=.007),(354,330,512,512),sk,at,900,'d_bow','d_bow')
    b=Bits(); BB=BVHTree.FromPolygons(B.reshape(-1,3).tolist(),gridp(B)[1]); 
    for z in(WD+.02,WD+.085,WD+.15): h=BB.ray_cast(Vector((0,-1,z)),Vector((0,1,0))); v,A=ball([0,h[0].y-.004,z],.0085); b.add(v,A,'pearl')
    b.out('btn_bow',only='d_bow')
if K_=='d_dot':
    pt=lambda U,Z,s_=1: np.where(dots(U,Z,.019,.0028)[...,None],rgb('#1b1b20'),flat(*Z.shape,'#f7f5f0',.015))
    a_=lambda a:(sh[2]-.075+.0*a); slant=lambda a:sh[2]-.070+.055*math.sin(a)*1.0*(1 if math.sin(a)>0 else .35)
    B=bodice(WD-.004,slant); S1=skirt(WD,.655,.165,8,.030,lambda t:t**.55,seed=6)
    def sk(Z,U,T,S): I=pt(U,Z); I[T<.035]=rgb('#1b1b20'); return I
    C=bodice(sh[2]-.150,lambda a:slant(a)+.004,.020,9); C[0,:,:2]*=1.05
    build('d_dot',[(B,(0,330,352,512),lambda Z,U,T,S:pt(U,Z)),(S1,(0,130,512,328),sk),(C,(0,40,512,128),lambda Z,U,T,S:np.where((T<.07)[...,None],rgb('#1b1b20'),pt(U,Z)))],at,(.70,sh[2]-.092),4600)
    Ps=puff(.0,.40,0,.010,pinch=.016); addsleeves('s_dot',Ps,(354,330,512,512),lambda Z,U,T,S:np.where((T<.07)[...,None],rgb('#1b1b20'),pt(U,Z)),at,700,'d_dot','d_dot')
if K_=='v_halter':
    s=Top(WL-.055,-.16,lambda z:.007,lambda t:AR(t)+.010,zf=-.150,zb=-.02,nr=.074,loose=.97,arm=-.115).wrap(lambda c,t:.0055,8)
    def paint(Z,X,T,S,h): I=knit(*Z.shape,'#ffffff',4,h)*.97; e=(S<.012)&(T<0); I[e]*=.6; I[s.row<2]*=.86; I[(s.row>s.RB-1.6)&(s.row<=s.RB)]*=.8; return I
    s.finish('halter',paint,1800,hide=cover(-.3,WL-.02,nk[2]-.17)); b=Bits(); B_=BVHTree.FromPolygons(s.p.tolist(),s.A)
    for z in(nk[2]-.185,nk[2]-.265,nk[2]-.345):
        h=B_.ray_cast(Vector((0,-1,z)),Vector((0,1,0)))
        if h[0]: v,A=flower(np.array(h[0])-[0,.003,0],[0,-1,.1],.018,6,.5); b.add(v,A,'white',ao=np.tile([.4,.85,1,1,.85],6)); v,A=flower(np.array(h[0])-[0,.007,0],[0,-1,.1],.010,5,.6); b.add(v,A,'white',ao=.55)
    b.out('hbtn',only='halter')
if K_=='v_band':
    blk=lambda Z,U,T,S:knit(*Z.shape,'#ffffff',3)*np.where(T>.96,.7,.96)[...,None]
    B=bodice(WL-.05,ztop(sh[2]-.050,sh[2]-.075,sh[2]-.09,.0),.007,30); st=[] 
    build('bandeau',[(B,(0,0,512,512),blk)],at,(WL-.02,sh[2]-.092),1500,slot='top')
    b=Bits(); P=[]; TB=BVHTree.FromPolygons(VP[:NB].tolist(),bfv.tolist())
    for k in range(17): # one strap over the shoulder
        a=math.radians(-68+236*k/16); o=Vector((.088-.02*math.cos(a)*0,.0,sh[2]-.075)); d=Vector((0,-math.cos(a),math.sin(a))); h=TB.ray_cast(o+d*.4,-d); q=np.array(h[0])+np.array(d)*.004; P+=[q-[.006,0,0],q+[.006,0,0]]
    b.add(P,[[2*k,2*k+1,2*k+3,2*k+2] for k in range(16)],'white'); b.out('strap1',only='bandeau')
if K_=='v_peplum':
    pt=lambda U,Z: np.where(dots(U,Z,.021,.0030)[...,None],rgb('#ead9cf'),flat(*Z.shape,'#5a3634',.03))
    s=Top(WD-.006,-.13,lambda z:.022,lambda t:AR(t)+.018,zf=-.055,nr=.088,loose=.0,arm=-.13).wrap(lambda c,t:.020,8)
    def tp(Z,X,T,S,h): I=pt(np.arctan2(np.abs(X),-(s.Y-YC))*.14,Z); I[(s.row>s.RB-1.3)&(s.row<=s.RB)]*=.7; return I
    s.finish('b_pep',tp,1700,rect=(0,220,512,512),at=at,hide=cover(-.3,WD),slot='deco',layer='peplum',only='peplum'); S1=skirt(WD,WL-.135,.075,16,.014,lambda t:t**.6,seed=9,rows=18,ease=.026)
    build('peplum',[(S1,(0,4,512,216),lambda Z,U,T,S:pt(U,Z)*np.where(T<.05,.75,1.)[...,None])],at,(WL-.05,WD+.03),2000,slot='top')
save(K_)
