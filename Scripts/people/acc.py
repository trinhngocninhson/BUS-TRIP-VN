exec(open('tl.py').read()); exec(open('tl2.py').read()); K_=sys.argv[2]; import pickle
SKB=BVHTree.FromPolygons(VP[:NB].tolist(),bfv.tolist()); load=lambda n:pickle.load(open(f'gar/{SEX}_{n}.pkl','rb'))
if K_=='a_shoes':
    from scipy.spatial import ConvexHull
    fL=np.nonzero(W15[:NB,bx['footL']]+W15[:NB,bx['shinL']]>.5)[0]; fp=VP[fL]; fp=fp[fp[:,2]<.30]; ft=fp[fp[:,2]<.05]; cx=float(ft[:,0].mean()); an=HP['foot.L']; toe,heel=float(ft[:,1].min()),float(ft[:,1].max()); LEN=heel-toe; NC=36; ANG=np.arange(NC)*2*math.pi/NC
    axis=np.polyfit(ft[:,1],ft[:,0],1)
    def outl(z,off,cy=None):
        p=fp[(fp[:,2]>=z-.006)&(fp[:,2]<z+.09)][:,:2]; cy=(p[:,1].min()*.42+p[:,1].max()*.58) if cy is None else cy; c=np.array([np.polyval(axis,cy),cy]); h=p[ConvexHull(p).vertices]-c; m=np.full(NC,1e9)
        for i in range(len(h)):
            e=h[(i+1)%len(h)]-h[i]; n=np.array([e[1],-e[0]]); n/=np.linalg.norm(n)+1e-12; d=n@h[i]; den=np.sin(ANG)*n[0]-np.cos(ANG)*n[1]; m=np.minimum(m,np.where(den>1e-5,d/np.maximum(den,1e-5),1e9))
        m=(np.roll(m,1)+2*m+np.roll(m,-1))/4+off; return np.stack([c[0]+np.sin(ANG)*m,c[1]-np.cos(ANG)*m],1)
    cy0=toe*.42+heel*.58
    def rings(b,zs,offs,col,top=None,ao=None,cap=False,colf=None): # stack of outlines; `top` limits the height per column
        R=[np.c_[outl(max(z,.004),o),np.full(NC,z)] for z,o in zip(zs,offs)]; P=np.array(R)
        if top is not None:
            T=np.array([top(P[len(P)//2,j,1]) for j in range(NC)])
            for j in range(NC):
                zc=np.minimum(P[:,j,2],T[j]); q=np.array([[np.interp(z,[r[j,2] for r in R],[r[j,k] for r in R]) for k in(0,1)] for z in zc]); P[:,j,:2]=q; P[:,j,2]=zc
        v,A,_=gridp(P); cs=[col if colf is None else colf(v[a].mean(0)) for a in A]; k=[a for a in range(len(A)) if np.linalg.norm(np.cross(v[A[a][1]]-v[A[a][0]],v[A[a][2]]-v[A[a][0]]))>1e-9 or top is None]; A2=[A[a] for a in k]; cs=[cs[a] for a in k]
        n=normals(v,A2); 
        if (n*(v-v.mean(0))*[1,1,0]).sum()<0: A2=[q[::-1] for q in A2]
        t=(v[:,2]-min(zs))/(max(zs)-min(zs)+1e-6); aa=np.clip(.62+.33*t+.10*normals(v,A2)[:,2],0,1) if ao is None else ao; both(b,v,A2,cs,aa)
        if cap: v=P[0] if cap=='b' else P[-1]; both(b,v,[list(range(NC))[::(1 if cap=='b' else -1)]][:1] if cap=='b' else [list(range(NC))],col,.75)
    def both(b,v,A,c,ao):
        w=np.zeros((len(v),15)); k=np.clip((v[:,2]-.07)/.07,0,1); w[:,bx['footL']]=1-k; w[:,bx['shinL']]=k; b.add(v,A,c,w,ao); w2=w[:,[(i+3 if i in(9,10,11) else i-3 if i in(12,13,14) else i) for i in range(15)]]; b.add(v*[-1,1,1],[q[::-1] for q in A],c if isinstance(c,str) else c,w2,ao)
    def sole(b,h,col,off=.010,bul=.003,top=.010,lug=None):
        rings(b,[-h,-h*.9,-h*.45,0,top],[off-.003,off,off+bul,off,off-.002],col,ao=None if lug is None else None,cap='b')
        if lug: 
            for z in np.linspace(-h*.75,-.002,3): rings(b,[z-.0018,z+.0018],[off+bul+.0008]*2,lug,ao=.45)
    def laces(b,z0,z1,n,col):
        FB=BVHTree.FromPolygons(np.array(b.v).tolist(),b.A)
        for k in range(n):
            y=toe+LEN*(.34+.24*k/max(1,n-1)); c=[]
            for x in np.linspace(-.021,.021,6): X=np.polyval(axis,y)+x; h=FB.ray_cast(Vector((X,y,.4)),Vector((0,0,-1))); c.append([X,y,(h[0].z if h[0] else .07)+.0022])
            c=np.array(c); v=np.concatenate([c+[0,-.0032,0],c+[0,.0032,0]]); both(b,v,[[i,i+1,i+7,i+6] for i in range(5)],col,.95)
    hi=lambda y:.0 
    def shoehide(h): return (VP[:NB,2]<h)
    def fin(b,name,h,lift,tris): b.out(name,'shoe',tris,hide=shoehide(h),lift=lift)
    up_=np.array([.006,.018,.032,.046,.060,.074,.086])
    b=Bits(); sole(b,.034,'solew',.014,.004,.012); rings(b,up_,[.012,.013,.012,.010,.008,.008,.010],'white',top=lambda y:np.interp((y-toe)/LEN,[0,.55,.75,1],[.09,.088,.074,.082]),colf=lambda c:'solew' if (c[1]-toe)/LEN<.13 and c[2]<.03 else 'white'); laces(b,0,0,5,'white'); fin(b,'sh_chunk',.062,.034,1500)
    b=Bits(); sole(b,.022,'solew',.010,.001,.014); rings(b,up_,[.009,.010,.009,.008,.007,.007,.008],'cream',top=lambda y:np.interp((y-toe)/LEN,[0,.55,.75,1],[.09,.082,.066,.076]),colf=lambda c:'solew' if (c[1]-toe)/LEN<.16 and c[2]<.04 else 'white'); laces(b,0,0,4,'white'); fin(b,'sh_low',.055,.022,1300)
    low=lambda y:np.interp((y-toe)/LEN,[0,.24,.36,.55,.8,1],[.055,.052,.030,.026,.036,.052])
    for nm,sock in(('sh_mj',1),):
        b=Bits(); u=np.array([.002,.010,.018,.028,.038,.050,.058]); 
        if sock: rings(b,[.004,.03,.05,.07,.09,.11,.13,.15,.156],[.002,.002,.004]+[.008]*5+[.010],'white')
        rings(b,u,[.007,.0075,.007,.007,.0065,.006,.0055],'white' if not sock else 'red',top=low); rings(b,[-.030,-.028,.0,.004],[.002,.005,.007,.007],'white' if not sock else 'red',cap='b',ao=.62)
        if sock:
            FB=SKB; y=toe+LEN*.52; 
            for q in(0,): c=[]; 
            for t in np.linspace(-1.35,1.35,9): d=Vector((math.sin(t),0,math.cos(t))); h=SKB.ray_cast(Vector((np.polyval(axis,y),y,.03))+d*.2,-d); c.append(np.array(h[0])+np.array(d)*.007)
            c=np.array(c); both(b,np.concatenate([c-[0,.005,0],c+[0,.005,0]]),[[i,i+1,i+10,i+9] for i in range(8)],'red',.9)
        fin(b,nm,.018 if not sock else .13,.030,1300)
    a_=.38; b=Bits(); lp=lambda y:np.interp((y-toe)/LEN,[0,.14,.27,.55,.8,1],[.050,.046,.018,.016,.034,.058])
    rings(b,np.array([.002,.010,.018,.028,.038,.050,.058]),[.005,.0055,.005,.005,.0045,.0045,.0045],'white',top=lp); rings(b,[-.005,-.0045,.001,.003],[.000,.002,.0045,.005],'white',cap='b',ao=.55)
    yh=heel-.022; L_=(yh-toe-.02)*math.sin(a_)+.004; d=np.array([0,-math.sin(a_),-math.cos(a_)]); c0=np.array([np.polyval(axis,yh),yh,.0]); P=np.zeros((6,10,3))
    for i,(t,r_) in enumerate(zip((0,.12,.3,.55,.8,1),(.024,.018,.012,.0085,.007,.0075))):
        for j in range(10): e=2*math.pi*j/10; P[i,j]=c0+d*L_*t+[math.sin(e)*r_,-math.cos(e)*r_*1.05,0]
    v,A,_=gridp(P); n=normals(v,A); A=A if ((v-np.repeat(P.mean(1),10,0))*n).sum()>0 else [q[::-1] for q in A]; both(b,v,A,'white',.7)
    b.out('sh_heel','shoe',1500,hide=shoehide(.016),lift=float(an[2]*(math.cos(a_)-1)+(an[1]-toe)*math.sin(a_)+.005),heel=a_)
    for nm,top_,c1 in(('sh_boot',.15,'black'),('sh_hi',.225,'black')):
        b=Bits(); wt=nm=='sh_hi'; sole(b,.044 if not wt else .036,'solew' if wt else 'soleb',.016,.004,.018 if wt else .010,lug=None if wt else 'grey'); z=np.concatenate([up_[:-1],np.linspace(.086,top_,7)]); o=[.013,.014,.013,.012,.011,.012]+[.014,.017,.014,.018,.015,.018,.017]
        rings(b,z,o,c1,colf=lambda c:('solew' if wt and (c[1]-toe)/LEN<.17 and c[2]<.045 else c1)); laces(b,0,0,5,'grey' if not wt else 'white'); fin(b,nm,top_-.03,.044 if not wt else .036,1700)
    b=Bits(); sole(b,.040,'soleb',.008,.0,.004); 
    for f0,wd in((.28,.030),(.62,.026)):
        y=toe+LEN*f0; c=[]
        for t in np.linspace(-1.5,1.5,11): d=Vector((math.sin(t),0,math.cos(t))); h=SKB.ray_cast(Vector((np.polyval(axis,y),y,.015))+d*.2,-d); c.append(np.array(h[0])+np.array(d)*.005 if h[0] else c[-1])
        c=np.array(c); both(b,np.concatenate([c-[0,wd/2,0],c+[0,wd/2,0]]),[[i,i+1,i+12,i+11] for i in range(10)],'black',.9)
    fin(b,'sh_sandal',-1,.040,900)
HD=bone(head=1); 
def strand(b,pts,r,col,w,lk=False): # thin round cord
    p=np.array(pts); n=5; P=np.zeros((len(p),n,3))
    for i in range(len(p)):
        t=p[min(i+1,len(p)-1)]-p[max(i-1,0)]; t/=np.linalg.norm(t)+1e-9; u=np.cross(t,[0,.3,1.]); u/=np.linalg.norm(u)+1e-9; q=np.cross(t,u); rr=r*(1 if not lk or i%2 else .45)
        for j in range(n): P[i,j]=p[i]+(u*math.cos(2*math.pi*j/n)+q*math.sin(2*math.pi*j/n))*rr
    v,A,_=gridp(P); n_=normals(v,A); s=sum((n_[i*5]@(P[i,0]-p[i])) for i in range(len(p))); A=A if s>0 else [q[::-1] for q in A]; b.add(v,A,col,w)
def neckline(rx,drop,B_,off=.004,N=36,back=True): # loop resting on the skin or the shirt
    n0=R3['neck']; o=[]
    for k in range(N):
        a=2*math.pi*k/N; c=math.cos(a); z=n0[2]-.004-drop*max(0,c)**1.6+.016*max(0,-c); x=math.sin(a)*rx; 
        if c>.0: h=B_.ray_cast(Vector((x,-1,z)),Vector((0,1,0))); y=h[0].y-off if h[0] else n0[1]-.09
        else: h=B_.ray_cast(Vector((x,1,z)),Vector((0,-1,0))); y=h[0].y+off if h[0] else n0[1]+.06
        o.append([x,y,z])
    o=np.array(o)
    for _ in range(3): o=(np.roll(o,1,0)+2*o+np.roll(o,-1,0))/4
    q=o.copy()
    for i in range(N):
        h=B_.find_nearest(Vector(o[i])); n=np.array(h[1]); d=(o[i]-np.array(h[0]))@n
        if d<off: q[i]=np.array(h[0])+n*off
    return q
CH=bone(chest=.8,neck=.2)
if K_=='a_jew':
    p=neckline(.066,.045,SKB,.005,30); b=Bits()
    for q in p: v,A=ball(q,.0062,6,4); b.add(v,A,'pearl',CH)
    b.out('pearls')
    p=neckline(.064,.075,SKB,.0025,40); b=Bits(); strand(b,np.r_[p,p[:1]],.0013,'silver',CH); m=p[np.argmin(p[:,2])]; v,A=flower(m-[0,.004,.012],[0,-1,.1],.011,4,.1); b.add(v,A,'silver',CH); b.out('pendant')
    b=Bits()
    for s in(1,-1):
        x=max(abs(VP[i,0]) for i in range(NB) if abs(VP[i,2]-(EZ-.055))<.008 and HEADW[i]>.5); q=np.array([s*(x+.003),HY+.028,EZ-.066]); 
        v,A=ball(q,.0085,7,5); b.add(v,A,'pearl',HD)
    b.out('earring')
    b=Bits(); 
    for (dx,dy,dz),R in(((.0,0,0),.026),((.004,.030,-.022),.019)):
        q=np.array([.083+dx,HY+.005+dy,EZ+.060+dz]); nn=np.array([.9,-.35,.25])
        for r_,k,cc,t in((R,6,'petal',0),(R*.6,5,'petal',.004)): v,A=flower(q+nn*t,nn,r_,k,.4); b.add(v,A,cc,HD,np.tile([.6]+[.95]*4,k))
        v,A=ball(q+nn*.009,.005,6,4); b.add(v,A,'yellow',HD)
    b.out('hairflower')
def handbag(kind):
    b=Bits(); g0=HP['finger3-1.L']+np.array([0,-.012,-.030]); W_=bone(foreL=1); C=24
    def body(cz,h,wx,wy,col,taper=.1,pw=3.,quilt=False):
        R=12; P=np.zeros((R,C,3)); 
        for i in range(R):
            t=i/(R-1); z=cz-h/2+h*t; k=(1-taper*t)*(1-.10*abs(2*t-1)**6)
            for j in range(C): a=2*math.pi*j/C; s=lambda x:math.copysign(abs(x)**(2/pw),x); P[i,j]=g0*[1,1,0]+[s(math.sin(a))*wx*k,-s(math.cos(a))*wy*k,z]
        v,A,_=gridp(P); ao=.9*np.ones(len(v)); 
        if quilt: ao=np.array([.62 if (i+j)%2 else .97 for i in range(R) for j in range(C)])
        n=normals(v,A); c=v.mean(0); A=A if ((v-c)*n).sum()>0 else [q[::-1] for q in A]; b.add(v,A,col,W_,ao)
        for i,rv in((0,1),(R-1,0)): f=list(range(C)); b.add(P[i],[f if rv else f[::-1]],col,W_,.5 if i else .6)
        return P
    if kind=='bucket':
        z=g0[2]-.33; P=body(z,.17,.062,.075,'white',.12,2.6,True); top=P[-1]
        for i in range(0,24,3): v,A=ball(top[i]*[1,1,1]-[0,0,.012],.005,5,3); b.add(v,A,'silver',W_)
        for s in(-1,1): strand(b,[g0+[0,s*.006,0]+np.array([0,s*.055,-.245])*t+[0,s*.012*math.sin(math.pi*t),0] for t in np.linspace(0,1,26)],.0042,'silver',W_,True)
    else:
        sp=kind=='spark'; z=g0[2]-(.20 if sp else .19); P=body(z,.115 if sp else .13,.030,.082 if sp else .095,'ice' if sp else 'white',.12,5.,sp); 
        for k in range(13): a=math.pi*k/12; q=g0*[1,1,0]+[0,math.cos(a)*.052,z+(.055 if sp else .062)+math.sin(a)*(.135 if sp else .125)]; v,A=ball(q,.0095 if sp else .005,6,4); b.add(v,A,'pearl' if sp else 'white',W_)
        v,A=ball(g0*[1,1,0]+[.032,0,z+.02],.009,6,4); b.add(v,A,'silver',W_)
    b.out('bag_'+kind,'hand',pivot=g0.tolist())
if K_=='a_bags':
    for k in('bucket','spark','mini'): handbag(k)
if K_=='a_men':
    t=load('tank')[0]; TB=BVHTree.FromPolygons(t['v'].tolist(),[list(map(int,q)) for q in t['A']]); b=Bits(); P=[];pt_=[]
    # one strap: right shoulder → chest → left hip → back
    for k in range(41):
        a=2*math.pi*k/40; n=np.array([.62,0,.785]); u=np.array([0,-1.,0]); w=np.cross(n,u); d=u*math.cos(a)+w*math.sin(a); c=np.array([.012,YC,R3['chest'][2]+.085]); hs=[B_.ray_cast(Vector(c+d*.7),Vector(-d)) for B_ in(TB,TOR)]; hs=[h for h in hs if h[0]]; r=max((np.array(h[0])-c)@d for h in hs)+.006 if hs else .2; pt_.append(r)
    r=np.array(pt_[:-1]); 
    for _ in range(2): r=np.maximum(r,(np.roll(r,1)+np.roll(r,-1))/2)
    for k in range(41): a=2*math.pi*k/40; d=u*math.cos(a)+w*math.sin(a); q=c+d*r[k%40]; P+=[q-n*.017,q+n*.017]
    P=np.array(P); A=[[2*k,2*k+1,2*k+3,2*k+2] for k in range(40)]; nn=normals(P,A); A=A if ((P-c)*nn).sum()>0 else [q[::-1] for q in A]; b.add(P,A,'black')
    a=-.62; d=u*math.cos(a)+w*math.sin(a); 
    ks=[k for k in range(40)]; kk=max(ks,key=lambda k:P[2*k][0]*(1 if P[2*k][1]<YC+.03 else 0)); q=(P[2*kk]+P[2*kk+1])/2; q=q+(q-c)/np.linalg.norm(q-c)*.028-[0,0,.03]
    R=8;C=16;G_=np.zeros((R,C,3)); s=lambda x:math.copysign(abs(x)**.55,x)
    for i in range(R):
        e=-math.pi/2+math.pi*i/(R-1)
        for j in range(C): f=2*math.pi*j/C; G_[i,j]=q+[s(math.cos(e))*s(math.cos(f))*.034,s(math.cos(e))*s(math.sin(f))*.085,s(math.sin(e))*.060]
    v,A,_=gridp(G_); nn=normals(v,A); A=A if ((v-q)*nn).sum()>0 else [z[::-1] for z in A]; b.add(v,A,'black',nearw(np.array([q]))[0])
    b.out('cross',only='tank')
    h=load('hoodie')[0]; HB_=BVHTree.FromPolygons(h['v'].tolist(),[list(map(int,q)) for q in h['A']]); b=Bits(); 
    for rx,dr in((.074,.075),(.082,.125)):
        p=neckline(rx,dr,HB_,.004,40); strand(b,np.r_[p,p[:1]],.0024 if dr<.1 else .0017,'silver',CH)
    m=p[np.argmin(p[:,2])]-[0,.004,.020]; o=[(.022*(1 if k%2==0 else .4)*math.sin(k*math.pi/5),.022*(1 if k%2==0 else .4)*math.cos(k*math.pi/5)) for k in range(10)]; b.add([m]+[m+[x,0,z] for x,z in o],[[0,1+k,1+(k+1)%10] for k in range(10)],'silver',CH,[1]+[.95,.5]*5); b.out('starneck',only='hoodie')
    pb=load('p_baggy')[0]; PB=BVHTree.FromPolygons(pb['v'].tolist(),[list(map(int,q)) for q in pb['A']]); b=Bits(); p=[]
    for k in range(22): t_=k/21; x=.075+.085*t_; z=R3['hips'][2]+.030-.17*math.sin(math.pi*t_)**.8; h=PB.ray_cast(Vector((x,-1,z)),Vector((0,1,0))); p.append([x,(h[0].y if h[0] else -.05)-.006,z])
    strand(b,p,.0038,'silver',bone(hips=.7,legL=.3),True)
    for x,L in((-.075,.24),(-.088,.30),(-.066,.20)):
        q=[]
        for k in range(12): z=R3['hips'][2]+.030-L*k/11; h=PB.ray_cast(Vector((x,-1,z)),Vector((0,1,0))); q+=[[x-.004,(h[0].y if h[0] else -.05)-.006,z],[x+.004,(h[0].y if h[0] else -.05)-.006,z]]
        b.add(q,[[2*k,2*k+1,2*k+3,2*k+2][::-1] for k in range(11)],'black',bone(hips=.45,legR=.55),.8)
    b.out('wchain',only='p_baggy')
    # fur hat: thick dome with two soft corners
    hc=np.array([0,HY+.030,EZ+.020]); b=Bits(); R,C=9,30; G_=np.zeros((R,C,3)); r_=np.random.default_rng(3)
    for i in range(R):
        for j in range(C):
            a=2*math.pi*j/C; f=math.cos(a)*.5+.5; e0=math.atan2(.030*f-.022*(1-f),.095); e=e0+(math.pi/2-e0)*(i/(R-1))**1.05; d=np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]); h=SKB.ray_cast(Vector(hc+d*.4),Vector(-d)); base=np.linalg.norm(np.array(h[0])-hc) if h[0] else .1; ear=.030*math.exp(-((abs(math.sin(a))-.93)/.16)**2-((e-.86)/.20)**2); G_[i,j]=hc+d*(base+(.030 if i else .022)+.006*(i%2)*(j%2)+ear+r_.normal(0,.0016)*(i<R-1))
    v,A,_=gridp(G_); nn=normals(v,A); A=A if ((v-hc)*nn).sum()>0 else [q[::-1] for q in A]; b.add(v,A,'fur',HD,np.array([.95 if (i+j)%2 else .55 for i in range(R) for j in range(C)])); b.add(G_[0],[list(range(C))],'black',HD,.2); b.out('furhat','hat',hat=[float(EZ+.020+.036),float((-.022-.030)/(.19)),float(HY-.065)])
if NU is False and K_=='a_men': pass
save(K_)
