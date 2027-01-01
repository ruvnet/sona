// Reference projection in atlas metres. "Left" always means the left of the
// picture, which is the subject's anatomical right in this frontal view.
const W=1080,H=2520,PPM=1400,HEIGHT=1.72,HALF_WIDTH=.208
const pixel=(x,y)=>[W/2+x*PPM,H/2+(.86-y)*PPM]
const pair=(x,y)=>[pixel(-x,y),pixel(x,y)]
export const reference={
 crown:pixel(0,HEIGHT),feet:pixel(0,0),
 left:pixel(-HALF_WIDTH,1.39),right:pixel(HALF_WIDTH,1.39),
 shoulders:pair(.168,1.39),elbows:pair(.218,1.12),wrists:pair(.248,.882),
 hips:pair(.087,.882),knees:pair(.081,.459),ankles:pair(.072,.067)
}
const valid=p=>Number.isFinite(p?.[0])&&Number.isFinite(p?.[1])
const add=([x,y],[u,v])=>[x+u,y+v]
const sub=([x,y],[u,v])=>[x-u,y-v]
const mix=([x,y],[u,v],t)=>[x+(u-x)*t,y+(v-y)*t]
const dot=([x,y],[u,v])=>x*u+y*v
const cross=([x,y],[u,v])=>x*v-y*u
const area=(a,b,c)=>cross(sub(b,a),sub(c,a))
const apply=([a,b,c,d,e,f],[x,y])=>[a*x+c*y+e,b*x+d*y+f]
const zero=[0,0]
const neutral=[zero,zero]

function frame(anchors){
 const {crown,feet,left,right}=anchors||{}
 if(![crown,feet,left,right].every(valid))return
 const [dx,dy]=sub(feet,crown),h=Math.hypot(dx,dy)
 if(h<1e-5||!Number.isFinite(h))return
 const across=[dy/h,-dx/h],down=[dx/h,dy/h]
 const width=Math.abs(dot(sub(right,left),across))
 if(!Number.isFinite(width)||width<1e-5)return
 const sx=width/(2*HALF_WIDTH*PPM),sy=h/(HEIGHT*PPM)
 const a=sx*across[0],b=sx*across[1],c=sy*down[0],d=sy*down[1]
 const [x,y]=reference.crown
 return {matrix:[a,b,c,d,crown[0]-a*x-c*y,crown[1]-b*x-d*y],across,h}
}

// Reject crossed, stale or partial detector pairs. The overlay is intended
// for modest variations of the standing stance, not unrestricted posing.
function offsets(frame,anchors,key){
 const q=anchors[key]
 if(!valid(q?.[0])||!valid(q?.[1])||dot(sub(q[1],q[0]),frame.across)<=0)return
 const v=reference[key].map((p,i)=>sub(q[i],apply(frame.matrix,p)))
 const limit=frame.h*(key==='wrists'?.15:.095)
 if(v.some(p=>Math.hypot(...p)>limit))return
 return v
}

// The continuous mesh has shared nodes at the joints. In each half of
// the body, one column follows the trunk, one follows the arm's inner
// boundary and one follows the arm axis. End rows hold crown and floor.
const sourceRows=[
 [1.76,.087,.132,.168],
 [1.49,.087,.132,.168],
 [1.39,.087,.132,.168],
 [1.12,.102,.158,.218],
 [.882,.087,.181,.248],
 [.715,.084,.171,.256],
 [.459,.081,.158,.25],
 [.067,.072,.157,.25],
 [0,.072,.157,.25],
 [-.04,.072,.157,.25]
].map(([y,x1,x2,x3])=>[0,...[-x3,-x2,-x1,0,x1,x2,x3].map(x=>pixel(x,y)[0]),W].map(x=>[x,pixel(0,y)[1]]))
const corners=sourceRows.flat()
const triangles=[]
for(let i=0;i<corners.length-9;i++){
 if(i%9===8)continue
 // Alternate diagonals across the midline for mirrored limb deformation.
 if(i%9<4)triangles.push([i,i+1,i+9],[i+1,i+10,i+9])
 else triangles.push([i,i+1,i+10],[i,i+10,i+9])
}
function row(core,arm=core,t=1){
 const [l,r]=core,[a,b]=arm
 return [a,a,mix(l,a,t),l,mix(l,r,.5),r,mix(r,b,t),b,b]
}
function blend(a,b,t){return a.map((p,i)=>mix(p,b[i],t))}
function mesh(frame,anchors){
 const sh=offsets(frame,anchors,'shoulders'),el=offsets(frame,anchors,'elbows')
 const wr=offsets(frame,anchors,'wrists'),hp=offsets(frame,anchors,'hips')
 const kn=offsets(frame,anchors,'knees'),an=offsets(frame,anchors,'ankles')
 if(![sh,el,wr,hp,kn,an].some(Boolean))return
 const shoulders=sh||neutral,wrists=wr||neutral,hips=hp||neutral
 const knees=kn||neutral,ankles=an||neutral
 const middle=mix(...shoulders,.5)
 const chest=shoulders.map(p=>mix(middle,p,.52))
 const elbow=el||blend(shoulders,wrists,.53)
 const waist=blend(chest,hips,.53).map((p,i)=>mix(p,mix(...hips,.5),.35))
 const floor=ankles.map(p=>frame.across.map(v=>v*dot(p,frame.across)))
 const base=corners.map(p=>apply(frame.matrix,p))
 const bottom=row(floor)
 bottom[4]=zero
 const deltas=[
  row(neutral),row(neutral),
  row(chest,shoulders,.6),row(waist,elbow,.55),row(hips,wrists,.62),
  row(blend(hips,knees,.39),wrists,.65),row(knees),row(ankles),bottom,bottom
 ].flat()
 if(!deltas.some(([x,y])=>Math.max(Math.abs(x),Math.abs(y))>1e-6))return
 // Attenuate the whole correction if any local transform would collapse or
 // flip. A failed pose fit always has the original four point placement.
 for(let gain=1;gain>.05;gain*=.7){
  const dest=base.map((p,i)=>add(p,[gain*deltas[i][0],gain*deltas[i][1]]))
  if(triangles.every(([i,j,k])=>area(dest[i],dest[j],dest[k])>.12*area(base[i],base[j],base[k])))return dest
 }
}
function affine(a,b,c,p,q,r){
 const [u,v]=sub(b,a),[x,y]=sub(c,a),det=u*y-v*x
 const [dx,dy]=sub(q,p),[ex,ey]=sub(r,p)
 const m=(dx*y-ex*v)/det,n=(dy*y-ey*v)/det
 const s=(ex*u-dx*x)/det,t=(ey*u-dy*x)/det
 return [m,n,s,t,p[0]-m*a[0]-s*a[1],p[1]-n*a[0]-t*a[1]]
}
export function projectLayerPoint(point,anchors){
 const f=frame(anchors)
 if(!f||!valid(point))return null
 const dest=mesh(f,anchors)
 if(dest)for(const [i,j,k] of triangles){
  const a=corners[i],b=corners[j],c=corners[k]
  if(area(a,b,point)>=-1e-6&&area(b,c,point)>=-1e-6&&area(c,a,point)>=-1e-6)
   return apply(affine(a,b,c,dest[i],dest[j],dest[k]),point)
 }
 return apply(f.matrix,point)
}

// Offset each edge outward by a fraction of a *device* pixel. Clipping
// adjacent antialiased triangles exactly on the common edge leaves gaps.
function paddedPath(ctx,p,q,r,pad){
 const edge=(a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1],k=pad/Math.hypot(dx,dy)
  return [dy*k,-dx*k]
 }
 const ab=edge(p,q),bc=edge(q,r),ca=edge(r,p)
 function vertex([x,y],u,v,first){
  const s=1/Math.max(.12,1+dot(u,v)/(pad*pad))
  const px=x+(u[0]+v[0])*s,py=y+(u[1]+v[1])*s
  if(first)ctx.moveTo(px,py)
  else ctx.lineTo(px,py)
 }
 ctx.beginPath()
 vertex(p,ca,ab,true);vertex(q,ab,bc);vertex(r,bc,ca)
 ctx.closePath();ctx.clip()
}

// Call in image space. Use an empty transparent drawing surface with
// unit alpha. Apply the user's opacity when compositing the entire layer.
export function drawLayer(ctx,image,anchors){
 const f=frame(anchors)
 if(!f||!image)return false
 const dest=mesh(f,anchors)
 if(!dest){
  ctx.save()
  try{
   ctx.transform(...f.matrix)
   ctx.drawImage(image,0,0,W,H)
  }finally{ctx.restore()}
  return true
 }
 const tr=ctx.getTransform?.()
 const scale=tr?Math.min(Math.hypot(tr.a,tr.b),Math.hypot(tr.c,tr.d)):1
 const pad=.88/Math.max(.001,scale)
 const {width,height}=ctx.canvas||{}
 const screen=tr&&width&&height?dest.map(([x,y])=>[tr.a*x+tr.c*y+tr.e,tr.b*x+tr.d*y+tr.f]):null
 const nativeSize=(image.naturalWidth||image.width)===W&&(image.naturalHeight||image.height)===H
 for(const [i,j,k] of triangles){
  if(screen){
   const [[x0,y0],[x1,y1],[x2,y2]]=[screen[i],screen[j],screen[k]]
   if(Math.max(x0,x1,x2)<-2||Math.min(x0,x1,x2)>width+2||
      Math.max(y0,y1,y2)<-2||Math.min(y0,y1,y2)>height+2)continue
  }
  const a=corners[i],b=corners[j],c=corners[k]
  const p=dest[i],q=dest[j],r=dest[k]
  ctx.save()
  try{
   paddedPath(ctx,p,q,r,pad)
   const m=affine(a,b,c,p,q,r)
   ctx.transform(...m)
   if(nativeSize){
    // Limit the source requested from software canvas implementations.
    // Expand the crop to retain bilinear sampling outside the exact edge.
    const edge=2+Math.ceil(2*pad/Math.max(.001,Math.min(Math.hypot(m[0],m[1]),Math.hypot(m[2],m[3]))))
    const x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))-edge)
    const y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))-edge)
    const w=Math.min(W,Math.ceil(Math.max(a[0],b[0],c[0]))+edge)-x
    const h=Math.min(H,Math.ceil(Math.max(a[1],b[1],c[1]))+edge)-y
    ctx.drawImage(image,x,y,w,h,x,y,w,h)
   }else ctx.drawImage(image,0,0,W,H)
  }finally{ctx.restore()}
 }
 ctx.beginPath()
 return true
}
