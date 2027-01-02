exec(open('tl.py').read()); exec(open('tl2.py').read()); K_=sys.argv[2]; drop=lambda z:float(np.clip((WL+.25-z)/.3,0,1)); HEMT=WL-.15
def hemline(I,s,n=2.2): I[np.abs(s.row-n)<.10]*=.7; return I
def neckline(I,s,T,S,w=.9): # stitched neck ribbing: rows just under the neckline and the inner edge of the first sleeve rows
    m=(s.row>s.RB-1.5)&(s.row<=s.RB); I[m]*=.93; I[np.abs(s.row-(s.RB-1.5))<.11]*=.72; return I
def collar(rows,name,only,uv,layer,ch=.15):
    n0=R3['neck']; C=44; P=np.zeros((len(rows),C+1,3))
    for i,(rr,zz,fd,op) in enumerate(rows):
        for j in range(C+1): t=math.radians(-180+op+(360-2*op)*j/C); d=np.array([math.sin(t),math.cos(t)]); f=max(0,-d[1]); P[i,j]=[d[0]*rr,n0[1]+.006+d[1]*rr*1.03,n0[2]+zz-fd*f]
    v,A,U=gridp(P,False); n=normals(v,A)
    if ((v-[0,n0[1],n0[2]])*n).sum()<0: A=[q[::-1] for q in A]; U=[q[::-1] for q in U]
    w=np.zeros((len(v),15)); w[:,bx['chest']]=1-ch; w[:,bx['neck']]=ch; piece(name,v,w,A,[[(uv[0]+u*uv[2],uv[1]+t*uv[3]) for u,t in q] for q in U],None,layer=layer,slot='deco',only=only)
if K_=='tee':
    s=Top(HEMT,.98,lambda z:.022+.018*drop(z),lambda t:AR(t)+.012+.026*min(1,max(0,t+.1)),zf=-.022).wrap(lambda c,t:.010,8).drape(40,grow=.03,stiff=13,bend=.05,mass=.2,damp=1.2)
    def paint(Z,X,T,S,h): I=flat(*Z.shape,'#ffffff',.016,h)*.96; hemline(I,s); neckline(I,s,T,S); I[np.abs(s.row-(s.rows-3))<.10]*=.7; return I
    s.finish('tee2',paint,2800,hide=cover(.98,HEMT+.08))
if K_=='tank':
    s=Top(HEMT+.01,-.09,lambda z:.016+.016*drop(z),lambda t:AR(t)+.016,zf=-.030,nr=.084).wrap(lambda c,t:.009,8).drape(36,grow=.03,stiff=13,bend=.05,mass=.2,damp=1.2)
    def paint(Z,X,T,S,h): I=flat(*Z.shape,'#ffffff',.016,h)*.97; hemline(I,s); neckline(I,s,T,S); I[np.abs(s.row-(s.rows-2))<.08]*=.75; return I
    s.finish('tank',paint,2200,hide=cover(-.1,HEMT+.08))
if K_=='lace':
    s=Top(WL-.07,1.98,lambda z:.007,lambda t:AR(t)+.007+.006*np.clip(t/2,0,1),zf=-.010,loose=0.).wrap(lambda c,t:.005,6).drape(34,grow=.035,stiff=12,bend=.03,mass=.15,damp=1.5)
    def paint(Z,X,T,S,h):
        I=flat(*Z.shape,'#fbf7f2',.015,h); yy,xx=np.mgrid[0:Z.shape[0],0:Z.shape[1]]; k=np.zeros(Z.shape)
        for ox,oy in((0,0),(8,11)): dx=(xx+ox)%16-8; dz=((yy+oy)%22-11)*.75; r=np.hypot(dx,dz); th=np.arctan2(dz,dx); k+=np.abs(r-4.2*(1+.3*np.cos(5*th)))<.7; k+=r<1.2
        I*=(1-.17*np.clip(k,0,1))[...,None]; I[s.row>s.rows-2.2]*=.93; return neckline(I,s,T,S)
    s.finish('lace',paint,2400,hide=cover(1.95,WL-.03))
if K_=='cardi':
    op=lambda z:float(np.interp(z,[WL-.06,WL+.12,nk[2]],[.085,.062,.055]))
    s=Top(WL-.055,1.98,lambda z:.014+.010*drop(z),lambda t:AR(t)+.011+.010*np.clip(t/1.5,0,1),zf=-.045,nr=.084,open_=op,loose=.97).wrap(lambda c,t:.013,8).drape(36,grow=.03,stiff=14,bend=.12,mass=.25,damp=1.6)
    def paint(Z,X,T,S,h):
        I=knit(*Z.shape,'#ffffff',4,h)*.97; m=(s.row<2.6)|(s.row>s.rows-4); I[m]*=.86; e=(S<.028)&(T<0); I[e]=(flat(*Z.shape,'#ffffff',.02)*.92)[e]; I[(np.abs(S-.030)<.004)&(T<0)]*=.6; return I
    s.finish('cardi',paint,3000,hide=cover(1.95,WL-.02,xmin=.10))
    P_=[];Q=[]
    for i in range(3,s.RB-1,max(2,s.RB//6)):
        k=s.I[(i,0,-1)]; p=s.p[k]+[-.010,-.006,0]; o=len(P_); P_+=[p+[.0062*math.cos(a*math.pi/4),0,.0062*math.sin(a*math.pi/4)] for a in range(8)]; Q.append([o+a for a in range(8)])
    P_=np.array(P_); piece('btn',P_,nearw(P_),Q,[[(.5,.5)]*8 for _ in Q],None,layer='SW:gold',slot='deco',only='cardi')
if K_=='bomber':
    pf=lambda t:.018+.026*math.sin(math.pi*min(1,max(0,(t-.15)/1.8)))-(.0 if t<1.88 else .022); op=lambda z:float(np.interp(z,[WL-.06,WL+.15,nk[2]],[.062,.090,.072]))
    s=Top(WL-.05,1.98,lambda z:.042+.012*min(1,max(0,(z-WL+.03)/.07)),lambda t:AR(t)+pf(t),zf=-.03,nr=.086,open_=op,loose=.985,arm=-.14); hem=s.ri<3; s.wrap(lambda c,t:.024,6); n=normals(s.v,s.A); t=s.t[s.ri]; fo=np.sin(s.v[:,2]*70+np.sin(s.v[:,0]*31+s.ci*.5)*2.2)*.5+np.sin(s.v[:,0]*55+s.v[:,2]*38+s.ci*.4)*.5; k=np.where(t<-.9,np.clip((WL+.22-s.v[:,2])/.18,.15,1),np.clip(.35+np.exp(-((t-1.02)/.22)**2)+np.clip((t-1.4)/.4,0,1),0,1))*(~s.bd)*(s.ri>3); s.v=smooth(s.v+n*(fo*.0085*k)[:,None],s.A,1,.3,keep=s.bd)
    def paint(Z,X,T,S,h):
        I=flat(*Z.shape,'#ffffff',.02,h)*(.92+.08*noise(*Z.shape,16,h,3))[...,None]; b=(s.row<3)|(s.row>s.rows-4); I[b]=(knit(*Z.shape,'#ffffff',4)*.8)[b]; z=(S<.016)&(T<0); I[z]=1; I[(np.abs(S-.030)<.005)&(T<0)]*=.55; p=(np.abs(S-.20-(Z-WL-.09)*.35)<.006)&(np.abs(Z-WL-.09)<.06)&(T<0); I[p]*=.35; return I
    s.finish('bomber',paint,3200,hide=cover(1.95,WL-.0)); collar([(.082,-.016,.045,30),(.086,.018,.045,30),(.092,.030,.045,30),(.100,.006,.045,31)],'bcol','bomber',(.08,.01,.1,.03),'bomber')
if K_=='hoodie':
    s=Top(WL-.10,.35,lambda z:.012+.010*drop(z),lambda t:AR(t)+.012,zf=-.03,nr=.080).wrap(lambda c,t:.009,6).drape(32,grow=.035,stiff=13,bend=.12,mass=.2,damp=1.4)
    def paint(Z,X,T,S,h):
        I=flat(*Z.shape,'#ffffff',.05,h)*.88; I[np.random.default_rng(3+h).random(Z.shape)>.975]=1.; b=s.row<3; I[b]=(knit(*Z.shape,'#ffffff',4)*.8)[b]; ax=np.abs(X); I[(ax<.008)&(T<0)&(S<.3)]*=.42; I[(ax<.0028)&(T<0)&(S<.3)]=.9; return I
    s.finish('hoodie',paint,3200,hide=cover(.2,WL-.04)); collar([(.074,-.034,.055,3),(.084,.020,.05,7),(.098,.056,.045,11),(.116,.050,.045,12),(.124,.012,.045,12),(.114,-.016,.04,12)],'hood','hoodie',(.10,.30,.12,.06),'hoodie')
if K_=='puffer':
    op=lambda z:float(np.interp(z,[WL-.03,nk[2]],[.105,.082])); s=Top(WL-.03,-.13,lambda z:.030,lambda t:AR(t)+.030,zf=-.03,nr=.090,open_=op,loose=.995,arm=-.16).wrap(lambda c,t:.024,8); n=normals(s.v,s.A); per=.078; k=np.abs(np.sin((s.v[:,2]-WL+.03)*math.pi/per))**.6; m=np.minimum(1,(s.rows-1-s.ri)/3.); s.v=s.v+n*(.017*k*m)[:,None]; s.a=s.v
    def paint(Z,X,T,S,h):
        k=np.abs(np.sin((Z-WL+.03)*math.pi/per)); I=flat(*Z.shape,'#ffffff',.015,h)*(.55+.45*k**.5*(.86+.14*noise(*Z.shape,12,h,3)))[...,None]; I[(S<.014)&(T<0)]=1; p=(np.abs(Z-WL-.27)<.0035)&(np.abs(S-.22)<.055)&(T<0); I[p]=2.2; return I
    s.finish('puffer',paint,3000,cav=6,hide=cover(-.05,WL+.03,xmin=.13)); collar([(.086,-.016,.04,30),(.102,.012,.04,30),(.097,.034,.04,30),(.104,.050,.04,30),(.092,.066,.04,30),(.082,.040,.04,30)],'pcol','puffer',(.05,.25,.05,.05),'puffer')
if K_=='coat':
    op=lambda z:float(np.interp(z,[WL-.22,WL+.02,WL+.2,nk[2]],[.085,.062,.060,.066]))
    s=Top(WL-.225,1.97,lambda z:.034+.012*drop(z),lambda t:AR(t)+.020+.006*np.clip(t/2,0,1),zf=-.03,nr=.086,open_=op,loose=.99,arm=-.06).wrap(lambda c,t:.020,10)
    def paint(Z,X,T,S,h):
        I=flat(*Z.shape,'#ffffff',.03,h)*(.95+.05*noise(*Z.shape,8,h,3))[...,None]; b=(np.abs(T-1.86)<.004)&(T>0); I[b]*=.7
        f=(np.abs(S-.215)<.062)&(T<0); I[f&(np.abs(Z-WL+.055)<.0022)]*=.45; I[f&(np.abs(Z-WL+.100)<.0016)]*=.7; I[(np.abs(np.abs(S-.215)-.062)<.0016)&(T<0)&(Z<WL-.055)&(Z>WL-.1)]*=.6
        c=(np.abs(S-.235)<.034)&(T<0)&(np.abs(Z-WL-.235-(S-.235)*.12)<.0022); I[c]*=.5; I[s.row<1.2]*=.85; return I
    s.finish('blazer',paint,3000,lay=.7,hide=cover(1.95,WL-.19,xmin=.10)); B_=BVHTree.FromPolygons(s.p.tolist(),[list(map(int,q)) for q in s.A]); fr=s.p[(s.p[:,1]<YC-.03)&(np.abs(s.p[:,0])<.14)]
    ed_=lambda z,sg:float(np.min(np.r_[.12,np.abs(fr[(np.abs(fr[:,2]-z)<.022)&(np.sign(fr[:,0])==sg)][:,0])])); zb,zt=WL+.045,nk[2]-.030; V=[];Q=[];U=[]
    for sg in(1,-1):
        P=np.zeros((22,6,3))
        for i in range(22):
            t=i/21; z=zb+(zt-zb)*t; e=ed_(z,sg)-.004; w=np.interp(t,[0,.35,.68,.70,.74,1],[.004,.040,.074,.052,.062,.036])
            for j in range(6):
                x=sg*(e+w*j/5); h=B_.ray_cast(Vector((x+sg*.004*(j==0),-1,z-.012*j/5*t)),Vector((0,1,0))); P[i,j]=[x,(h[0].y if h[0] and h[0].y<YC else P[i-1,j,1])-.0045-.0055*math.sin(math.pi*min(1,j/5+.12)),z-.012*j/5*t]
        P[1:-1,:,1]=(P[:-2,:,1]+2*P[1:-1,:,1]+P[2:,:,1])/4; v,A,_=gridp(P,False); n=normals(v,A); A=A if n[:,1].sum()<0 else [q[::-1] for q in A]; o=sum(len(q) for q in V); V.append(v); Q+=[[k+o for k in q] for q in A]
    V=np.concatenate(V); piece('lapel',V,nearw(V),Q,[[(.10+.06*((k%6)/5),.72+.10*((k//6)%22)/21) for k in q] for q in Q],None,layer='blazer',slot='deco',only='blazer')
    collar([(.080,-.030,.030,34),(.088,.022,.030,34),(.096,.030,.030,35),(.112,-.012,.030,36)],'bzcol','blazer',(.10,.72,.06,.08),'blazer')
    b=Bits()
    for z in(WL+.025,WL-.045):
        e=ed_(z,1)+.016; h=B_.ray_cast(Vector((e,-1,z)),Vector((0,1,0)))
        if h[0]: v,A=ball([e,h[0].y-.001,z],.0075); v=np.array(v); v[:,1]=h[0].y-.001+(v[:,1]-h[0].y+.001)*.45; b.add(v,A,'black')
    if b.v: b.out('bzbtn',only='blazer')
save(K_)
