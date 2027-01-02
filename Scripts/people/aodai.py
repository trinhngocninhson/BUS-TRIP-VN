# áo dài from stage 1 (draped in Blender), brought to the game pose
with bpy.data.libraries.load(g.HERE+'/stage1.blend') as (a_,b_): b_.objects=['aodai','quan']
for o,nm in zip(b_.objects,('aodai','aoquan')):
    me=o.data; v=np.array([q.co for q in me.vertices]); A=[list(p.vertices) for p in me.polygons]; ul=me.uv_layers['UVMap'].data; U=[[tuple(ul[k].uv) for k in p.loop_indices] for p in me.polygons]
    Zs=np.load('stage1.npz'); wz=float(Zs['waist']); wf=bodyw(v); arm_=np.abs(v[:,0])>.26; low=(v[:,2]<wz+.02)&~arm_; k=np.clip((wz+.02-v[:,2])/.08,0,1)*low; armi=[i for i,n in enumerate(names) if n.startswith(('upperarm','lowerarm','wrist','finger'))]; sm=low&(k>0); wf[np.ix_(low,armi)]=0; wf/=np.maximum(wf.sum(1,keepdims=True),1e-6); wf*=(1-k)[:,None]; wf[:,NI['root']]+=k; vp=pose(v,wf)+[0,0,LIFT]; w=F15(wf)
    if nm=='aodai': # soft waist: the panels may only widen gradually below the waist line
        bo=~arm_; WZ=1.045; c0=vp[bo&(np.abs(vp[:,2]-WZ)<.02)][:,:2].mean(0); an=np.arctan2(vp[:,0]-c0[0],-(vp[:,1]-c0[1])); rr0=np.hypot(vp[:,0]-c0[0],vp[:,1]-c0[1]); m0=bo&(np.abs(vp[:,2]-WZ)<.012); bn=np.linspace(-math.pi,math.pi,37); pr=np.array([np.median(rr0[m0&(np.abs(np.angle(np.exp(1j*(an-a_))))<.2)]) for a_ in bn]); lim=np.interp(an,bn,pr)+.36*(WZ-vp[:,2])+.001; q=bo&(vp[:,2]<WZ)&(rr0>lim); f=np.where(q,lim/np.maximum(rr0,1e-6),1); vp[:,0]=c0[0]+(vp[:,0]-c0[0])*f; vp[:,1]=c0[1]+(vp[:,1]-c0[1])*f
    leg=[bx[b] for b in('legL','legR','shinL','shinR','footL','footR')]; w[:,0]+=w[:,leg].sum(1); w[:,leg]=0
    kk=np.clip((R3['hips'][2]+.02-vp[:,2])/.10,0,1)[:,None]*(~arm_)[:,None]; w=w*(1-kk)+panelw(vp,.075 if nm=='aodai' else .02)*kk
    emit(nm,vp,w,A,U,'jac' if nm=='aodai' else 'plain','full' if nm=='aodai' else 'bot',5200 if nm=='aodai' else 1300)
HIDE['aodai']=hide_fn(lambda i:bd.w[i][[bx[b] for b in('spine','chest','hips','armL','armR','legL','legR','shinL','shinR')]].sum()>.5 and .09<bd.p[i,2]<R3['neck'][2]+.02 or (bd.w[i][[bx['foreL'],bx['foreR']]].sum()>.5 and bd.p[i,2]>HP['wrist.L'][2]+.125))
HIDE['aoquan']=hide_fn(lambda i:.07<bd.p[i,2]<CUTZ-.05 and bd.w[i][[bx[b] for b in('foreL','foreR','armL','armR')]].sum()<.2)
d=OUT['aodai']; sp=np.stack([-d['p'][:,0],d['p'][:,2],d['p'][:,1]],1); bs=BVHTree.FromPolygons(sp.tolist(),d['i'].tolist()); SZ=R3['chest'][2]+.175; R_=.056; pts=[(0,0)]
def onb(x,z): h=bs.ray_cast(Vector((x,-1,z)),Vector((0,1,0))); return [x,h[0].y-.0022,z]
ot=[(R_*(1 if k%2==0 else .382)*math.sin(k*math.pi/5),R_*(1 if k%2==0 else .382)*math.cos(k*math.pi/5)) for k in range(10)]; rings=[[onb(x*f,SZ+z*f) for x,z in ot] for f in(.33,.66,1.)]; p=np.array([onb(0,SZ)]+[q for r_ in rings for q in r_]); A=[[0,1+k,1+(k+1)%10] for k in range(10)]
for r_ in range(2): A+=[[1+r_*10+k,11+r_*10+k,11+r_*10+(k+1)%10,1+r_*10+(k+1)%10] for k in range(10)]
w=np.zeros((len(p),15),np.float32); w[:,bx['chest']]=1; emit('star',p,w,A,met(p,A),'plain','star')
hl=Prox('hair_culturalibre_hair_01'); bh=BVHTree.FromPolygons(hl.p.tolist(),[q for q in polysof(hl.a)[0]]); hc2=hc+[0,.004,-.02]; TL=np.array([0,-.10,1.]); TL/=np.linalg.norm(TL); K=30; rr=[]
for i in range(K+1): a_=math.radians(-98+196*i/K); dv=np.array([math.sin(a_),0,0])+TL*math.cos(a_); h=bh.ray_cast(Vector(hc2+dv*.3),Vector(-dv)); rr.append((dv,(np.array(h[0])-hc2)@dv if h[0] else .10))
q=np.array([x[1] for x in rr]); 
for _ in range(4): q[1:-1]=(q[:-2]+2*q[1:-1]+q[2:])/4
def bnd(u,t): i=int(round(u*K)); dv=rr[i][0]; e=min(1,min(i,K-i)/5+.3); b_=2*math.pi*t; return hc2+dv*(q[i]+math.sin(b_)*.008*e+.001)+np.array([0,1,0])*math.cos(b_)*.016*e
p,A,_=grid(K,10,bnd); emit('band',p,head_w(len(p)),A,met(p,A),'plain','band')
