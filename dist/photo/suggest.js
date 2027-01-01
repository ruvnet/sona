// The worker receives only a square RGB thumbnail. All coordinates returned by
// this module are pixels in the browser oriented source image, in screen order.
const size=192
let active=null
export function stopSuggest(){
 if(active)active.cancel()
}
function predict(rgb){
 return new Promise(resolve=>{
  let worker,timeout,done=false
  const finish=value=>{
   if(done)return
   done=true
   clearTimeout(timeout)
   worker?.terminate()
   active=null
   resolve(value)
  }
  // A cancelled job must never return the silhouette of the previous photo.
  active={cancel:()=>finish(false)}
  try{
   worker=new Worker(new URL('./pose/worker.js',import.meta.url))
   worker.onmessage=e=>finish(e.data)
   worker.onerror=e=>{e.preventDefault();finish(null)}
   worker.onmessageerror=()=>finish(null)
   timeout=setTimeout(()=>finish(null),12000)
   worker.postMessage(rgb,[rgb.buffer])
  }catch{finish(null)}
 })
}
const mid=(a,b)=>(a+b)/2
function frame(width,height){
 const scale=size/Math.max(width,height)
 return {scale,x:(size-scale*width)/2,y:(size-scale*height)/2}
}

// MoveNet predicts joints. The head, sole and outer shoulder estimates extend
// those joints to approximate outer edges. These remain editable guides.
export function projectPose(values,width,height){
 if(!values||values.length!==51||!values.every(Number.isFinite))return null
 const {x,y,scale}=frame(width,height)
 const pts=Array.from({length:17},(_,i)=>[(size*values[i*3+1]-x)/scale,(size*values[i*3]-y)/scale,values[i*3+2]])
 function valid(i,min){
  const [u,v,p]=pts[i]
  return p>=min&&p<=1&&u>=0&&v>=0&&u<=width&&v<=height
 }
 if(![0,5,6,11,12,13,14,15,16].every(i=>valid(i,.36))||
  ![5,6,11,12].every(i=>valid(i,.49))||!valid(1,.28)||!valid(2,.28))return null
 // Require an upright frontal view, visible eyes, separated shoulders and
 // roughly level feet. Standing guides are not appropriate for a seated pose.
 const [nose,eyeL,eyeR,,,sL,sR,,,,,hipL,hipR,kL,kR,aL,aR]=pts
 const sy=mid(sL[1],sR[1]),hy=mid(hipL[1],hipR[1]),ky=mid(kL[1],kR[1]),ay=mid(aL[1],aR[1])
 const heightSpan=ay-nose[1],shoulderSpan=sL[0]-sR[0]
 const sx=mid(sL[0],sR[0]),ax=mid(aL[0],aR[0]),hx=mid(hipL[0],hipR[0])
 if(heightSpan*scale<77||shoulderSpan<.15*heightSpan||shoulderSpan>.4*heightSpan||
    sy-nose[1]<.058*heightSpan||sy-nose[1]>.235*heightSpan||
    hy-sy<.225*heightSpan||hy-sy>.48*heightSpan||
    ky-hy<.15*heightSpan||ay-ky<.15*heightSpan||
    Math.abs(sL[1]-sR[1])>.3*shoulderSpan||Math.abs(aL[1]-aR[1])>.09*heightSpan||
    Math.abs(sx-hx)>.3*shoulderSpan||Math.abs(sx-ax)>.45*shoulderSpan||
    Math.abs(nose[0]-sx)>.31*shoulderSpan||eyeL[0]-eyeR[0]<.065*shoulderSpan||
    hipL[0]<=hipR[0]||kL[0]<=kR[0]||aL[0]<=aR[0])return null
 const crownY=nose[1]-.099*heightSpan,feetY=ay+.068*heightSpan
 const dx=.145*shoulderSpan,dy=.052*shoulderSpan
 if(crownY<-.018*heightSpan||feetY>height+.018*heightSpan||sR[0]-dx<0||sL[0]+dx>width)return null
 const result={
  crown:[mid(eyeL[0],eyeR[0]),Math.max(0,crownY)],feet:[ax,Math.min(height,feetY)],
  left:[sR[0]-dx,sR[1]+dy],right:[sL[0]+dx,sL[1]+dy]
 }
 for(const [key,i] of [['shoulders',5],['elbows',7],['wrists',9],['hips',11],['knees',13],['ankles',15]]){
  if(valid(i,.44)&&valid(i+1,.44)&&pts[i+1][0]<pts[i][0])result[key]=[pts[i+1].slice(0,2),pts[i].slice(0,2)]
 }
 return result
}

// Plain backdrop fallback. Measure a contiguous silhouette against the robust
// border median, then require head, shoulders, torso and separated lower legs.
export function silhouette(rgb,width,height){
 const {x,y,scale}=frame(width,height)
 const x0=Math.ceil(x),x1=size-1-x0,y0=Math.ceil(y),y1=size-1-y0
 if(x1-x0<30||y1-y0<96)return null
 const channels=[[],[],[]]
 function border(i){for(let c=0;c<3;c++)channels[c].push(rgb[3*i+c])}
 for(let i=x0;i<=x1;i++){border(y0*size+i);border(y1*size+i)}
 for(let j=y0+1;j<y1;j++){border(j*size+x0);border(j*size+x1)}
 const bg=[]
 for(const channel of channels){
  channel.sort((a,b)=>a-b)
  if(channel[Math.floor(channel.length*.94)]-channel[Math.floor(channel.length*.06)]>65)return null
  bg.push(channel[channel.length>>1])
 }
 const mask=new Uint8Array(size*size),queue=new Uint16Array(mask.length)
 let total=0
 // Follow smooth lighting changes along the wall and floor when the two
 // sides agree. Keep the global median if a foreground object touches a side.
 for(let j=y0;j<=y1;j++){
  const a=3*(j*size+x0),b=3*(j*size+x1)
  const row=bg.map((v,c)=>Math.abs(rgb[a+c]-rgb[b+c])<28?mid(rgb[a+c],rgb[b+c]):v)
  for(let i=x0;i<=x1;i++){
   const p=j*size+i,d=3*p
   if(Math.max(Math.abs(rgb[d]-row[0]),Math.abs(rgb[d+1]-row[1]),Math.abs(rgb[d+2]-row[2]))>42){
    mask[p]=1;total++
   }
  }
 }
 if(total<500)return null
 let largest=null
 for(let p=0;p<mask.length;p++){
  if(mask[p]!==1)continue
  let tail=1
  queue[0]=p;mask[p]=2
  for(let k=0;k<tail;k++){
   const v=queue[k]
   for(const n of [v-1,v+1,v-size,v+size]){
    if(mask[n]===1&&Math.abs(v%size-n%size)<=1){queue[tail++]=n;mask[n]=2}
   }
  }
  if(tail>=.92*total){largest=queue.subarray(0,tail);break}
 }
 if(!largest)return null
 const rows=Array.from({length:size},()=>({l:size,r:-1,n:0}))
 let top=size,bottom=0
 for(const i of largest){
  const u=i%size,v=Math.floor(i/size)
  if(u===x0||u===x1||v===y0||v===y1)return null
  top=Math.min(top,v);bottom=Math.max(bottom,v)
  const row=rows[v]
  row.l=Math.min(row.l,u);row.r=Math.max(row.r,u);row.n++
 }
 const h=bottom+1-top
 if(h<92||largest.length<.075*h*h||largest.length>.265*h*h)return null
 function band(low,high){
  const a=rows.slice(top+Math.round(low*h),top+Math.round(high*h))
  const mean=key=>a.reduce((s,r)=>s+r[key],0)/a.length
  const l=mean('l'),r=mean('r')+1
  return {l,r,c:mid(l,r),w:r-l,n:mean('n')}
 }
 const head=band(.035,.10),chest=band(.19,.235),torso=band(.31,.45),legs=band(.77,.925),feet=band(.95,1)
 const w=chest.w
 if(w<.185*h||w>.35*h||head.w<.21*w||head.w>.61*w||head.n<.65*head.w||
    torso.n<.35*w||torso.w>1.65*w||legs.w<.24*w||legs.w>1.45*w||
    legs.n<.26*legs.w||legs.n>.92*legs.w||
    Math.max(...[head,torso,legs,feet].map(b=>Math.abs(b.c-chest.c)))>.27*w)return null
 let split=0
 for(let j=top+Math.round(.78*h);j<=top+Math.round(.915*h);j++){
  const row=rows[j]
  if(!mask[j*size+Math.floor(mid(row.l,row.r))])split++
 }
 if(split<.085*h)return null
 const point=(u,v)=>[(u-x)/scale,(v-y)/scale]
 return {crown:point(head.c,top),feet:point(feet.c,bottom+1),left:point(chest.l,top+h*.2),right:point(chest.r,top+h*.2)}
}

export async function suggest(canvas){
 stopSuggest()
 try{
  const {width,height}=canvas
  if(width<64||height<128||width/height<.16||width/height>1.93)return null
  const small=document.createElement('canvas')
  small.width=small.height=size
  const ctx=small.getContext('2d',{alpha:false})
  const {x,y,scale}=frame(width,height)
  ctx.fillStyle='#fff'
  ctx.fillRect(x,y,width*scale,height*scale)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(canvas,x,y,width*scale,height*scale)
  const bytes=ctx.getImageData(0,0,size,size).data
  const rgb=new Uint8Array(size*size*3)
  for(let i=0,j=0;i<bytes.length;i+=4){rgb[j++]=bytes[i];rgb[j++]=bytes[i+1];rgb[j++]=bytes[i+2]}
  small.width=small.height=0
  const values=await predict(rgb.slice())
  if(values===false)return null
  // A low confidence inference is a rejection. Use the plain backdrop
  // estimator only when the browser cannot run the model at all.
  return values?projectPose(values,width,height):silhouette(rgb,width,height)
 }catch{return null}
}
