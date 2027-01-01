// BodyParts3D reference deformation. Two matrix influences per atlas vertex.
// This is an illustration. It does not predict tissue or run FASCIA.
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],N=15,EPS=1e-7
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
const mid=(a,b)=>mul(add(a,b),.5)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const length=a=>Math.sqrt(dot(a,a))
const unit=(a,otherwise)=>{const n=length(a);return n>EPS?mul(a,1/n):otherwise}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const valid=p=>p?.length===3&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<100)
const ramp=(t,a,b)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u)}
const xyz=(a,x,y,z)=>add(add(mul(x,a[0]),mul(y,a[1])),mul(z,a[2]))
const root=[0,.882,-.023], chest=[0,1.39,-.023], nose=[0,1.579,.087]
function side(s){
 return [[s*.168,1.39,-.023],[s*.218,1.12,-.024],[s*.248,.882,-.009],[s*.277,.731,.095],
         [s*.087,.882,-.023],[s*.081,.459,-.019],[s*.072,.067,-.023],[s*.115,.014,.136]]
}
const names=['shoulder','elbow','wrist','middle_tip','hip','knee','ankle','big_toe_tip']
export const atlasLandmarks={nose}
for(const [prefix,s] of [['left_',1],['right_',-1]]){
 const p=side(s)
 names.forEach((name,i)=>atlasLandmarks[prefix+name]=p[i])
}

// Bind once in the neutral atlas metre frame. Indices i,j and weights u,v are
// packed as two components per vertex, usable directly as GPU attributes.
function pair(x,y,ids,w,k){
 const left=x>=0,arm=left?3:9,leg=arm+3
 const a=Math.abs(x)
 let i=0,j=0,t=0
 const armInner=.12+.069*ramp(y,1.42,.86)
 if(y>=.69&&y<1.471&&a>armInner){
  const attach=ramp(a,armInner,armInner+.038)*ramp(y,1.471,1.402)
  if(attach<1){i=y>.898?1:0;j=y>1.12?arm:y>.882?arm+1:arm+2;t=attach}
  else if(y>.99){i=arm;j=arm+1;t=ramp(y,1.155,1.084)}
  else {i=arm+1;j=arm+2;t=ramp(y,.916,.852)}
 }else if(y>1.411){
  // Taper the neck before the shoulder. The outer shoulder should stay
  // attached to the clavicle even when the estimated head leans forward.
  i=1;j=2;t=ramp(y,1.411,1.51)*ramp(a,.12+.04*ramp(y,1.47,1.51),.067)
 }
 else if(y>=.99){i=0;j=1;t=ramp(y,.99,1.332)}
 else if(y>.788){i=0;j=leg;t=ramp(y,.94,.788)*ramp(a,.047,.080)}
 else if(y>.61){i=0;j=leg;t=ramp(y,.788,.69)+(1-ramp(y,.788,.69))*ramp(a,.047,.080)}
 else if(y>.22){i=leg;j=leg+1;t=ramp(y,.513,.411)}
 else {i=leg+1;j=leg+2;t=ramp(y,.10,.034)}
 ids[k]=i;ids[k+1]=j;w[k]=1-t;w[k+1]=t
}
export function bindAtlas(positions){
 if(!positions||positions.length%3||!positions.length)throw Error('Expected packed atlas coordinates')
 const n=positions.length/3,indices=new Uint8Array(n*2),weights=new Float32Array(n*2)
 for(let i=0;i<n;i++){
  const j=i*3,x=positions[j],y=positions[j+1],z=positions[j+2]
  if(!Number.isFinite(x+y+z))throw Error('Invalid atlas vertex')
  pair(x,y,indices,weights,i*2)
 }
 return {positions,indices,weights}
}
function transform(mats,{positions:p,indices,weights},out=new Float32Array(p.length)){
 if(out.length!==p.length||out===p||p.buffer&&p.buffer===out.buffer)
  throw Error('A separate destination is required for each atlas fit')
 for(let k=0,v=0;k<p.length;k+=3,v+=2){
  const x=p[k],y=p[k+1],z=p[k+2],j=indices[v+1]<<4
  const t=weights[v+1],i=t===1?j:indices[v]<<4
  const a=x*mats[i]+y*mats[i+4]+z*mats[i+8]+mats[i+12]
  const b=x*mats[i+1]+y*mats[i+5]+z*mats[i+9]+mats[i+13]
  const c=x*mats[i+2]+y*mats[i+6]+z*mats[i+10]+mats[i+14]
  if(!t||i===j){out[k]=a;out[k+1]=b;out[k+2]=c;continue}
  const u=weights[v]
  out[k]=u*a+t*(x*mats[j]+y*mats[j+4]+z*mats[j+8]+mats[j+12])
  out[k+1]=u*b+t*(x*mats[j+1]+y*mats[j+5]+z*mats[j+9]+mats[j+13])
  out[k+2]=u*c+t*(x*mats[j+2]+y*mats[j+6]+z*mats[j+10]+mats[j+14])
 }
 return out
}
function matrix(mats,i,src,dst,x,y,z){
 const t=sub(dst,xyz(src,x,y,z))
 mats.set([...x,0,...y,0,...z,0,...t,1],i*16)
}
// Minimal rotation from the reference segment to the observed axis, in the
// torso frame. Only the axial component takes the estimated segment length.
function segment(mats,i,a,b,p,q,orient,scale,flat){
 const source=sub(b,a),target=sub(q,p),u=unit(source)
 if(flat){
  // A 2D view cannot estimate out of plane rotation. Match projected axes
  // without rotating the depth dimension into the image.
  const x0=source[0],y0=source[1],n=x0*x0+y0*y0
  const sn=(x0*target[1]-y0*target[0])/n,c=(x0*target[0]+y0*target[1])/n
  const k=Math.hypot(sn,c),f=scale/k,delta=(1-f)/n
  const x=[f*c+x0*target[0]*delta,f*sn+x0*target[1]*delta,0]
  const y=[-f*sn+y0*target[0]*delta,f*c+y0*target[1]*delta,0]
  matrix(mats,i,a,p,x,y,mul(Z,scale))
  return
 }
 const h=orient(u),v=unit(target),axis=cross(h,v),c=clamp(dot(h,v),-1,1)
 const n=unit(axis,unit(cross(h,Math.abs(h[0])<.8?X:Y)))
 const axial=length(target)/length(source)
 function column(e){
  const d=orient(e)
  const rotated=add(add(mul(d,c),cross(axis,d)),mul(n,dot(n,d)*(1-c)))
  return add(mul(rotated,scale),mul(v,dot(u,e)*(axial-scale)))
 }
 matrix(mats,i,a,p,column(X),column(Y),column(Z))
}
function build(joints,flat){
 const m=new Float32Array(N*16),fallbacks=[]
 const {left_shoulder:ls,right_shoulder:rs,left_hip:lh,right_hip:rh}=joints
 if(![ls,rs,lh,rh].every(valid))throw Error('Both shoulders and hips must be visible')
 const shoulders=mid(ls,rs),hips=mid(lh,rh),along=sub(shoulders,hips)
 const upper=sub(ls,rs),lower=sub(lh,rh),up=unit(along),across=add(upper,lower)
 const scale=length(along)/(chest[1]-root[1])
 if(!up||length(upper)<scale*.035||length(lower)<scale*.015||
    length(cross(across,up))<scale*.04||dot(upper,lower)<=0)
  throw Error('Face the camera with your shoulders and hips visible')
 const normal=unit(cross(across,up)),right=cross(up,normal),depth=mul(normal,scale)
 const orient=e=>xyz(e,right,up,normal)
 matrix(m,0,root,hips,mul(lower,1/.174),mul(up,scale),depth)
 matrix(m,1,chest,shoulders,mul(upper,1/.336),mul(up,scale),depth)
 const observedNose=joints.nose,eyes=valid(joints.left_eye)&&valid(joints.right_eye)
 const eyeLine=eyes&&sub(joints.left_eye,joints.right_eye)
 const eyeAxis=eyes&&length(eyeLine)>scale*.012?unit(eyeLine):null
 const hx=eyeAxis&&dot(eyeAxis,right)>.32?eyeAxis:right
 const hy=unit(cross(normal,hx),up),hz=cross(hx,hy)
 if(valid(observedNose)){
  const location=flat?[observedNose[0],observedNose[1],(nose[2]-chest[2])*depth[2]]:observedNose
  const span=dot(sub(location,shoulders),up)
  const k=clamp(eyeAxis&&!flat?length(eyeLine)/.059:span/(nose[1]-chest[1]),.84*scale,1.18*scale)
  matrix(m,2,nose,location,mul(hx,k),mul(hy,k),mul(hz,k))
 }else{m.copyWithin(32,16,32);fallbacks.push('nose')}
 for(const s of [1,-1]){
  const prefix=s===1?'left_':'right_',first=s===1?3:9
  const src=side(s),dst=names.map(name=>joints[prefix+name])
  for(const h of [0,4]){
   for(let b=0;b<3;b++){
    const k=h+b,i=first+(h?3:0)+b
    const a=src[k],c=src[k+1],p=dst[k]
    let q=dst[k+1]
    if(!valid(q)||length(sub(q,p))<scale*.005){
     if(!flat||b!==2)fallbacks.push(prefix+names[k+1])
     const delta=sub(c,a)
     if(b===2&&flat){
      // Continue the forearm at the wrist. Keep projected feet below ankles.
      if(h===0){m.copyWithin(i*16,(i-1)*16,i*16);continue}
      matrix(m,i,a,p,mul(right,scale),mul(up,scale),depth)
      continue
     }
     q=dst[k+1]=add(p,mul(orient(delta),scale))
    }
    segment(m,i,a,c,p,q,orient,scale,flat)
   }
  }
 }
 for(const v of m)if(!Number.isFinite(v))throw Error('Invalid body geometry')
 const f=(x,y,z)=>Array.from(transform(m,bindAtlas([x,y,z])))
 f.matrices=m
 f.applyTo=(binding,out)=>transform(m,binding,out)
 f.fallbacks=fallbacks
 return f
}
export function fitAtlas(body){
 if(!Array.isArray(body?.names)||!Array.isArray(body.joints)||body.names.length!==body.joints.length||
    body.names.length>256||!body.names.every(n=>typeof n==='string')||
    new Set(body.names).size!==body.names.length||!body.joints.every(valid))throw Error('Expected named body joints in metres')
 return build(Object.fromEntries(body.names.map((name,i)=>[name,body.joints[i]])),false)
}
const poseKeys=['nose','left_eye','right_eye','left_ear','right_ear','left_shoulder','right_shoulder',
 'left_elbow','right_elbow','left_wrist','right_wrist','left_hip','right_hip','left_knee','right_knee','left_ankle','right_ankle']
export function fitPose(points,width,height){
 if(!Array.isArray(points)||points.length!==17||!points.every(valid)||
    !Number.isFinite(width/height)||!(width>0&&height>0))throw Error('Expected 17 normalized landmarks and a photo size')
 const joints=Object.create(null)
 for(let i=0;i<17;i++){
  const [x,y,score]=points[i]
  if(score>=.24&&score<=1)joints[poseKeys[i]]=[x*width/height,1-y,0]
 }
 return build(joints,true)
}

// Equation in §3.1 of arXiv:2611.29970. Keep the complete rig parameters
// so an authorized external model can impose its own mapping and scaling.
// This input record contains no predicted internal structure.
const scales=[
 [136,'eye_width'],[137,'eye_height'],[138,'eye_depth'],[139,'spine_length'],
 [140,'neck_length'],[141,'shoulder_width'],[142,'uparms'],[143,'lowarms'],
 [146,'hip_width'],[147,'hip_height'],[148,'hip_depth'],[149,'uplegs'],
 [150,'lowlegs'],[151,'knee_knock'],[152,'ankle_height'],[153,'foot_length']
]
export function fasciaInput(body){
 const array=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)
 if(body?.schema!=='soma.body.v1'||!['SAM 3D Body','InstantHMR'].includes(body.source)||
    !array(body.mhr,204)||!array(body.shape,45))throw Error('Choose a complete MHR body record with pose and shape.')
 return {
  schema:'soma.fascia-input.v1',source:body.source,
  paper:'arXiv:2611.29970',rigLayout:'facebookresearch/MHR v1.2.2',
  scope:'Candidate research input only. No inference or internal measurements. Verify scale ordering and normalization against the target checkpoint.',
  z:[...body.shape.slice(0,20),...scales.map(([i])=>body.mhr[i])],
  scaleIndices:scales.map(([i])=>i),scaleNames:scales.map(([,s])=>'scale_'+s),
  mhr:body.mhr.slice(),shape:body.shape.slice()
 }
}
