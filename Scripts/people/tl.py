# tailoring helpers: grids, cloth drape, shading → texture. Runs on top of the rig part of people.py
import time
exec(open('people.py').read().split('# ---------- body mould')[0])
from scipy.spatial import cKDTree
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator
from PIL import Image, ImageFilter, ImageDraw
T0=time.time(); RNG=np.random.default_rng(7); PX=512
bfv=g.BA['faceVerts'].reshape(-1,4); bfv=bfv[bfv.max(1)<NB]
ARM=W15[:NB][:,[bx[b] for b in('armL','armR','foreL','foreR')]].sum(1)
HEADW=W15[:NB][:,[bx['head']]].sum(1)
tf=bfv[(ARM[bfv]<.55).all(1)]; TOR=BVHTree.FromPolygons(VP[:NB].tolist(),tf.tolist()); ti=np.unique(tf)
WT=W15[:NB].copy(); WT[:,[bx[b] for b in('armL','armR','foreL','foreR','neck','head')]]=0; WT/=np.maximum(WT.sum(1,keepdims=True),1e-6)
CR=float(min(VP[i,2] for i in ti if abs(VP[i,0])<.006 and VP[i,2]>R3['shinL'][2]+.2 and abs(VP[i,1]-R3['legL'][1])<.05)) ; YL=R3['legL'][1]
def torso_ring(z,n=72,off=0.,yc=None):
    """horizontal convex outline of the torso at height z: radius per angle (0 = front, + = character's left)"""
    yc=R3['spine'][1] if yc is None else yc; c=Vector((0,yc,z)); a=np.linspace(0,2*math.pi,n,endpoint=False); r=np.zeros(n)
    for k,t in enumerate(a):
        d=Vector((math.sin(t),-math.cos(t),0)); h=TOR.ray_cast(c+d*.6,-d,.6); r[k]=.6-h[3] if h[0] else np.nan
    ok=~np.isnan(r); r=np.interp(a,a[ok],r[ok],period=2*math.pi) if ok.sum()>4 else np.full(n,.12)
    p=np.stack([np.sin(a)*r,-np.cos(a)*r],1)
    from scipy.spatial import ConvexHull
    h=p[ConvexHull(p).vertices]; m=np.full(n,1e9)  # support line distance along each ray
    for i in range(len(h)):
        q0,q1=h[i],h[(i+1)%len(h)]; e=q1-q0; nn=np.array([e[1],-e[0]]); nn/=np.linalg.norm(nn)+1e-12; dd=nn@q0; den=np.sin(a)*nn[0]-np.cos(a)*nn[1]; t=np.where(den>1e-5,dd/np.maximum(den,1e-5),1e9); m=np.minimum(m,t)
    return m+off,yc
def gridp(P,wrap=True):
    """P[rows][cols] → verts, quads, uv in 0..1 (wrap closes the last column)"""
    R,C=P.shape[:2]; v=P.reshape(-1,3); A=[];U=[]
    for i in range(R-1):
        for j in range(C if wrap else C-1):
            k=(j+1)%C; A.append([i*C+j,i*C+k,(i+1)*C+k,(i+1)*C+j]); cu=C if wrap else C-1; U.append([(j/cu,i/(R-1)),((j+1)/cu,i/(R-1)),((j+1)/cu,(i+1)/(R-1)),(j/cu,(i+1)/(R-1))])
    return v,A,U
def cloth(v,A,pin=None,col='body',F=36,grow=0.,stiff=15,bend=.05,mass=.2,selfc=False,start=None,damp=1.,q=5,gap=.004,extra=None):
    sc=bpy.context.scene; sc.gravity=(0,0,-9.8)
    def ob(n,vv,ff): me=bpy.data.meshes.new(n); me.from_pydata(np.asarray(vv,float).tolist(),[],[list(map(int,x)) for x in ff]); o=bpy.data.objects.new(n,me); sc.collection.objects.link(o); return o
    cs=[]
    if start is not None: # body starts wide-armed and lowers the arms
        c=ob('col',start,bfv); c.shape_key_add(name='a'); k=c.shape_key_add(name='b'); k.data.foreach_set('co',VP[:NB].astype(np.float32).ravel()); k.value=0; k.keyframe_insert('value',frame=3); k.value=1; k.keyframe_insert('value',frame=int(F*.62)); cs.append(c)
    elif col=='A': cs.append(ob('col',V[:NB]+[0,0,LIFT],bfv))
    elif col=='AA': cs.append(ob('col',VA,bfv))
    elif col=='body': cs.append(ob('col',VP[:NB],bfv))
    elif col=='legs': cs.append(ob('col',VP[:NB],tf))
    cs.append(ob('floor',[(-1,-1,-.004),(1,-1,-.004),(1,1,-.004),(-1,1,-.004)],[[0,1,2,3]]))
    for e in extra or []: cs.append(ob('ex',*e))
    for c in cs: m=c.modifiers.new('c','COLLISION'); c.collision.thickness_outer=gap; c.collision.cloth_friction=8; c.collision.use_culling=False
    o=ob('cl',v,A); vg=o.vertex_groups.new(name='PIN')
    if pin is not None: [vg.add([int(i)],float(pin[i]),'REPLACE') for i in np.nonzero(pin>.001)[0]]
    cl=o.modifiers.new('C','CLOTH'); s=cl.settings; s.quality=q; s.mass=mass; s.tension_stiffness=s.compression_stiffness=stiff; s.shear_stiffness=stiff*.35; s.bending_stiffness=bend; s.air_damping=damp; s.tension_damping=s.compression_damping=8; s.shear_damping=5
    if pin is not None: s.vertex_group_mass='PIN'; s.pin_stiffness=1
    s.shrink_min=-grow; cc=cl.collision_settings; cc.distance_min=gap; cc.collision_quality=3; cc.use_self_collision=selfc; cc.self_distance_min=.004; cl.point_cache.frame_start=1; cl.point_cache.frame_end=F
    for f in range(1,F+1): sc.frame_set(f)
    ev=o.evaluated_get(bpy.context.evaluated_depsgraph_get()); m=ev.to_mesh(); r=np.zeros(len(m.vertices)*3,np.float32); m.vertices.foreach_get('co',r); r=r.reshape(-1,3).astype(float); sc.frame_set(1)
    for x in cs+[o]: bpy.data.objects.remove(x)
    bad=~np.isfinite(r).all(1)|(np.abs(r)>3).any(1); r[bad]=v[bad]; print('  cloth',len(v),'moved',np.abs(r-v).max().round(3),'t',round(time.time()-T0,1)); return r
def tris_(A): return np.array([t for q in A for t in([q[0],q[1],q[2]],[q[0],q[2],q[3]] if len(q)==4 else [q[0],q[1],q[2]])])
def normals(v,A): T=tris_(A); f=np.cross(v[T[:,1]]-v[T[:,0]],v[T[:,2]]-v[T[:,0]]); n=np.zeros_like(v); [np.add.at(n,T[:,k],f) for k in range(3)]; return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def smooth(v,A,it=2,f=.5,keep=None):
    T=tris_(A); a=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); a=np.concatenate([a,a[:,::-1]]); c=np.bincount(a[:,0],minlength=len(v)); v=v.copy()
    for _ in range(it):
        s=np.zeros_like(v); np.add.at(s,a[:,0],v[a[:,1]]); w=v+(s/np.maximum(c,1)[:,None]-v)*f; v=w if keep is None else np.where(keep[:,None],v,w)
    return v
def shade(v,A,body=True,rays=28,dist=.16,cav=9.,sm=1,others=()):
    """soft occlusion + fold relief per vertex, ~1 = open cloth"""
    n=normals(v,A); o=v.mean(0)
    P=v.tolist(); F_=[list(map(int,q)) for q in A]
    if body: k=len(P); P+=VP[:NB].tolist(); F_+=[[a+k for a in q] for q in tf.tolist()]
    for (vv,ff) in others: k=len(P); P+=vv.tolist(); F_+=[[a+k for a in q] for q in ff]
    B=BVHTree.FromPolygons(P,F_); r=np.random.default_rng(1).normal(size=(rays,3)); r/=np.linalg.norm(r,axis=1,keepdims=True); ao=np.zeros(len(v))
    for i in range(len(v)):
        q=Vector(v[i]+n[i]*.003); s=0; wt=0
        for d in r:
            c=d@n[i]; d2=d if c>0 else -d; c=abs(c); up=.75+.25*d2[2]; h=B.ray_cast(q,Vector(d2),dist); wt+=c*up; s+=c*up*(1 if h[0] is None else (h[3]/dist)**.6*.7)
        ao[i]=s/wt
    T=tris_(A); a=np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]); a=np.concatenate([a,a[:,::-1]]); c=np.bincount(a[:,0],minlength=len(v)); s=np.zeros_like(v); np.add.at(s,a[:,0],v[a[:,1]]); L=s/np.maximum(c,1)[:,None]-v; el=np.linalg.norm(v[a[:,0]]-v[a[:,1]],axis=1).mean(); cv=np.einsum('ij,ij->i',L,n)/el
    f=ao*np.clip(1-cv*cav*.35,.72,1.18)
    for _ in range(sm): s=np.zeros(len(v)); np.add.at(s,a[:,0],f[a[:,1]]); f=.5*f+.5*s/np.maximum(c,1)
    return f
def up(G_,w,h): return np.asarray(Image.fromarray(np.asarray(G_,np.float32)).resize((w,h),Image.BICUBIC),float)
def noise(h,w,cell,seed=0,oct=1):
    r=np.random.default_rng(seed); o=np.zeros((h,w)); amp=1
    for k in range(oct): c=max(2,int(cell/2**k)); o+=amp*up(r.random((h//c+3,w//c+3)),w,h); amp*=.5
    return (o-o.min())/(o.max()-o.min()+1e-9)
# ---- fabrics: arrays (h,w,3) 0..1, neutral when they are meant to be tinted
def rgb(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in(0,2,4)])/255
def flat(h,w,c='#ffffff',n=.03,seed=1): return np.clip(rgb(c)*(1+(np.random.default_rng(seed).normal(0,n,(h,w,1)))),0,1)
def denim(h,w,c='#ffffff',wash=None,lo=.72,seed=2):
    y,x=np.mgrid[0:h,0:w]; r=np.random.default_rng(seed); t=1+.05*np.sin((x+y)*math.pi/2)+r.normal(0,.055,(h,w))+.05*(up(r.random((8,w)),w,h)-.5); k=lo*t
    if wash is not None: k=k+(1-lo)*wash
    return np.clip(rgb(c)*k[...,None],0,1)
def knit(h,w,c,per=5,seed=3): y,x=np.mgrid[0:h,0:w]; k=.90+.10*np.cos(x*2*math.pi/per)+.03*np.sin(y*math.pi/1.5+x*.8)+np.random.default_rng(seed).normal(0,.02,(h,w)); return np.clip(rgb(c)*k[...,None],0,1)
def line(I,pts,c,w=1,wrap=False): im=Image.fromarray((np.clip(I,0,1)*255).astype(np.uint8)); d=ImageDraw.Draw(im); d.line([tuple(p) for p in pts],fill=tuple(int(q*255) for q in(rgb(c) if isinstance(c,str) else c)),width=w); return np.asarray(im)/255.
class Atlas:
    def __init__(s): s.a=np.ones((PX,PX,4)); s.a[...,:3]=.8
    def put(s,rect,img,alpha=None): # rect in px x0,y0,x1,y1 with y up in uv; img row 0 = v 0
        x0,y0,x1,y1=rect; s.a[y0:y1,x0:x1,:3]=np.clip(img,0,1); s.a[y0:y1,x0:x1,3]=1 if alpha is None else alpha
    def image(s): return Image.fromarray((s.a[::-1]*255).astype(np.uint8),'RGBA') # v up
def uvr(U,rect,pad=1.5): x0,y0,x1,y1=rect; x0+=pad;y0+=pad;x1-=pad;y1-=pad; return [[((x0+u*(x1-x0))/PX,(y0+t*(y1-y0))/PX) for u,t in q] for q in U]
def nearw(v,src=None,k=4,W=None):
    W=WT if W is None else W; ii=ti if src is None else src; d,j=cKDTree(VP[ii]).query(v,k=k); w=(W[ii[j]]*(1/(d+.004))[...,None]).sum(1); return w/np.maximum(w.sum(1,keepdims=True),1e-6)
exec('def panelw'+open('people.py').read().split('def panelw')[1].split('def skirtw')[0])
PIECES=[]
def piece(name,v,w,A,U,tris,layer=None,slot='top',img=None,hide=None,**kw): PIECES.append(dict(name=name,v=np.asarray(v,np.float32),w=np.asarray(w,np.float32),A=A,U=U,tris=tris,layer=layer or name,slot=slot,hide=hide,**kw)); (img.save(f'gar/{SEX}_{layer or name}.png') if img is not None else None)
def save(tag): import pickle; pickle.dump(PIECES,open(f'gar/{SEX}_{tag}.pkl','wb')); print(SEX,tag,'saved',[(p['name'],len(p['A'])) for p in PIECES],round(time.time()-T0,1),'s')
def bodymask(f): return np.array([bool(f(i)) for i in range(NB)])
