import json, struct, base64, numpy as np, os
from PIL import Image, ImageFilter
import sys; sys.path.insert(0,'.'); import pk
T=pk.A+'textures/'; D='../../Game/assets/'; N=512
J={s:json.load(open(f'out/{s}.json')) for s in('nam','nu')}; Z={s:np.load(f'out/{s}.npz') for s in J}; R={s:J[s]['headrect'] for s in J}
def im(p,z=1024): i=Image.open(T+p).convert('RGBA'); return i if i.width==z or 'skin' in p else i.resize((z,z),Image.LANCZOS)
def rs(i): return i.resize((N,N),Image.LANCZOS)
def head(s,p): x0,y0,x1,y1=R[s]; i=im(p); W=i.width; return i.crop((int(x0*W),int((1-y1)*W),int(x1*W),int((1-y0)*W)))
def grey(i,mean=None,floor=0):
    a=np.asarray(i).astype(np.float32); l=a[...,:3]@[.3,.59,.11]; m=a[...,3]>40
    if mean: l=l*(mean/max(1,l[m].mean()))
    a[...,:3]=np.clip(l,floor,255)[...,None]; return Image.fromarray(a.astype(np.uint8))
def nologo(p,cut=.42):  # printed logos off the shirts: the upper part keeps only soft shading
    b=p.replace('.jpg','_dye.jpg'); d=grey(im(b)); s=grey(im(p.replace('.jpg','_solid.jpg'))).filter(ImageFilter.GaussianBlur(14)); W=d.width; k=int(W*cut); f=np.random.default_rng(3).normal(0,2.2,(W,W,1)); u=np.asarray(s).astype(float); u[...,:3]=np.clip(u[...,:3]+f,0,255); o=np.asarray(d).copy(); o[:k]=u[:k].astype(np.uint8); return Image.fromarray(o)
def atlas():
    a=Image.new('RGBA',(N,N),(255,255,255,0)); h=N//2
    for p,(ox,oy) in(('eyes_darkbrown.png',(0,0)),('eyebrows_eyebrow001.png',(.5,0)),('eyelashes_eyelashes01.png',(0,.5))): a.paste(im(p).resize((h,h),Image.LANCZOS),(int(ox*N),int((1-oy-.5)*N)))
    return a
def weave():
    r=np.random.default_rng(5); y,x=np.mgrid[0:N,0:N]; k=232+9*np.sin(x*2*np.pi/4)*np.sin(y*2*np.pi/4)+r.normal(0,5,(N,N)); n=np.asarray(Image.fromarray(r.random((32,32)).astype(np.float32)*255).resize((N,N),Image.BICUBIC)).astype(float); k+= (n-127)*.05; return Image.fromarray(np.dstack([np.clip(k,0,255)]*3+[np.full((N,N),255)]).astype(np.uint8),'RGBA')
def check():
    y,x=np.mgrid[0:N,0:N]; c=((x//64+y//64)%2); r=np.random.default_rng(2); k=np.where(c,96,62)+r.normal(0,5,(N,N))+4*np.sin((x+y)*.8); return Image.fromarray(np.dstack([k,k,k*1.03,np.full((N,N),255)]).clip(0,255).astype(np.uint8),'RGBA')
def straw():
    y,x=np.mgrid[0:N,0:N]; r=np.random.default_rng(4); k=205+18*np.sin(x*2*np.pi/8)+r.normal(0,7,(N,N)); k-=46*((y%32)<3); return Image.fromarray(np.dstack([k*1.08,k*.96,k*.70,np.full((N,N),255)]).clip(0,255).astype(np.uint8),'RGBA')
def jac(): a=np.asarray(Image.open('tex/jac.png').convert('L').resize((N,N),Image.LANCZOS)).astype(float); k=196+a/255*59; return Image.fromarray(np.dstack([k,k,k,np.full((N,N),255)]).astype(np.uint8),'RGBA')
def tone(i,box=None,t=(222,176,146)):
    a=np.asarray(i).astype(np.float32); h,w=a.shape[:2]; m=a[...,:3].sum(2)>330; g=np.array(t)/a[...,:3][m].mean(0); a[...,:3]=np.clip(a[...,:3]*g,0,255); return Image.fromarray(a.astype(np.uint8))
def calm(i,k=.45):
    a=np.asarray(i).astype(np.float32); m=a[...,:3].mean(); a[...,:3]=m+(a[...,:3]-m)*k; return Image.fromarray(a.clip(0,255).astype(np.uint8))
L={}
for s,e in(('nam','male'),('nu','female')):
    q=np.asarray(rs(tone(im(f'skin_young_asian_{e}.jpg')))).astype(float).copy(); f=N/512; c=q[int(200*f):int(300*f),int(130*f):int(260*f),:3].mean((0,1)) # even body skin: the head has its own layers
    for x0,y0,x1,y1 in((326,0,512,404),(386,404,512,512),(0,178,82,240),(148,322,224,432)): q[int(y0*f):int(y1*f),int(x0*f):int(x1*f),:3]=c
    k=np.full(q.shape[:2],.22); k[int(424*f):]=.7; q[...,:3]=c+(q[...,:3]-c)*k[...,None]; L['skin_'+s]=Image.fromarray(np.clip(q,0,255).astype(np.uint8),'RGBA')
    for a in('young','middleage','old'): L[f'head_{s}_{a}']=tone(head(s,f'skin_{a}_asian_{e}.jpg'))
L['eyes']=atlas()
L['shirt']=grey(im('outfit_male_casualsuit01_dye.'+('png' if os.path.exists(T+'outfit_male_casualsuit01_dye.png') else 'jpg')))
L['innertee']=grey(im('outfit_male_casualsuit06.jpg').filter(ImageFilter.GaussianBlur(3)),235); L['leather']=calm(grey(im('outfit_shoes04.jpg'),190))
L['sw']=Image.open('gar/sw.png').convert('RGBA')
import glob
used={m['layer'] for s in J for m in J[s]['parts'].values()}
for f in sorted(glob.glob('gar/n*_*.png')):
    s,_,k=os.path.basename(f)[:-4].partition('_')
    if f'{s}:{k}' in used:
        q=Image.open(f).convert('RGBA'); m=dict(tee2=.42,tank=.42,p_para=.62,p_wide=.75,hoodie=.75).get(k)
        if m: # soften baked folds on thin jersey and nylon
            x=np.asarray(q).astype(float); ok=x[...,3]>128; g=x[...,:3].mean(2); hi=np.percentile(g[ok],70); y=hi+(g-hi)*m; x[...,:3]*=(y/np.maximum(g,1))[...,None]; q=Image.fromarray(np.clip(x,0,255).astype(np.uint8),'RGBA')
        L[f'{s}:{k}']=q
for k,p in dict(long='culturalibre_hair_01',straight='long01',bob='bob02',bangs='toigo_blunt_bob_with_bangs',blunt='toigo_blunt_bob',ponytail='ponytail01',bun='rehmanpolanski_hair_bun_brown',undercut='culturalibre_hair_02',tousled='culturalibre_hair_05',short1='short01',short2='short02',slick='short04').items():
    q=f'hair_{p}_dye.'; L['h_'+k]=grey(im(q+('png' if os.path.exists(T+q+'png') else 'jpg')),150)
L['plain'],L['check'],L['straw'],L['jac']=weave(),check(),straw(),jac()
names=list(L); cols=8; rows=-(-len(names)//cols); sheet=Image.new('RGBA',(cols*N,rows*N))
for i,n in enumerate(names): sheet.paste(rs(L[n]),((i%cols)*N,(i//cols)*N))
sheet.save(D+'people.webp',quality=88,method=6,exact=True); assert used-{'','skin'}<=set(names),used-set(names); print(len(names),'layers',os.path.getsize(D+'people.webp')//1024,'KB')
# ---- GLB
BONES=['hips','spine','chest','neck','head','armL','foreL','armR','foreR','legL','shinL','footL','legR','shinR','footR']; PAR=dict(spine='hips',chest='spine',neck='chest',head='neck',armL='chest',foreL='armL',armR='chest',foreR='armR',legL='hips',shinL='legL',footL='shinL',legR='hips',shinR='legR',footR='shinR')
buf=bytearray(); views=[]; acc=[]; meshes=[]; nodes=[]; skins=[]; parts={}
def view(b,target=None):
    while len(buf)%4: buf.append(0)
    views.append(dict(buffer=0,byteOffset=len(buf),byteLength=len(b),**({'target':target} if target else {}))); buf.extend(b); return len(views)-1
def accessor(a,ct,ty,target=34962,norm=False,mm=False,stride=None):
    v=view(a.tobytes(),target); 
    if stride: views[v]['byteStride']=stride
    acc.append(dict(bufferView=v,componentType=ct,count=len(a),type=ty,**({'normalized':True} if norm else {}),**(dict(min=a.min(0).tolist(),max=a.max(0).tolist()) if mm else {}))); return len(acc)-1
root=[]
for s in('nam','nu'):
    rest={b:np.array(v) for b,v in J[s]['rest'].items()}; base=len(nodes)
    for b in BONES: nodes.append(dict(name=f'{s}.{b}',translation=(rest[b]-(rest[PAR[b]] if b in PAR else 0)).round(5).tolist(),children=[base+BONES.index(c) for c in BONES if PAR.get(c)==b]))
    for q in nodes[base:]:
        if not q['children']: del q['children']
    ibm=np.zeros((15,16),np.float32); ibm[:,[0,5,10,15]]=1
    for i,b in enumerate(BONES): ibm[i,12:15]=-rest[b]
    skins.append(dict(joints=list(range(base,base+15)),skeleton=base,inverseBindMatrices=accessor(ibm,5126,'MAT4',None))); kids=[base]; z=Z[s]
    for nm,meta in J[s]['parts'].items():
        g={k:z[f'{nm}|{k}'] for k in'pnujwi'}; u=g['u'].copy()
        if nm=='skin': x0,y0,x1,y1=R[s]; h=(u[:,0]>=x0-1e-4)&(u[:,1]>=y0-1e-4); u[h]=(u[h]-[x0,y0])/[x1-x0,y1-y0]; u[h,0]=np.clip(u[h,0],0,1)+10
        u[:,1]=1-u[:,1]; n8=np.zeros((len(u),4),np.int8); n8[:,:3]=np.round(g['n']*127); ix=g['i'].astype(np.uint16).ravel()
        meshes.append(dict(name=f'{s}.{nm}',primitives=[dict(attributes=dict(POSITION=accessor(g['p'].astype(np.float32),5126,'VEC3',mm=True),NORMAL=accessor(n8,5120,'VEC3',norm=True,stride=4),TEXCOORD_0=accessor(u.astype(np.float32),5126,'VEC2'),JOINTS_0=accessor(g['j'],5121,'VEC4'),WEIGHTS_0=accessor(g['w'],5121,'VEC4',norm=True)),indices=accessor(ix,5123,'SCALAR',34963))]))
        kids.append(len(nodes)); nodes.append(dict(name=f'{s}.{nm}',mesh=len(meshes)-1,skin=len(skins)-1)); parts[f'{s}.{nm}']=meta
    root.append(len(nodes)); nodes.append(dict(name=s,children=kids))
hide={s:{k[5:]:base64.b64encode(np.packbits(Z[s][k],bitorder='little').tobytes()).decode() for k in Z[s].files if k.startswith('HIDE|')} for s in Z}
extras=dict(layers=names,cols=cols,size=N,parts=parts,hide=hide,hats={s:J[s]['extra']['hat'] for s in J},height={s:J[s]['height'] for s in J},credit='MakeHuman community assets, CC0-1.0')
while len(buf)%4: buf.append(0)
js=json.dumps(dict(asset=dict(version='2.0',generator='Scripts/people'),extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=root,extras=extras)],nodes=nodes,meshes=meshes,skins=skins,accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(buf))]),separators=(',',':')).encode(); js+=b' '*(-len(js)%4)
open(D+'people.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(buf))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf); print('glb',os.path.getsize(D+'people.glb')//1024,'KB',len(meshes),'meshes')
sheet.convert('RGB').resize((1600,1600*rows//cols)).save('out/sheet.jpg')
