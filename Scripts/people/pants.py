# trousers: one topology for every cut. Column j runs front centre → outer side → back centre → inner leg.
exec(open('tl.py').read())
STY=sys.argv[2]; M,NI_=30,20; N=M+NI_
K=.94 if NU else 1.
C=dict( # radius at crotch / knee / hem, hem centre height, extra cloth, ...
 wide=dict(r=(.108,.112,.118),grow=.025,rows=74), flare=dict(r=(.112,.135,.165),grow=.035,rows=78), para=dict(r=(.122,.142,.128),grow=.075,rows=80,bend=.02),
 baggy=dict(r=(.120,.150,.150) if not NU else (.115,.132,.138),grow=.085 if not NU else .055,rows=80,bend=.09), cargo=dict(r=(.122,.138,.120),grow=.07,rows=76,cuff=.17))[STY]
WZ_=R3['hips'][2]+(.115 if NU else .075); HEMZ=C.get('cuff',.028); CRZ=CR-.035; rows=C['rows']; RA=int(rows*.27); fz=lambda s:R3[s][:2]
zs=np.concatenate([np.linspace(WZ_,CRZ,RA,endpoint=False),np.linspace(CRZ,HEMZ,rows-RA)]); ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1)); r0,r1,r2=[q*K for q in C['r']]
phi=np.concatenate([np.linspace(0,math.pi,M,endpoint=False),np.linspace(math.pi,2*math.pi,NI_,endpoint=False)])
def ext(z): r,yc=torso_ring(z,72,0,YL); a=np.linspace(0,2*math.pi,72,endpoint=False); return r,yc
half={}
def ring(i,z):
    P=np.zeros((N,3)); P[:,2]=z; r,yc=ext(max(z,CR+.015)); t=ss((WZ_-z)/(WZ_-CRZ)); ea=.006+(.040 if STY!='wide' else .02)*t; rr=np.interp(phi[:M+1],np.linspace(0,2*math.pi,73),np.r_[r,r[0]])+ea; ox,oy=np.sin(phi[:M+1])*rr,yc-np.cos(phi[:M+1])*rr
    if z>=CRZ-1e-6 or i<=RA:
        P[:M+1,0]=ox; P[:M+1,1]=oy; P[0,0]=P[M,0]=0; q=np.linspace(0,1,NI_+1)[1:]; P[M+1:,0]=0; P[M+1:,1]=oy[M]+(oy[0]-oy[M])*q[:-1]; P[M+1:,2]=z-.0*q[:-1]; return P
    k=ss((CRZ-z)/.17); kz=R3['shinL'][2]; rad=np.interp(z,[HEMZ,kz,CRZ],[r2,r1,r0]); lx=np.interp(z,[.07,kz,R3['legL'][2]],[R3['footL'][0],R3['shinL'][0],R3['legL'][0]])+max(0,rad-.10)*.62; ly=np.interp(z,[.0,.07,kz,R3['legL'][2]],[R3['footL'][1]-.012,R3['footL'][1]+.004,R3['shinL'][1]+.012,YL]); cx=lx+rad*np.sin(phi); cy=ly-rad*np.cos(phi)*1.02
    P0=half['cr']; P[:,0]=P0[:,0]+(cx-P0[:,0])*k; P[:,1]=P0[:,1]+(cy-P0[:,1])*k; P[:,0]=np.maximum(P[:,0],.004*min(1,(CRZ-z)/.02)); return P
rowsP=[]
for i,z in enumerate(zs):
    P=ring(i,z)
    if i==RA: half['cr']=P
    rowsP.append(P)
v=[];A=[];U=[];idx={}
def vid(i,j,sg):
    p=rowsP[i][j%N]; key=(i,j%N,0 if p[0]<1e-9 and i<=RA else sg)
    if key not in idx: idx[key]=len(v); v.append((p[0]*sg,p[1],p[2]))
    return idx[key]
for sg in(1,-1):
    for i in range(rows-1):
        for j in range(M if i<RA else N):
            q=[vid(i,j,sg),vid(i+1,j,sg),vid(i+1,j+1,sg),vid(i,j+1,sg)]; o=.0 if sg>0 else .5; uu=[(o+.5*a/N,1-b/(rows-1)) for a,b in((j,i),(j,i+1),(j+1,i+1),(j+1,i))]
            if sg<0: q=q[::-1]; uu=uu[::-1]
            if len(set(q))<4: uu=[uu[k] for k in range(4) if q[k] not in q[:k]]; q=[q[k] for k in range(4) if q[k] not in q[:k]]
            if len(q)>2: A.append(q); U.append(uu)
v=np.array(v); n=normals(v,A); s=np.sign((n*(v-[0,YL,0])*[1,1,0]).sum(1).mean()); 
if s<0: A=[q[::-1] for q in A]; U=[q[::-1] for q in U]
ri=np.zeros(len(v),int); ci=np.zeros(len(v),int); sd=np.zeros(len(v),int)
for (i,j,sg),k in idx.items(): ri[k]=i; ci[k]=j; sd[k]=sg
jz=v[:,2]; v0=v.copy(); pin=np.clip((jz-(WZ_-.045))/.02,0,1)
if 'cuff' in C:
    cf=ri>=rows-4
    for sg,sn in((1,'L'),(-1,'R')): m=cf&(sd==sg); c=np.array([R3['shin'+sn][0]*.3+R3['foot'+sn][0]*.7,R3['foot'+sn][1]+.018]); d=v[m][:,:2]-c; v[m,:2]=c+d/np.linalg.norm(d,axis=1,keepdims=True)*.064
    pin=np.maximum(pin,cf*1.)
if STY in('para','cargo'): pass
# slight irregularity so the cloth buckles into folds instead of staying a tube
v[:,0]+=.004*np.sin(ci*1.7+ri*.35)*(1-pin); v[:,1]+=.004*np.cos(ci*1.3+ri*.27+sd)*(1-pin)
shoe=[]
for sn in'LR':
    f=np.nonzero(W15[:NB,bx['foot'+sn]]>.5)[0]; p=VP[f]; lo,hi=p.min(0)-.012,p.max(0)+.012; hi[2]=.075; c=(lo+hi)/2; h=(hi-lo)/2; e=np.linspace(-1,1,9); sv=[];sf=[]
    for a in range(9):
        for b in range(20): t=2*math.pi*b/20; el=e[a]*math.pi/2; q=lambda x:math.copysign(abs(x)**.6,x); sv.append(c+h*np.array([q(math.cos(el))*q(math.cos(t)),q(math.cos(el))*q(math.sin(t)),q(math.sin(el))]))
    for a in range(8):
        for b in range(20): sf.append([a*20+b,a*20+(b+1)%20,(a+1)*20+(b+1)%20,(a+1)*20+b])
    shoe.append((np.array(sv),sf))
w=cloth(v,A,pin,'legs',F=46,grow=C['grow'],stiff=14,bend=C.get('bend',.05),mass=.22,selfc=False,extra=shoe,damp=1.5,gap=.005)
w=smooth(w,A,1,.4); f=shade(w,A,cav=11)
# ---- texture: left leg = left half, right leg = right half; v up = waist
G_=np.zeros((2,rows,N+1)); 
for k in range(len(w)):
    for h in((0,1) if sd[k]==0 else ((0,) if sd[k]>0 else (1,))): G_[h,ri[k],ci[k]]=f[k]
G_[:,:RA,M+1:]=G_[:,RA:RA+1,M+1:]; G_[:,:,N]=G_[:,:,0]; W2=PX//2; at=Atlas(); H_=PX; yy,xx=np.mgrid[0:H_,0:W2]; zpx=1-yy/(H_-1); row=(1-yy/(H_-1))*(rows-1); Z=np.interp(row,np.arange(rows),zs); ph=np.interp(xx/W2*N,np.arange(N+1),np.r_[phi,2*math.pi])
gs=lambda x,m,s:np.exp(-((x-m)/s)**2)
for h in(0,1):
    sh=up(G_[h][::-1],W2,H_); sh=np.clip(sh/np.percentile(sh,80),0,1.15); mir=1
    front=np.maximum(gs(ph,.02,.6),gs(ph,2*math.pi+.02,.6)); back=gs(ph,2.45,.4); kz=R3['shinL'][2]
    if STY=='flare': wash=.75*front*gs(Z,(kz+CR)/2+.02,.17)+.3*back*gs(Z,CR+.02,.12)+.25*front*gs(Z,kz-.2,.18); I=denim(H_,W2,'#ffffff',wash,.60,h+3)
    elif STY=='baggy':
        n_=noise(H_,W2,60,5+h,4); wash=np.clip(.95*front*(gs(Z,kz+.12,.16)+.6*gs(Z,kz-.18,.14))+.45*back*gs(Z,CR,.15)+.5*(n_-.55),0,1.1); I=denim(H_,W2,'#ffffff',wash,.36,h+9); I*=(1+(rgb('#fff2e2')-1)*np.clip(wash,0,1)[...,None])
        if not NU: sp=noise(H_,W2,7,31+h)>.93; sp&=(Z<kz+.25)&(noise(H_,W2,50,8+h)>.55); I[sp]*=.45
    elif STY in('para','cargo'): I=flat(H_,W2,'#ffffff',.012)*(1+.05*(noise(H_,W2,26,h,3)-.5))[...,None]*(.94 if STY=='para' else .85)
    else: I=flat(H_,W2,'#ffffff',.03,h)*.92
    def seam(I,cond,k=.62): I=I.copy(); I[cond]*=k; return I
    px=lambda zz:np.abs(Z-zz)<.0016
    sidej=int(W2*(M/2)/N); I[:,sidej:sidej+1]*=.6; I[:,sidej+2]*=1.12; I[:, :1]*=.6
    if STY in('flare','baggy'):
        gold=rgb('#c9a06a') if STY=='baggy' else rgb('#9aa6bd')
        for d in(4,7): I[::3,sidej+d]=I[::3,sidej+d]*.4+gold*.6*1.0
        I=seam(I,px(WZ_-.040),.5); pk_=(Z>WZ_-.115)&(Z<WZ_-.04)&(np.abs((ph-.55)-(WZ_-.04-Z)*10.)<.035); I[pk_]*=.45; bp=(np.abs(np.abs(ph-2.35)-.42)<.02)&(Z<WZ_-.07)&(Z>WZ_-.21)|(np.abs(ph-2.35)<.42)&(px(WZ_-.07)|px(WZ_-.21)); I[bp]*=.5
        fly=(np.abs(ph-.17)<.018)&(Z<WZ_-.04)&(Z>WZ_-.17); I[fly]*=.55
        if h==0: b=((ph*.12)**2+(Z-WZ_+.02)**2)<.0085**2; I[b]=rgb('#8d8f96')
        for a_ in(.75,2.0,2.95): I[(np.abs(ph-a_)<.045)&(Z>WZ_-.045)]*=.72
        I[(Z<HEMZ+.022)&(Z>HEMZ+.019)]*=.6
    if STY=='flare': # pressed pleats running down from the waistband
        for a_ in(.62,.95): m=(np.abs(ph-a_)<.016)&(Z<WZ_-.04)&(Z>WZ_-.34); I[m]*=(.62+.38*np.clip((WZ_-.04-Z)/.3,0,1))[m][:,None]
    if STY in('para','cargo'):
        wb=Z>WZ_-.045; I[wb]*=(.80+.2*np.cos(xx*1.35))[wb][:,None]; I=seam(I,px(WZ_-.045),.55); pk_=(Z>WZ_-.23)&(Z<WZ_-.06)&(np.abs(ph-1.18-(WZ_-.06-Z)*1.2)<.02); I[pk_]*=.5
        for zz in(kz+.075,kz-.02): I=seam(I,px(zz)&(ph<2.2),.68)
        if STY=='cargo': bx_=(np.abs(ph-1.62)<.52)&(Z<kz+.27)&(Z>kz+.05); ed=bx_&~((np.abs(ph-1.62)<.49)&(Z<kz+.266)&(Z>kz+.054)); I[ed]*=.4; I[bx_&(np.abs(Z-kz-.205)<.002)]*=.4; I[bx_]*=1.06; I[(np.abs(ph-1.3)<.10)&(np.abs(Z-kz-.185)<.012)]=1.
        I[(Z<HEMZ+.03)]*=.9
    I*=np.clip(.30+.70*sh**1.25,0,1.1)[...,None]; at.put((h*W2,0,(h+1)*W2,PX),I)
U=[[((u*PX*.994+(.8 if u<.5 or (u==.5 and max(q[0] for q in uu)<=.5) else 1.6))/PX,t*.996+.002) for u,t in uu] for uu in U]
# ---- weights: side by side of the body, thigh ↔ shin by height, hips on top
hz=R3['legL'][2]; kz=R3['shinL'][2]; wg=np.zeros((len(w),15)); a_=ss((hz+.05-w[:,2])/.13); kk=ss((kz+.085-w[:,2])/.17); L=np.where(sd==0,.5,(sd>0)*1.); L=np.where((w[:,2]>CRZ-.02),ss(w[:,0]/.05+.5),L); wg[:,0]=1-a_; wg[:,bx['legL']]=a_*L*(1-kk); wg[:,bx['legR']]=a_*(1-L)*(1-kk); wg[:,bx['shinL']]=a_*L*kk; wg[:,bx['shinR']]=a_*(1-L)*kk
piece('p_'+STY,w,wg,A,U,3000,slot='bot',img=at.image(),hide=bodymask(lambda i:HEMZ+.03<VP[i,2]<WZ_-.02 and ARM[i]<.3),top=WZ_)
if STY in('para','cargo'): # white drawstrings
    B_=BVHTree.FromPolygons(w.tolist(),A); P_=[];A_=[]
    for x,ln in((-.018,.20 if STY=='para' else .30),(.022,.17 if STY=='para' else .34)):
        for k in range(13):
            z=WZ_-.022-ln*k/12; h=B_.ray_cast(Vector((x,-1,z)),Vector((0,1,0))); y=(h[0].y if h[0] else -.12)-.004; q=.0035 if STY=='para' else .006; o=len(P_); P_+=[(x-q+.004*math.sin(k*.8),y,z),(x+q+.004*math.sin(k*.8),y,z)]
            if k: A_.append([o-2,o-1,o+1,o])
    P_=np.array(P_); j=cKDTree(w).query(P_)[1]; piece('cord',P_,wg[j],[q[::-1] for q in A_],[[(.5,.5)]*4 for _ in A_],None,layer='SW:white',slot='cord',only=f'p_{STY}')
save('p_'+STY)
