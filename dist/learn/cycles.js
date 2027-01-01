// Animation timing and deformation amplitudes are visual choices. These loops
// illustrate organ function on the atlas and have no connection to scan data.
const ureter={
 name:'Urine transport',button:'Animate transport',period:3750,
 caption:'A contracting ring of muscle propels urine toward the bladder.',
 phases:['Upper ureter','Middle ureter','Lower ureter']
}
export const cycles={
 Stomach:{
  name:'Gastric mixing',button:'Animate mixing',period:4600,
  caption:'A wave travels toward the stomach outlet, mixing food with digestive juices.',
  phases:['Stomach body','Antrum','Near the outlet','Relaxation']
 },
 Esophagus:{
  name:'Peristalsis',button:'Animate swallowing',period:3400,
  caption:'After a swallow, a squeeze behind the food moves it toward the stomach.',
  phases:['Upper esophagus','Middle esophagus','Lower esophagus']
 },
 'Left ureter':{...ureter},'Right ureter':{...ureter},
 'Urinary bladder':{
  name:'Bladder cycle',button:'Animate filling',period:5400,
  caption:'The bladder expands as urine collects. Its muscular wall contracts during emptying.',
  phases:['Filling','Expansion','Storage','Emptying']
 },
 Gallbladder:{
  name:'Bile release',button:'Animate bile release',period:5000,
  caption:'After a meal, the gallbladder contracts to release stored bile into the ducts.',
  phases:['Contraction','Bile release','Refilling','Storage']
 }
}
const ease=t=>t<=0?0:t>=1?1:t*t*t*(10+t*(6*t-15))
const clamp=t=>Math.max(0,Math.min(t,1))
function unit(out,i,x,y,z){
 const s=1/(Math.sqrt(x*x+y*y+z*z)||1)
 out[i]=x*s;out[i+1]=y*s;out[i+2]=z*s
}

// Intersect triangles with parallel planes once. Use contour length rather than
// vertex density to weight each segment so the wave follows bends in the mesh.
function sections(base,index,axis,start,length){
 const count=52, step=length/count
 const sum=Array.from({length:count},()=>[0,0,0,0])
 const coord=new Float64Array(base.length/3)
 for(let i=0;i<coord.length;i++){
  coord[i]=(axis[0]*base[3*i]+axis[1]*base[3*i+1]+axis[2]*base[3*i+2]-start)/step-.5
 }
 function point(i,j,k){
  const t=(k-coord[i])/(coord[j]-coord[i])
  return [0,1,2].map(d=>base[i*3+d]+t*(base[j*3+d]-base[i*3+d]))
 }
 for(let i=0;i<index.length;i+=3){
  let a=index[i],b=index[i+1],c=index[i+2]
  if(coord[a]>coord[b])[a,b]=[b,a]
  if(coord[b]>coord[c])[b,c]=[c,b]
  if(coord[a]>coord[b])[a,b]=[b,a]
  for(let k=Math.max(0,Math.ceil(coord[a]));k<count&&k<coord[c];k++){
   const p=point(a,c,k),q=k<coord[b]?point(a,b,k):point(b,c,k)
   const weight=Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
   const bin=sum[k]
   for(let d=0;d<3;d++)bin[d]+=.5*weight*(p[d]+q[d])
   bin[3]+=weight
  }
 }
 const knots=sum.map(bin=>bin[3]>0?bin.slice(0,3).map(v=>v/bin[3]):null)
 for(let k=0;k<count;k++)if(!knots[k])knots[k]=knots[k-1]||knots.find(Boolean)
 if(!knots[0])throw Error('The selected mesh has no cross sections.')
 const smooth=knots.map((p,k)=>p.map((v,d)=>(2*v+knots[Math.max(0,k-1)][d]+knots[Math.min(count-1,k+1)][d])*.25))
 const radial=new Float32Array(base.length),tangent=new Float32Array(base.length),fraction=new Float32Array(coord.length)
 for(let j=0;j<coord.length;j++){
  const k=Math.max(0,Math.min(count-2,Math.floor(coord[j])))
  const alpha=coord[j]-k,offset=3*j
  fraction[j]=(coord[j]+.5)/count
  for(let d=0;d<3;d++){
   const delta=smooth[k+1][d]-smooth[k][d]
   tangent[offset+d]=delta/step
   radial[offset+d]=base[offset+d]-smooth[k][d]-alpha*delta
  }
  // Force each center into its own section and its derivative onto the axis.
  let drift=0,slope=-1
  for(let d=0;d<3;d++){drift+=radial[offset+d]*axis[d];slope+=tangent[offset+d]*axis[d]}
  for(let d=0;d<3;d++){radial[offset+d]-=drift*axis[d];tangent[offset+d]-=slope*axis[d]}
 }
 return {radial,tangent,fraction}
}

function wave(part,index,base,norm,p,n){
 const stomach=part.name==='Stomach',ureter=part.name.endsWith('ureter')
 // The stomach's outlet is near the subject's right, below the body. The
 // ureter assets include the renal collecting system. Keep its branches still.
 const axis=stomach?[-.85,-.46,.25]:[0,-1,0],scale=Math.hypot(...axis)
 for(let j=0;j<3;j++)axis[j]/=scale
 let start=Infinity,end=-Infinity
 for(let i=0;i<base.length;i+=3){
  const x=axis[0]*base[i]+axis[1]*base[i+1]+axis[2]*base[i+2]
  start=Math.min(start,x);end=Math.max(end,x)
 }
 if(ureter){start=part.name==='Left ureter'?-1.065:-1.055;end=-.906}
 if(stomach)start+=(end-start)*.32
 const length=end-start
 const {fraction,radial:r,tangent:dr}=sections(base,index,axis,start,length)
 const width=stomach?.32:ureter?.235:.21
 // A few slender faces in the compact stomach and detailed right ureter
 // need less displacement. Keep the same direction and timing at both LODs.
 const compact=index.length<3000
 let amp=.295
 if(stomach)amp=compact?.135:.28
 if(ureter)amp=!compact&&part.name==='Right ureter'?.18:.32
 return t=>{
  const center=stomach?.08+1.09*t:-.07+1.14*t
  const intensity=ease(t/.155)*ease((1-t)/.15)
  for(let j=0,i=0;j<fraction.length;j++,i+=3){
   const f=fraction[j]
   if(f<=0||f>=1)continue
   // Raised cosine collars fade at both ends of the active segment.
   const a=Math.min(f,1-f),s=Math.min(1,a/.205)
   const ramp=s*s*(3-2*s),dRamp=6*s*(1-s)*(f<.5?1:-1)/.205
   const u=(f-center)/width
   const q=(u-1.06)/.92
   const contraction=Math.abs(u)<1?(1+Math.cos(Math.PI*u))*.5:0
   const stretch=Math.abs(q)<1?(1+Math.cos(Math.PI*q))*.5:0
   const active=amp*intensity
   const bulge=stomach?.12:.42
   const amount=active*(bulge*stretch-contraction)
   const du=Math.abs(u)<1?Math.sin(Math.PI*u):0, dq=Math.abs(q)<1?Math.sin(Math.PI*q)/.92:0
   const delta=ramp*amount
   const slope=(dRamp*amount+ramp*active*Math.PI*.5*(du-bulge*dq)/width)/length
   for(let d=i;d<i+3;d++)p[d]=base[d]+delta*r[d]
   // For F(x)=x+delta*(x-C), J=(1+delta)I+(slope*r-delta*C') axisᵀ.
   // J^-T n, omitting the positive scalar that cancels on normalization.
   let correction=0
   for(let d=i;d<i+3;d++)correction+=norm[d]*(slope*r[d]-delta*dr[d])
   unit(n,i,norm[i]-correction*axis[0],norm[i+1]-correction*axis[1],norm[i+2]-correction*axis[2])
  }
 }
}
function reservoir(part,base,norm,p,n){
 const bladder=part.name==='Urinary bladder'
 const y0=bladder?part.min[1]:part.max[1],height=(bladder?1:-1)*(part.max[1]-part.min[1])
 // Estimate the anchor from the narrow end of the actual displayed mesh.
 let x0=0,z0=0,count=0
 for(let i=0;i<base.length;i+=3)if((base[i+1]-y0)/height<.08){
  x0+=base[i];z0+=base[i+2];count++
 }
 x0=count?x0/count:part.center[0];z0=count?z0/count:part.center[2]
 return t=>{
  const phase=bladder?ease(t/.64)*ease((1-t)/.25):-ease(t/.36)*ease((1-t)/.56)
  const radial=(bladder?.18:.245)*phase,longitudinal=(bladder?.42:.12)*phase
  for(let i=0;i<base.length;i+=3){
   const x=base[i]-x0,y=base[i+1]-y0,z=base[i+2]-z0
   const s=clamp(y/height),shape=s*(2-s),deriv=2*(1-s)/height
   const r=1+radial*shape,h=1+longitudinal*shape
   p[i]=x0+x*r;p[i+1]=y0+y*h;p[i+2]=z0+z*r
   const nx=norm[i]/r,nz=norm[i+2]/r
   const ny=(norm[i+1]-radial*deriv*(x*nx+z*nz))/(h+longitudinal*y*deriv)
   unit(n,i,nx,ny,nz)
  }
 }
}
export function createBodyCycle(mesh,part){
 if(!Object.hasOwn(cycles,part.name))throw RangeError('Motion unavailable for this structure.')
 const g=mesh.geometry
 if(g.userData?.ranges)throw Error('Use an isolated organ for illustrative motion.')
 const {position,normal}=g.attributes
 const p=position.array,n=normal.array
 const base=p.slice(),norm=n.slice()
 const model=part.name==='Urinary bladder'||part.name==='Gallbladder'?
  reservoir(part,base,norm,p,n):wave(part,g.index.array,base,norm,p,n)
 const refresh=()=>{position.needsUpdate=true;normal.needsUpdate=true}
 function restore(){p.set(base);n.set(norm);refresh()}
 return {
  restore,
  update(t){
   if(!Number.isFinite(t))return restore()
   t-=Math.floor(t)
   if(!t)return restore()
   model(t);refresh()
  }
 }
}
