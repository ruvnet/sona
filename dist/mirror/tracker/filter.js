// COCO order. Keep anatomical sides intact even when wrists cross.
// Every frame is mapped back through the original square letterbox.
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi))
const mid=(a,b)=>(a+b)/2
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
const valid=(p,threshold=.32)=>p[2]>=threshold
export function unpack(values,width,height){
 if(!(width>0&&height>0&&Number.isFinite(width+height))||values?.length!==51||!values.every(Number.isFinite))return null
 const scale=Math.max(width,height)
 return Array.from({length:17},(_,i)=>{
  const x=.5+(values[i*3+1]-.5)*scale/width
  const y=.5+(values[i*3]-.5)*scale/height
  const s=x<0||x>1||y<0||y>1?0:clamp(values[i*3+2],0,1)
  return [clamp(x,0,1),clamp(y,0,1),s]
 })
}

// A speed dependent low pass. Confidence always comes from the newest frame.
// Use the uncropped source dimensions for filtering and return normalized points.
function smooth(raw,last,elapsed,w,h){
 if(!last||elapsed>250||elapsed<=0)return raw
 const length=Math.max(w,h),dt=clamp(elapsed,8,120)/1000
 return raw.map(([x,y,s],i)=>{
  const p=last[i]
  if(s<.27||p[2]<.27)return [x,y,s]
  const d=Math.hypot((x-p[0])*w,(y-p[1])*h)/length
  if(d>.14)return [x,y,s]
  const hz=1.6+Math.min(24,9*d/dt)
  const t=1-Math.exp(-2*Math.PI*hz*dt)
  return [p[0]+t*(x-p[0]),p[1]+t*(y-p[1]),s]
 })
}

// Fit the same four atlas controls as the photo view. Require a frontal pose,
// use the shoulders with face or hips for a cropped subject and leave genuinely
// missing pairs unset. Never extrapolate a missing lower body into open space.
export function fitLive(points,w,h){
 const q=points.map(([x,y,s])=>[x*w,y*h,s])
 const [nose,eyeL,eyeR,,,sl,sr,,,,,hl,hr,kl,kr,al,ar]=q
 const span=sl[0]-sr[0],sx=mid(sl[0],sr[0]),sy=mid(sl[1],sr[1])
 if(!valid(sl,.4)||!valid(sr,.4)||span<Math.max(w,h)*.067||
    span>w*.88||Math.abs(sl[1]-sr[1])>span*.55)return null
 const eyes=valid(eyeL,.25)&&valid(eyeR,.25)
 const face=valid(nose,.33)&&Math.abs(nose[0]-sx)<.56*span&&
   sy-nose[1]>.17*span&&sy-nose[1]<1.12*span&&
   (!eyes||eyeL[0]-eyeR[0]>.03*span)
 const hy=mid(hl[1],hr[1]),hx=mid(hl[0],hr[0])
 const hips=valid(hl)&&valid(hr)&&hl[0]-hr[0]>.1*span&&hy-sy>.68*span&&
  hy-sy<2.25*span&&Math.abs(hx-sx)<.77*span
 if(!face&&!hips)return null
 if(!hips&&sy+1.15*span<h)return null
 if(!face&&sy>.52*span)return null
 const ay=mid(al[1],ar[1]),ky=mid(kl[1],kr[1])
 const legs=hips&&[kl,kr,al,ar].every(p=>valid(p,.31))&&
  ky>hy+.35*span&&ay>ky+.26*span&&ay-sy>2.36*span&&ay-sy<5.6*span
 if(!legs&&hips&&hy+2.32*span<h)return null
 // The crown and floor are reference estimates. A crop may place them beyond
 // the frame, which lets the canvas clip the same full size front projection.
 const torso=hips?hy-sy:1.37*span
 const length=legs&&face?ay-nose[1]:clamp(torso*2.9,span*3.25,span*4.9)
 const top=face?nose[1]-.099*length:sy-.231*length
 const tx=face?(eyes?mid(eyeL[0],eyeR[0]):nose[0]):sx
 const fx=legs?mid(al[0],ar[0]):hips?hx:sx
 const fy=legs?ay+.068*length:top+1.167*length
 if(fy-top<2.8*span||Math.abs(tx-fx)>.37*(fy-top))return null
 const anchors={
  crown:[tx,top],feet:[fx,fy],
  left:[sr[0]-.145*span,sr[1]+.052*span],
  right:[sl[0]+.145*span,sl[1]+.052*span]
 }
 for(const [key,i] of [['shoulders',5],['elbows',7],['wrists',9],['hips',11],['knees',13],['ankles',15]]){
  const a=q[i+1],b=q[i]
  if((i===11&&!hips)||(i>11&&!legs)||!valid(a)||!valid(b)||b[0]<=a[0])continue
  if((i===7||i===9)&&(dist(a,q[i-1])>1.7*span||dist(b,q[i-2])>1.7*span))continue
  anchors[key]=[a.slice(0,2),b.slice(0,2)]
 }
 return {anchors,partial:!legs||!face}
}

export function makeFilter(){
 let prev=null,time=0,width=0,height=0
 return (values,w,h,now)=>{
  const points=unpack(values,w,h)
  if(!points){prev=null;return null}
  const usable=w===width&&h===height&&now>time&&now-time<250
  const filtered=smooth(points,usable?prev:null,now-time,w,h)
  const fit=fitLive(filtered,w,h)
  // Drop the pose immediately on tracking loss. Never draw stale geometry.
  prev=fit?filtered:null;time=now;width=w;height=h
  const visible=points.reduce((n,p)=>n+Number(valid(p)),0)
  const score=points.reduce((sum,p)=>sum+(valid(p)?p[2]:0),0)/17
  return {points,filtered,score,visible,anchors:fit?.anchors??null,partial:!!fit?.partial,width:w,height:h}
 }
}
