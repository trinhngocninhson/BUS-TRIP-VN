# Hand-made layers (runs inside people.py): wide trousers, shorts, blazer set, cap, cone hat, backpack, áo dài.
EXTRA={}
bfv=g.BA['faceVerts'].reshape(-1,4)
def bmesh_from(v,polys): bm=bmesh.new(); vs=[bm.verts.new(p) for p in v.tolist()]; [bm.faces.new([vs[k] for k in q]) for q in polys]; bm.verts.ensure_lookup_table(); return bm
def lap(bm,it,f,sel=lambda v:True):
    vs=[v for v in bm.verts if sel(v)]
    for _ in range(it):
        for v,c in [(v,v.co.lerp(sum((n.co for n in nb),Vector())/len(nb),f)) for v,nb in ((v,[e.other_vert(v) for e in v.link_edges if not v.is_boundary or e.is_boundary]) for v in vs) if nb]: v.co=c
def cutp(bm,co,no,geo=None):
    vs=bm.verts[:] if geo is None else geo; ge=vs+list({e for v in vs for e in v.link_edges})+list({f for v in vs for f in v.link_faces}); bmesh.ops.bisect_plane(bm,geom=ge,plane_co=Vector(co),plane_no=Vector(no),clear_outer=True,dist=1e-5)
def bm_out(bm): bm.verts.index_update(); return np.array([v.co for v in bm.verts]),[[v.index for v in f.verts] for f in bm.faces]
def met(v,A,s=4.): return [[(v[k][0]*s+v[k][1]*s*.7,v[k][2]*s) for k in q] for q in A]
# ---- trousers, made on the straight-legged rest pose
def trousers(name,hem,rk,rh,tris,slot='bot',hide=True):
    w=W15[:NB]; ok=(w[:,[bx['legL'],bx['legR'],bx['shinL'],bx['shinR'],bx['hips']]].sum(1)>.35)&(VP[:NB,2]<CUTZ+.05); fs=[q for q in bfv if max(q)<NB and all(ok[k] for k in q)]; v,ww,A=compact(VP,W15,fs); bm=bmesh_from(v,A); cutp(bm,(0,0,CUTZ+.03),(0,0,1)); cutp(bm,(0,0,hem),(0,0,-1)); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.0008)
    lz=R3['legL'][2]; CR=lz-.09; KZ=R3['shinL'][2]; legv=np.where(w[:,[bx[b] for b in('hips','spine','legL','legR','shinL','shinR','footL','footR')]].sum(1)>.6)[0]; t=cKDTree(VP[legv]); lo=np.isin(np.arange(NB),legv); bv_=BVHTree.FromPolygons(VP[:NB].tolist(),[list(map(int,q)) for q in bfv if max(q)<NB and all(lo[k] for k in q)])
    for k in range(5):
        lap(bm,1,.4)
        for q in bm.verts:
            h=bv_.find_nearest(q.co); d=(q.co-h[0]).dot(h[1]); 
            if d<.007: q.co=h[0]+h[1]*.007
    for q in bm.verts:
        z=q.co.z
        if z>=CR: continue
        s='L' if q.co.x>0 else 'R'; sg=1 if s=='L' else -1; zs=[R3['foot'+s][2],KZ,lz]; ax=Vector((np.interp(z,zs,[R3['foot'+s][0],R3['shin'+s][0],R3['leg'+s][0]]),np.interp(z,zs,[R3['foot'+s][1]+.012,R3['shin'+s][1]+.018,R3['leg'+s][1]])))
        d=Vector((q.co.x-ax.x,q.co.y-ax.y)); r_=d.length; k=min(1,(CR-z)/.14); tg=np.interp(z,[.05,KZ,CR],[rh,rk,rk]); nr=r_+(max(r_+.004,tg)-r_)*k; d=d.normalized()*nr; nx_=ax.x+d.x
        if nx_*sg<.003: nx_=sg*.003
        q.co=(nx_,ax.y+d.y,z)
    lap(bm,3,.35,lambda q:q.co.z<CR-.02 and not q.is_boundary); v,A=bm_out(bm); _,ii=t.query(v); w=W15[legv[ii]].copy()
    for s_,o in(('L','R'),('R','L')):
        m=(v[:,0]>0)==(s_=='L'); 
        for b in('leg','shin'): w[m,bx[b+s_]]+=w[m,bx[b+o]]; w[m,bx[b+o]]=0
        w[m,bx['shin'+s_]]+=w[m,bx['foot'+s_]]; w[m,bx['foot'+s_]]=0
    emit(name,v,w,A,met(v,A),'plain',slot,tris); 
    if hide: HIDE[name]=hide_fn(lambda i:hem+.02<bd.p[i,2]<CUTZ-.02 and bd.w[i][[bx[b] for b in('foreL','foreR','armL','armR')]].sum()<.2)
# ---- blazer (oversized, open front), built in the wide-arm pose then lowered
def upper(offs,neckz,neckn,sleeve,hem,it=16):
    w=WF[:NB]; w15=W15[:NB]; ok=(w15[:,[bx[b] for b in('spine','chest','hips','armL','armR','foreL','foreR','neck')]].sum(1)>.45)&(V[:NB,2]>J('upperleg01.L____head')[2]-.10); fg=np.array([n.startswith('finger') for n in names]); ok&=w[:,fg].sum(1)<.5
    fs=[q for q in bfv if max(q)<NB and all(ok[k] for k in q)]; v,_,A=compact(V,W15,fs); bm=bmesh_from(v,A); n0=J('neck01____head'); 
    vs=[q for q in bm.verts if abs(q.co.x)<.13]; cutp(bm,n0+np.array([0,0,neckz]),neckn,vs); cutp(bm,(0,0,hem),(0,0,-1),[q for q in bm.verts if abs(q.co.x)<.27])
    for s in'LR':
        a_,b_=J(f'lowerarm02.{s}____head'),J(f'wrist.{s}____head'); d=b_-a_; cutp(bm,a_+d*sleeve,d/np.linalg.norm(d),[q for q in bm.verts if q.co.x*(1 if s=='L' else -1)>.27])
    bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=.0008); lone=[q for q in bm.verts if not q.link_faces]; bmesh.ops.delete(bm,geom=lone,context='VERTS')
    bv_=BVHTree.FromPolygons(V[:NB].tolist(),[list(map(int,q)) for q in bfv if max(q)<NB])
    for k in range(it):
        lap(bm,1,.5)
        for q in bm.verts:
            h=bv_.find_nearest(q.co); d=(q.co-h[0]).dot(h[1]); o=offs(q.co)
            if d<o: q.co=h[0]+h[1]*o
    return bm
def bodyw(v):
    _,ii=cKDTree(V[:NB]).query(v,k=4); w=WF[ii].mean(1); fi=[i for i,n in enumerate(names) if n.startswith(('head','jaw'))]; w[:,fi]=0; return w/np.maximum(w.sum(1,keepdims=True),1e-6)
if not NU:
    hipA=J('upperleg01.L____head')[2]; HEMC=hipA-.01; sh=J('upperarm01.L____head'); yc=.02
    def bo(c):
        ax=abs(c.x); t=min(1,max(0,(ax-.22)/.25)); return .014+.010*t if ax>.2 else .017
    bm=upper(bo,-.004,(0,-.62,1),.93,HEMC)
    # straight hang: below the chest the coat never narrows with the waist
    co=[q for q in bm.verts if abs(q.co.x)<.215 and q.co.z<sh[2]-.10]; NBIN=48; prof=np.zeros(NBIN)
    for q in sorted(co,key=lambda q:-q.co.z):
        a_=math.atan2(q.co.x,-(q.co.y-yc)); r_=math.hypot(q.co.x,q.co.y-yc); b_=int((a_+math.pi)/(2*math.pi)*NBIN)%NBIN; k=min(1,(sh[2]-.10-q.co.z)/.12); pr=max(prof[(b_-1)%NBIN],prof[b_],prof[(b_+1)%NBIN]); tgt=max(r_,pr*1.0); nr=r_+(tgt-r_)*k; prof[b_]=max(prof[b_],r_); q.co.x=math.sin(a_)*nr; q.co.y=yc-math.cos(a_)*nr
    lap(bm,6,.5,lambda q:not q.is_boundary)
    ring=[q for q in bm.verts if q.is_boundary and abs(q.co.z-HEMC)<.02 and abs(q.co.x)<.27]; ring.sort(key=lambda q:math.atan2(q.co.x,-(q.co.y-yc))); prev=ring
    for q in ring: q.co.z=HEMC
    for k in(1,2,3,4):
        new=[bm.verts.new((q.co.x*(1+.012*k),yc+(q.co.y-yc)*(1+.02*k),HEMC-.024*k)) for q in ring]; m_=len(ring)
        for i in range(m_): bm.faces.new((prev[i],new[i],new[(i+1)%m_],prev[(i+1)%m_]))
        prev=new
    zt=J('neck01____head')[2]; yn=J('neck01____head')[1]; HB=HEMC-.096; P1,P2=(.050,HB),(.062,zt+.02); dx_,dz_=P2[0]-P1[0],P2[1]-P1[1]; L_=math.hypot(dx_,dz_)
    for sg in(1,-1):
        fr=[q for q in bm.verts if q.co.y<yn+.01 and abs(q.co.x)<.17]; ge=fr+list({e for q in fr for e in q.link_edges})+list({f for q in fr for f in q.link_faces}); bmesh.ops.bisect_plane(bm,geom=ge,plane_co=(sg*P1[0],0,P1[1]),plane_no=(sg*dz_/L_,0,-dx_/L_),dist=1e-5)
    edge=lambda z:P1[0]+(z-P1[1])/dz_*dx_
    kill=[f for f in bm.faces if f.calc_center_median().y<yn+.005 and abs(f.calc_center_median().x)<edge(f.calc_center_median().z)-1e-4]; bmesh.ops.delete(bm,geom=kill,context='FACES'); bmesh.ops.delete(bm,geom=[q for q in bm.verts if not q.link_faces],context='VERTS'); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:])
    # lower the arms, then give the torso one clean straight-hanging profile and add the tailoring on top
    v,A=bm_out(bm); tor=np.abs(v[:,0])<.215; tor|=(np.abs(v[:,0])<.30)&(v[:,2]<sh[2]-.24); wf=bodyw(v); li=[i for i,n in enumerate(names) if n.startswith(('upperleg','lowerleg','pelvis'))]; wf[:,NI['root']]+=wf[:,li].sum(1); wf[:,li]=0; ai_=[i for i,n in enumerate(names) if n.startswith(('upperarm','lowerarm','wrist','finger','metacarpal'))]; lo_=np.nonzero(tor&(v[:,2]<sh[2]-.15))[0]; wf[lo_,NI['spine03']]+=wf[np.ix_(lo_,ai_)].sum(1); wf[np.ix_(lo_,ai_)]=0; w15=F15(wf); vp=pose(v,wf)+[0,0,LIFT]
    tor&=v[:,2]<sh[2]-.06; ZT=float(np.percentile(vp[tor][:,2],96)); y0=float(vp[tor][:,1].mean()); an=np.arctan2(vp[:,0],-(vp[:,1]-y0)); rr0=np.hypot(vp[:,0],vp[:,1]-y0); bn=np.linspace(-math.pi,math.pi,61); mid=tor&(vp[:,2]>R3['hips'][2]+.10)
    pr=np.array([np.percentile(rr0[mid&(np.abs(np.angle(np.exp(1j*(an-a_))))<.16)],88) if (mid&(np.abs(np.angle(np.exp(1j*(an-a_))))<.16)).any() else np.nan for a_ in bn]); ok=~np.isnan(pr); pr=np.interp(bn,bn[ok],pr[ok])
    for _ in range(3): pr[1:-1]=(pr[:-2]+2*pr[1:-1]+pr[2:])/4
    k=np.clip((ZT-vp[:,2])/.16,0,1)*tor; tgt=np.interp(an,bn,pr)*(1+.10*np.clip((R3['spine'][2]+.05-vp[:,2])/.25,0,1)); nr=rr0+(tgt-rr0)*k; hold=np.abs(vp[:,0])<.09; x0=vp[:,0].copy(); vp[:,0]=np.sin(an)*nr; vp[:,1]=y0-np.cos(an)*nr; fr_=(np.cos(an)>0)&hold&tor; vp[fr_,0]=x0[fr_]
    cn=R3['neck']; bz=BVHTree.FromPolygons(vp.tolist(),A); hz=R3['hips'][2]; mainA=A
    bd_=[q for q in bm.verts if q.is_boundary]; eg=np.array([[abs(vp[q.index,0]),vp[q.index,2]] for q in bd_ if vp[q.index,1]<y0 and abs(vp[q.index,0])<.10 and vp[q.index,2]<cn[2]+.02]); eg=eg[np.argsort(eg[:,1])]; edge=lambda z:float(np.interp(z,eg[:,1],eg[:,0]))
    def fy(x,z,o=.005):
        for q in(0,.008,-.008,.016,.03):
            h=bz.ray_cast(Vector((x+math.copysign(q,x),-1,z)),Vector((0,1,0)))
            if h[0] and h[0].y<y0: return h[0].y-o
        return -.12
    P_=[];A2=[]
    def ad(p,a_): o=sum(len(q) for q in P_); P_.append(np.asarray(p)); A2.extend([[z+o for z in q] for q in a_])
    zb=hz+.115; ztop=cn[2]-.028
    for sg in(1,-1):
        def lp(u,t):
            z=zb+(ztop-zb)*t; w_=.062*min(1,t/.68)**.9*(1 if t<.80 else .55 if t<.86 else .80); x=edge(z)-.004+w_*u; zz=z+.022*u*t; return (sg*x,fy(sg*x,zz,.005+.005*math.sin(u*math.pi)),zz)
        p,a_,_=grid(4,14,lp); ad(p,a_)
        def fl(u,t): x=.085+.085*u; z=hz+.030-.040*t; return (sg*x,fy(sg*x,z,.006),z)
        p,a_,_=grid(5,2,fl); ad(p,a_)
    def cl(u,t):
        a_=math.radians(-150+300*u); d=np.array([math.sin(a_),math.cos(a_)]); front=max(0,-d[1]); j=min(3,int(round(t*3))); r_=.066+[.0,.004,.020,.036][j]+.012*front; zz=cn[2]+[.0,.034,.031,.002][j]-front*.050; return np.array([d[0]*r_,cn[1]+.008+d[1]*r_*1.02,zz])
    p,a_,_=grid(30,3,cl); ad(p,a_)
    for z in(zb-.010,zb-.105):
        x0=edge(z)+.016; ad([(x0+.008*math.cos(q*math.pi/4),fy(x0,z,.007),z+.008*math.sin(q*math.pi/4)) for q in range(8)],[list(range(8))])
    lv=np.concatenate(P_); _,ii=cKDTree(vp).query(lv,k=3); lw=w15[ii].mean(1)
    def tail(p,w): t=np.clip((R3['legL'][2]+.02-p[:,2])/.10,0,1)*.7*(p[:,1]<y0)*np.clip(1-3*w[:,[bx[n] for n in('armL','foreL','armR','foreR')]].sum(1),0,1); ss=np.clip(p[:,0]/.12+.5,0,1); w=w*(1-t)[:,None]; w[:,bx['legL']]+=t*ss; w[:,bx['legR']]+=t*(1-ss); return w
    pass
    # white tee under it: only the part that can be seen
    x=Prox('outfit_male_casualsuit06'); x.p=x.p.copy(); q=x.p[:,1]<.03; x.p[q,1]+=.026*np.clip((np.abs(x.p[q,0])-.052)/.03,0,1); x.emit('inner','innertee','inner','top',420,sel=lambda q:all(abs(x.p[k][0])<.135 and x.p[k][1]<.03 for k in q))
    bt=BVHTree.FromPolygons(x.p.tolist(),[q for q in polysof(x.a)[0]])
    def chain(k):
        a_=math.pi*k/28; xx=.062*math.cos(a_); z=R3['neck'][2]-.028-.135*math.sin(a_)**1.0; h=bt.ray_cast(Vector((xx,-1,z)),Vector((0,1,0))); return np.array([xx,(h[0].y if h[0] else -.09)-.003,z])
    ch=np.array([chain(k) for k in range(29)]); p=np.concatenate([ch+[0,0,.0014],ch-[0,0,.0014]]); A=[[k,k+1,k+30,k+29] for k in range(28)]; m_=ch[14]; o=len(p); p=np.concatenate([p,[m_+[-.007,-.002,-.002],m_+[.007,-.002,-.002],m_+[.006,-.003,-.026],m_+[-.006,-.003,-.026]]]); A.append([o,o+1,o+2,o+3]); w=np.zeros((len(p),15),np.float32); w[:,bx['chest']]=1; emit('necklace',p,w,A,met(p,A),'plain','silver')
# ---- hats: cap and Vietnamese cone hat, sized on the skull
hc=np.array([0,HY+.030,EZ+.020]); C_=[]
def skull(d): h=bv.ray_cast(Vector(hc+d*.4),Vector(-d)); return np.linalg.norm(np.array(h[0])-hc) if h[0] else .1
EXTRA['hat']={}
def dome(name,add,lift):
    N1,N2=30,9; z0=.040 if not NU else .036
    def pt(u,t):
        a_=2*math.pi*u; lowz=z0*(math.cos(a_)*.5+.5)-.006*(1-(math.cos(a_)*.5+.5)); el0=math.atan2(lowz,.095); el=el0+(math.pi/2-el0)*t; d=np.array([math.sin(a_)*math.cos(el),-math.cos(a_)*math.cos(el),math.sin(el)]); return hc+d*(skull(d)+add+lift*math.sin(el))
    return grid(N1,N2,pt),pt
(cp,ca,cu),pt=dome('cap',.013,.010)
for _ in range(2):
    r_=cp.reshape(10,31,3); r_[1:-1]=(r_[:-2]+2*r_[1:-1]+r_[2:])/4; cp=r_.reshape(-1,3)
def brim(u,t): a_=(-1.12+2.24*u); q=np.array(pt((a_/(2*math.pi))%1,0)); d=np.array([math.sin(a_)*.45,-1.0,0]); e=.078*max(0,math.cos(a_*1.32))**.75; return q+d*e*t+np.array([0,-.001,-.016*t-.012*(1-math.cos(a_))*t])
bp,ba,_=grid(16,4,brim); n_=len(cp); top_=cp.reshape(10,31,3)[-1,0]-[0,0,.003]; btn=np.array([top_+[.009*math.cos(k*math.pi/3),.009*math.sin(k*math.pi/3),.002] for k in range(6)]+[top_+[0,0,.007]]); vv=np.concatenate([cp,bp,btn]); A=ca+[[k+n_ for k in q] for q in ba]; o=n_+len(bp); A+=[[o+k,o+(k+1)%6,o+6] for k in range(6)]; emit('cap',vv,head_w(len(vv)),A,met(vv,A,6),'plain','hat')
front=pt(0,0); back=pt(.5,0); EXTRA['hat']['cap']=[float(gc(front)[1]+.004),float((back[2]-front[2])/(back[1]-front[1])),float(gc(front)[2])]
tz=top_[2]+.050
def cone(u,t): a_=2*math.pi*u; r_=.205*(t**.97)+.002; return np.array([math.sin(a_)*r_,hc[1]-math.cos(a_)*r_,tz-.155*t-.01*(1-abs(2*t-1))*0])
p,A,U=grid(36,7,cone); emit('nonla',p,head_w(len(p)),A,U,'straw','hat'); EXTRA['hat']['nonla']=[float(tz-.100),0,0]
def specs():
    P_=[];A=[]
    def add(p,a_): o=sum(len(x) for x in P_); P_.append(np.array(p)); A.extend([[k+o for k in q] for q in a_])
    ey=HP['eye.L']; fy_=min(VP[i,1] for i in range(NB) if abs(VP[i,2]-EZ)<.004 and abs(abs(VP[i,0])-ey[0])<.006)-.016
    for s in(1,-1):
        c=np.array([s*(ey[0]+.002),fy_,EZ-.002]); ou=[c+[.0235*math.cos(k*math.pi/9),abs(c[0]+.0235*math.cos(k*math.pi/9))*.12,.0195*math.sin(k*math.pi/9)] for k in range(18)]; inn=[c+[.0205*math.cos(k*math.pi/9),abs(c[0]+.0205*math.cos(k*math.pi/9))*.12-.001,.0165*math.sin(k*math.pi/9)] for k in range(18)]; add(ou+inn,[[k,(k+1)%18,18+(k+1)%18,18+k] for k in range(18)])
        e=c+[s*.0235,.003,.004]; b_=np.array([s*.079,HY+.030,EZ+.004]); add([e,b_,b_-[0,0,.004],e-[0,0,.004]],[[0,1,2,3]])
    add([[-.011,fy_+.001,EZ+.004],[.011,fy_+.001,EZ+.004],[.011,fy_+.001,EZ+.0005],[-.011,fy_+.001,EZ+.0005]],[[0,1,2,3]]); return np.concatenate(P_),A
p,A=specs(); emit('glasses',p,head_w(len(p)),A,met(p,A),'plain','dark')
# ---- backpack (own piece, shown only when standing) and straps lying on the coat
pk_s=1 if not NU else .92
def rbox(c,h,n1,n2,pw=5.):
    def f(u,t):
        a_=2*math.pi*u; e=-math.pi/2+math.pi*t; s=lambda x,k:math.copysign(abs(x)**(2/k),x); return c+h*np.array([s(math.cos(e),pw)*s(math.cos(a_),pw),s(math.cos(e),pw)*s(math.sin(a_),pw),s(math.sin(e),pw)])
    return grid(n1,n2,f)
backy=.17 if not NU else .125; cz=R3['chest'][2]+.075; P_=[];A=[];U=[]
def addp(p,a_,uvf):
    o=sum(len(x) for x in P_); P_.append(p); A.extend([[k+o for k in q] for q in a_]); U.extend([[uvf(p[k]) for k in q] for q in a_])
ck=lambda p:((p[0]+p[1]*.9)*3.4,p[2]*3.4)
p,a_,_=rbox(np.array([0,backy+.075,cz]),np.array([.150,.072,.215])*pk_s,32,18,4.2); p[:,0]*=1-.16*np.clip((p[:,2]-cz)/.215,0,1)**2; addp(p,a_,ck); p,a_,_=rbox(np.array([0,backy+.155,cz-.088]),np.array([.118,.030,.098])*pk_s,24,12,4.5); addp(p,a_,ck)
def hd(u,t): a_=math.pi*u; return np.array([.040*math.cos(a_),backy+.055+(t-.5)*.022,cz+.205*pk_s+.038*math.sin(a_)])
p,a_,_=grid(10,1,hd); addp(p,a_,lambda q:(0.02,0.02))
for zz,wd in((cz-.005,.112),(cz+.135,.118)):
    p,a_,_=grid(12,1,lambda u,t:np.array([(-1+2*u)*wd,backy+(.188 if zz<cz else .149)-.012*abs(-1+2*u)**4,zz+(t-.5)*.007])); addp(p,a_,lambda q:(.02,.02))
pv=np.concatenate(P_); w=np.zeros((len(pv),15),np.float32); w[:,bx['chest']]=1; emit('backpack',pv,w,A,U,'check','bag',1900)
def straps(name,src):
    d=OUT[src]; sp=np.stack([-d['p'][:,0],d['p'][:,2],d['p'][:,1]],1); bs=BVHTree.FromPolygons(sp.tolist(),d['i'].tolist()); X0=R3['armL'][0]*(.66 if src=='blazer' else .56); c=np.array([0,.02,R3['armL'][2]-.10]); P_=[];A=[];
    for s in(1,-1):
        def f(u,t):
            a_=math.radians(-52+262*u); x_=s*(X0+(t-.5)*.038+(.026*max(0,(u-.7)/.3)+.012*max(0,(.25-u)/.25))); d_=np.array([0,math.cos(a_),math.sin(a_)]) if True else 0; o=np.array([x_,c[1],c[2]]); h=bs.ray_cast(Vector(o+d_*.5),Vector(-d_)); return np.array(h[0])+d_*(.021 if src=='blazer' else .017) if h[0] else o+d_*.12
        p,a_,_=grid(26,2,f); q=p.reshape(3,27,3)
        for _ in range(3): q[:,1:-1]=(q[:,:-2]+2*q[:,1:-1]+q[:,2:])/4
        o=sum(len(z) for z in P_); P_.append(q.reshape(-1,3)); A+=[[k+o for k in z] for z in a_]
    p=np.concatenate(P_); t=cKDTree(sp); _,ii=t.query(p,k=3); w=np.zeros((len(p),15),np.float32)
    for k in range(3):
        for j in range(4): np.add.at(w,(np.arange(len(p)),d['j'][ii[:,k],j]),d['w'][ii[:,k],j]/765)
    emit(name,p,w,A,met(p,A,6),'plain','strap')
if NU: exec(open('aodai.py').read())

m_=OUT['eyes']; f=m_['u'][:,0]>.5; f|=m_['u'][:,1]>.5; m_['p'][f]+=(m_['n'][f]*.0016).astype(np.float32)  # brows and lashes sit just above the skin
for n_ in('leather',): HIDE[n_]=HIDE[n_]&(bd.p[:,2]<.085)[bsrc]

b_=OUT['eyes']; k_=b_['u'][:,0]>.5; q_=b_['p'][k_]; ax_=np.abs(q_[:,0]); q_[:,1]+=((ax_.min()+ax_.max())/2-ax_)*.07+.002; b_['p'][k_]=q_  # relaxed, friendly brows
