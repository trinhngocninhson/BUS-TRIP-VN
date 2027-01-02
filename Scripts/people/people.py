"""Packs the two body moulds (nam, nu) and every garment layer into one GLB on the game's 15-bone rig, plus one texture sheet.
   usage: people.py <nam|nu>  → out/<sex>.npz ;  pack.py joins them."""
import sys, math, json; sys.path.insert(0,'.')
import numpy as np, bpy, bmesh, girl as g, mould as MO, pk
from mathutils import Vector
from mathutils.bvhtree import BVHTree
SEX=sys.argv[1]; NU=SEX=='nu'; bpy.ops.wm.read_factory_settings(use_empty=True)
P=MO.body(SEX); W_=MO.world(P); V=W_(P); NB=13380
BONES=['hips','spine','chest','neck','head','armL','foreL','armR','foreR','legL','shinL','footL','legR','shinR','footR']; bx={b:i for i,b in enumerate(BONES)}
names=[b['name'] for b in g.BM['bones']]; par={b['name']:b['parent'] for b in g.BM['bones']}; NI={n:i for i,n in enumerate(names)}; J=lambda n:V[g.BM['joints'][n]].mean(0)
def fold(n):
    while n:
        b,_,s=n.partition('.')
        for k,v in (('upperarm','arm'),('lowerarm','fore'),('wrist','fore'),('upperleg','leg'),('lowerleg','shin'),('foot','foot')):
            if b.startswith(k): return v+s
        if b in('root','spine05'): return 'hips'
        if b in('spine04','spine03'): return 'spine'
        if b in('spine02','spine01','clavicle','shoulder01'): return 'chest'
        if b.startswith('neck'): return 'neck'
        if b=='head': return 'head'
        n=par[n]
FO=np.array([bx[fold(n)] for n in names]); off=g.BA['wOff']; vi=np.repeat(np.arange(19158),np.diff(off).astype(int)); WF=np.zeros((19158,len(names)),np.float32); np.add.at(WF,(vi,g.BA['wBone']),g.BA['wVal']); WF/=np.maximum(WF.sum(1,keepdims=True),1e-6)
def F15(w): o=np.zeros((len(w),15),np.float32); [np.add.at(o,(slice(None),FO[i]),w[:,i]) for i in range(len(names)) if w[:,i].any()]; return o
# ---------- game rest pose: arms and legs straight down, fingers relaxed
def rot(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
def axr(ax,d): ax=ax/np.linalg.norm(ax); d=math.radians(d); K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); return np.eye(3)+math.sin(d)*K+(1-math.cos(d))*K@K
ROT={}
for s,q in (('L',1),('R',-1)):
    a,e,w=J(f'upperarm01.{s}____head'),J(f'lowerarm01.{s}____head'),J(f'wrist.{s}____head'); Ra=rot(e-a,np.array([q*.10,.03,-1])); ROT[f'upperarm01.{s}']=Ra
    Rf=rot(w-e,np.array([q*.03,-.07,-1])); ROT[f'lowerarm01.{s}']=Rf
    k=J(f'finger3-1.{s}____head'); Rw=rot(Rf@(k-w),np.array([-q*.02,-.10,-1]))@Rf; ROT[f'wrist.{s}']=Rw
    ax=J(f'finger5-1.{s}____head')-J(f'finger2-1.{s}____head'); d3=J(f'finger3-2.{s}____head')-J(f'finger3-1.{s}____head')
    for f in range(2,6):
        d=J(f'finger{f}-2.{s}____head')-J(f'finger{f}-1.{s}____head'); cl=rot(d,d3/np.linalg.norm(d3)+.12*(d/np.linalg.norm(d)-d3/np.linalg.norm(d3)))
        for k_ in(1,2,3): ROT[f'finger{f}-{k_}.{s}']=Rw@axr(ax,q*(14+12*k_))@cl
    d1=J(f'finger1-3.{s}____head')-J(f'finger1-1.{s}____head'); t=rot(d1,d1/np.linalg.norm(d1)*.55+d3/np.linalg.norm(d3)*.45)
    for k_ in(1,2,3): ROT[f'finger1-{k_}.{s}']=Rw@axr(ax,q*8)@t
    h,kn,an=J(f'upperleg01.{s}____head'),J(f'lowerleg01.{s}____head'),J(f'foot.{s}____head'); u=kn-h; u2=u.copy(); u2[0]=q*.004; ROT[f'upperleg01.{s}']=rot(u,u2); l=an-kn; l2=l.copy(); l2[0]=0; ROT[f'lowerleg01.{s}']=rot(l,l2); ROT[f'foot.{s}']=axr(np.array([0,0,1.]),-q*3)
G={};H={}
def dep(n): return 0 if not par[n] else 1+dep(par[n])
for n in sorted(names,key=dep):
    p=par[n]; h=J(n+'____head'); G[n]=ROT.get(n,G[p] if p else np.eye(3)); H[n]=h if not p else H[p]+G[p]@(h-J(p+'____head'))
GA=np.stack([G[n] for n in names]); TA=np.stack([H[n]-G[n]@J(n+'____head') for n in names])
def pose(v,w): return np.einsum('vb,bij,vj->vi',w,GA,v,optimize=True)+w@TA
VP=pose(V,WF[:len(V)]); LIFT=-VP[:NB,2].min(); VP[:,2]+=LIFT; HP={n:H[n]+[0,0,LIFT] for n in names}
rest={'hips':'root','spine':'spine04','chest':'spine02','neck':'neck01','head':'head'}
for s in'LR': rest.update({f'arm{s}':f'upperarm01.{s}',f'fore{s}':f'lowerarm01.{s}',f'leg{s}':f'upperleg01.{s}',f'shin{s}':f'lowerleg01.{s}',f'foot{s}':f'foot.{s}'})
R3={b:HP[n].copy() for b,n in rest.items()}; R3['hips']=np.array([0,R3['legL'][1],R3['legL'][2]+.03]); W15=F15(WF); gc=lambda v:np.stack([-v[...,0],v[...,2],v[...,1]],-1)
if __name__=="__main__" and "people" in sys.argv[0]: print(SEX,{b:gc(r).round(3).tolist() for b,r in R3.items()},'height',VP[:NB,2].max().round(3))
EZ=HP['eye.L'][2]; HY=HP['head'][1]; OUT={}; META={}
# ---------- mesh out: posed verts + 15 weights → (decimate) → triangles with split uvs and welded normals
def emit(name,v,w,polys,uvs,layer,slot,tris=None,flip=False):
    """polys: list of vertex loops; uvs: matching list of uv loops"""
    me=bpy.data.meshes.new('t'); me.from_pydata(np.asarray(v,float).tolist(),[],[list(map(int,p)) for p in polys]); ul=me.uv_layers.new(name='u'); ul.data.foreach_set('uv',np.concatenate([np.asarray(u,np.float32) for u in uvs]).ravel()); o=bpy.data.objects.new('t',me); bpy.context.scene.collection.objects.link(o)
    for b in range(15):
        ix=np.nonzero(w[:,b]>.003)[0]
        if len(ix):
            vg=o.vertex_groups.new(name=str(b)); [vg.add([int(i)],float(w[i,b]),'REPLACE') for i in ix]
    n=sum(len(p)-2 for p in polys)
    if tris and n>tris: d=o.modifiers.new('d','DECIMATE'); d.ratio=tris/n
    d=o.modifiers.new('t','TRIANGULATE'); ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=bpy.data.meshes.new_from_object(ev); nv=len(m.vertices); co=np.zeros(nv*3,np.float32); m.vertices.foreach_get('co',co); co=co.reshape(-1,3); ww=np.zeros((nv,15),np.float32); gn=[int(x.name) for x in o.vertex_groups]
    for i,q in enumerate(m.vertices):
        for e in q.groups: ww[i,gn[e.group]]=e.weight
    li=np.zeros(len(m.loops),np.int32); m.loops.foreach_get('vertex_index',li); lu=np.zeros(len(m.loops)*2,np.float32); m.uv_layers[0].data.foreach_get('uv',lu); lu=lu.reshape(-1,2); bpy.data.objects.remove(o)
    T=li.reshape(-1,3); fn=np.cross(co[T[:,1]]-co[T[:,0]],co[T[:,2]]-co[T[:,0]]); _,wid=np.unique((co*2e4).round().astype(np.int64),axis=0,return_inverse=True); wid=wid.ravel(); N=np.zeros((wid.max()+1,3)); [np.add.at(N,wid[T[:,k]],fn) for k in range(3)]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12)
    key=np.concatenate([li[:,None],(lu*8192).round().astype(int)],1); _,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); s=li[fi]
    idx=np.argsort(-ww[s],1)[:,:4]; wt=np.take_along_axis(ww[s],idx,1); wt/=np.maximum(wt.sum(1,keepdims=True),1e-6); q=(wt*255).round().astype(int); q[:,0]+=255-q.sum(1)
    OUT[name]=dict(p=gc(co[s]).astype(np.float32),n=gc(N[wid[s]]).astype(np.float32),u=lu[fi],j=idx.astype(np.uint8),w=q.astype(np.uint8),i=inv.reshape(-1,3)[:,::1].astype(np.uint16)); META[name]=dict(layer=layer,slot=slot); print(name,len(fi),'v',len(T),'t'); return OUT[name]
CUTZ=R3['hips'][2]+.03
def polysof(a,sel=None):
    fv,o=g.faces(a); uv=a['uvs'].reshape(-1,2); A,B=[],[]
    for i in range(len(o)-1):
        q=[int(x) for x in fv[o[i]:o[i+1]]]; u=[int(x) for x in a['faceUVs'][o[i]:o[i+1]]]
        if len(q)==4 and q[3]==q[0]: q,u=q[:3],u[:3]
        if len(set(q))<3 or (sel is not None and not sel(q)): continue
        A.append(q); B.append(uv[u])
    return A,B
def compact(v,w,A): used=np.unique(np.concatenate([np.array(q) for q in A])); mp=-np.ones(len(v),int); mp[used]=range(len(used)); return v[used],w[used],[[mp[x] for x in q] for q in A]
class Prox:
    def __init__(s,f):
        s.m,s.a=pk.load(f'proxies/{f}.pack'); s.v=W_(g.fit((s.m,s.a),P)); R=s.a['refs'].reshape(-1,3); s.R=R; w=s.a['weights'].reshape(-1,3); W=np.clip((WF[R]*w[...,None]).sum(1),0,None); s.wf=W/np.maximum(W.sum(1,keepdims=True),1e-6); s.w=F15(s.wf); s.p=pose(s.v,s.wf)+[0,0,LIFT]; s.dele=s.a.get('deleteVerts',np.zeros(0,int)).astype(int)
        s.jk=f.endswith('male_casualsuit05'); uu=s.a['uvs'].reshape(-1,2); s.uvt=lambda u:(lambda c:c[0]<.6 and c[1]<.44)(uu[np.asarray(u,int)].mean(0))
        # connected parts
        fv,o=g.faces(s.a); fu=s.a['faceUVs']; r=np.arange(len(s.a['uvs'])//2); PV=[(fv[o[i]:o[i+1]],fu[o[i]:o[i+1]]) for i in range(len(o)-1)]; A=[[int(k) for k in u] for _,u in PV]
        def f_(x):
            while r[x]!=x: r[x]=r[r[x]]; x=r[x]
            return x
        for q in A:
            for x in q[1:]: r[f_(x)]=f_(q[0])
        zz={}
        for q,u in PV: zz.setdefault(f_(int(u[0])),[]).append(s.p[q.astype(int),2].mean())
        cz={c:np.mean(z) for c,z in zz.items()}; s.top={tuple(int(k) for k in q):(not(s.uvt(u)) if s.jk else cz[f_(int(u[0]))]>CUTZ) for q,u in PV}
    def istop(s,q): return s.top.get(tuple(q),s.top.get((*q,q[0]),True))
    def emit(s,name,layer,slot,part=None,tris=None,sel=None,w=None,push=0):
        ok=(lambda q:True) if part is None else (lambda q:s.istop(q)==(part=='top'))
        A,U=polysof(s.a,lambda q:ok(q) and (sel is None or sel(q))); v,ww,A=compact(s.p,s.w if w is None else w,A); return emit(name,v,ww,A,U,layer,slot,tris)
# ---------- body mould (low-poly, same skin layout)
bd=Prox('body_female1605' if NU else 'body_male1591'); HR=None
A,U=polysof(bd.a); inhead=[u[:,0].min()>.6 and u[:,1].min()>.14 for u in U]
hu=np.concatenate([u for u,h in zip(U,inhead) if h]); lo,hi=hu.min(0),hu.max(0); print('head uv',lo,hi); headrect=[float(x) for x in (*lo,*hi)]
b=emit('skin',bd.p,bd.w,A,U,'skin','skin'); BC=b['p']; # body vertex → proxy vertex, for hide masks
from scipy.spatial import cKDTree
_,bsrc=cKDTree(gc(bd.p)).query(BC); isd=np.zeros(19158,bool)
def hide_del(d,zlo=-9,zhi=9,arms=True):
    m=np.zeros(19158,bool); m[d]=True; h=m[bd.R].all(1)&(bd.p[:,2]>zlo)&(bd.p[:,2]<zhi); return h[bsrc]
def hide_fn(f): return np.array([f(i) for i in range(len(bd.p))])[bsrc]
HIDE={}
# ---------- face kit: eyes, brows, lashes share one layer
FK=[('eyes_low-poly',(0,0,.5)),('eyebrows_eyebrow001',(.5,0,.5)),('eyelashes_eyelashes01',(0,.5,.5))]
vs,ws,As,Us,n0=[],[],[],[],0
for f,(ox,oy,sc) in FK:
    x=Prox(f); a_,u_=polysof(x.a); vs.append(x.p); w=np.zeros((len(x.p),15),np.float32); w[:,bx['head']]=1; ws.append(w); As+=[[k+n0 for k in q] for q in a_]; Us+=[u*sc*.98+[ox+.005,oy+.005] for u in u_]; n0+=len(x.p)
emit('eyes',np.concatenate(vs),np.concatenate(ws),As,Us,'eyes','eyes')
bv=BVHTree.FromPolygons(bd.p.tolist(),[list(map(int,q)) for q in polysof(bd.a)[0]])
def head_w(n): w=np.zeros((n,15),np.float32); w[:,bx['head']]=1; return w
def grid(nu_,nv_,f,close=False):
    pts=[f(i/nu_,j/nv_) for j in range(nv_+1) for i in range(nu_+1)]; A=[];U=[]
    for j in range(nv_):
        for i in range(nu_): a_=j*(nu_+1)+i; q=[a_,a_+1,a_+nu_+2,a_+nu_+1]; A.append(q); U.append([(( k%(nu_+1))/nu_,(k//(nu_+1))/nv_) for k in q])
    return np.array(pts,float),A,U
# viewer photo surface: the face's own relief, softened, seen straight from the front
RX,RZ=(.068,.094) if NU else (.072,.098); FZ=EZ-.024; nx,nz=18,22; Y=np.zeros((nz+1,nx+1)); X=np.linspace(-RX,RX,nx+1); Zs=np.linspace(-RZ,RZ,nz+1)
for j,z in enumerate(Zs):
    for i,x in enumerate(X): h=bv.ray_cast(Vector((x,-1,FZ+z)),Vector((0,1,0))); Y[j,i]=h[0].y if h[0] and h[0].y<HY+.02 else np.nan
for _ in range(60):
    m=np.isnan(Y); 
    if not m.any(): break
    pd=np.pad(Y,1,constant_values=np.nan); nb=np.stack([pd[1:-1,:-2],pd[1:-1,2:],pd[:-2,1:-1],pd[2:,1:-1]]); 
    with np.errstate(all='ignore'): av=np.nanmean(nb,0)
    Y[m]=av[m]+.006
Y0=Y.copy()
for _ in range(5): pd=np.pad(Y,1,mode='edge'); Y=.5*Y+.125*(pd[1:-1,:-2]+pd[1:-1,2:]+pd[:-2,1:-1]+pd[2:,1:-1])
Y=np.minimum(Y,Y0*.6+Y*.4)-.0025
pts=np.array([[X[i],Y[j,i],FZ+Zs[j]] for j in range(nz+1) for i in range(nx+1)]); A=[];U=[]
for j in range(nz):
    for i in range(nx):
        c=((i+.5)/nx*2-1)**2+((j+.5)/nz*2-1)**2
        if c>1.12: continue
        a_=j*(nx+1)+i; q=[a_,a_+1,a_+nx+2,a_+nx+1]; A.append(q); U.append([((k%(nx+1))/nx,(k//(nx+1))/nz) for k in q])
v,w,A=compact(pts,head_w(len(pts)),A); emit('face',v,w,A,U,'','photo')
# ---------- ready-made garments (CC0), fitted to this mould
def top(name,f,layer,slot,tris,hem=True,full=False,part='top',**k):
    x=Prox(f); x.emit(name,layer,slot,None if full else part,tris,**k); HIDE[name]=hide_del(x.dele,CUTZ-.03 if not full else -9); return x
def bottom(name,f,layer,slot,tris):
    x=Prox(f); x.emit(name,layer,slot,'bot',tris); HIDE[name]=hide_del(x.dele,-9,CUTZ+.05); return x
top('shirt','outfit_male_casualsuit01','shirt','top',2600)
def panelw(v,soft=.09,hipz=None):
    hz=hipz or R3['legL'][2]; kz=R3['shinL'][2]; w=np.zeros((len(v),15),np.float32); ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1)); L=ss(v[:,0]/(2*soft)+.5); a_=ss((hz+.04-v[:,2])/.16); k=ss((kz+.09-v[:,2])/.18)*.92
    w[:,0]=1-a_
    for s,c in(('L',L),('R',1-L)): w[:,bx['leg'+s]]=a_*c*(1-k); w[:,bx['shin'+s]]=a_*c*k
    return w
def skirtw(x):
    w=x.w.copy(); m=np.clip((R3['legL'][2]+.02-x.p[:,2])/.08,0,1)[:,None]; return w*(1-m)+panelw(x.p)*m
for nm,f,t in(('leather','shoes_shoes04',1100),):
    x=Prox(f); x.emit(nm,nm,'shoe',None,t); HIDE[nm]=hide_del(x.dele)
HA=[('long','hair_culturalibre_hair_01',4200),('straight','hair_long01',3000),('bob','hair_bob02',2200),('bangs','hair_toigo_blunt_bob_with_bangs',2800),('blunt','hair_toigo_blunt_bob',2400),('ponytail','hair_ponytail01',2600),('bun','hair_rehmanpolanski_hair_bun_brown',2400)] if NU else [('undercut','hair_culturalibre_hair_02',2400),('tousled','hair_culturalibre_hair_05',3200),('short1','hair_short01',2400),('short2','hair_short02',2200),('slick','hair_short04',1000)]
NK=R3['neck'][2]
for nm,f,t in HA:
    x=Prox(f); w=head_w(len(x.p)); z=x.p[:,2]; k=np.clip((NK+.05-z)/.12,0,1)[:,None]**1.0; w=w*(1-k); w[:,bx['neck']]+=k[:,0]*.35; w[:,bx['chest']]+=k[:,0]*.65; x.emit('h_'+nm,'h_'+nm,'hair',None,t,w=w)
exec(open('custom.py').read())
# ---- garments cut and draped by pants.py / tops.py / dress.py / acc.py
import glob,pickle
for f in sorted(glob.glob(f'gar/{SEX}_*.pkl')):
    for q in pickle.load(open(f,'rb')):
        sw=q['layer'].startswith('SW'); U=q['U']
        if q['layer'].startswith('SW:'): i=dict(white=0,gold=3)[q['layer'][3:]]; U=[[((i+.5)/16,.42)]*len(u) for u in U]
        slot=q['slot']; emit(q['name'],q['v'],q['w'],q['A'],U,'sw' if sw else f"{SEX}:{q['layer']}",slot,q['tris']); META[q['name']].update({k:q[k] for k in('only','lift','pivot','heel') if k in q})
        if 'hat' in q: EXTRA['hat'][q['name']]=q['hat']
        if q['hide'] is not None: m=np.zeros(19158,bool); m[:NB]=q['hide']; HIDE[q['name']]=m[bd.R].all(1)[bsrc]
straps('strap_tee','tee2')
if not NU: straps('strap_blazer','blazer')
np.savez_compressed(f'out/{SEX}.npz',**{f'{k}|{a}':x for k,d in OUT.items() for a,x in d.items()},**{f'HIDE|{k}':x for k,x in HIDE.items()})
json.dump(dict(rest={b:gc(r).tolist() for b,r in R3.items()},parts=META,headrect=headrect,height=float(VP[:NB,2].max()),extra=EXTRA),open(f'out/{SEX}.json','w'))
