import {makeFilter} from './filter.js'

const size=192,channels=size*size*3
const video=source=>'videoWidth' in source
const dims=source=>video(source)?[source.videoWidth,source.videoHeight]:[source.width,source.height]

// Keep at most one frame in flight. Invoke stop() before replacing the source.
// The caller owns and closes the media stream and may pause its video element.
export async function createTracker(source,{onPose,onError,fps=30}={}){
 if(!source||typeof onPose!=='function')throw TypeError('A frame source and pose callback are required')
 const tiny=document.createElement('canvas')
 tiny.width=tiny.height=size
 const ctx=tiny.getContext('2d',{alpha:false,willReadFrequently:true})
 if(!ctx)throw Error('Frame capture is unavailable')
 const worker=new Worker(new URL('../../photo/pose/worker.js',import.meta.url))
 const filter=makeFilter()
 const interval=1000/Math.min(60,Math.max(1,Number(fps)||30))
 let stopped=false,raf=0,timer=0,backend='',started=-Infinity,w=0,h=0,mediaTime=-1
 let rgb=new Uint8Array(channels)
 function stop(){
  if(stopped)return
  stopped=true;cancelAnimationFrame(raf);clearTimeout(timer)
  worker.onmessage=worker.onerror=worker.onmessageerror=null
  worker.terminate()
  tiny.width=tiny.height=0;rgb=null
  window.removeEventListener('pagehide',stop)
 }
 function fail(){
  if(stopped)return
  stop()
  onError?.(Error('Local pose tracking stopped. Check the video and try again.'))
 }
 function send(data,ms,transfer=[]){
  timer=setTimeout(fail,ms)
  try{worker.postMessage(data,transfer)}catch{fail()}
 }
 function schedule(){
  if(!stopped)raf=requestAnimationFrame(capture)
 }
 function capture(){
  if(stopped)return
  const now=performance.now()
  if(document.hidden||now-started<interval-1.5)return schedule()
  const [width,height]=dims(source)
  if(!(width>0&&height>0))return schedule()
  if(video(source)){
   // Works for visually hidden videos whose frame callback may be suspended.
   if(source.readyState<2||source.currentTime===mediaTime)return schedule()
   mediaTime=source.currentTime
  }
  started=now;w=width;h=height
  const scale=size/Math.max(w,h),x=(size-w*scale)/2,y=(size-h*scale)/2
  try{
   ctx.fillStyle='#000';ctx.fillRect(0,0,size,size)
   ctx.fillStyle='#fff';ctx.fillRect(x,y,w*scale,h*scale)
   ctx.drawImage(source,x,y,w*scale,h*scale)
   const bytes=ctx.getImageData(0,0,size,size).data
   for(let i=0,j=0;i<bytes.length;i+=4){rgb[j++]=bytes[i];rgb[j++]=bytes[i+1];rgb[j++]=bytes[i+2]}
   send({type:'live',rgb},5000,[rgb.buffer])
  }catch{fail()}
 }
 worker.onmessage=({data})=>{
  if(stopped)return
  clearTimeout(timer)
  if(!backend){
   if(data?.status!=='ready'||!['wasm','cpu'].includes(data.backend))return fail()
   backend=data.backend
  }else{
   if(!(data?.rgb instanceof Uint8Array)||data.rgb.length!==channels)return fail()
   rgb=data.rgb
   const [width,height]=dims(source)
   if(!document.hidden&&width===w&&height===h){
    const pose=filter(data.values,w,h,started)
    if(!pose)return fail()
    try{onPose({...pose,ms:performance.now()-started,backend})}catch{return fail()}
   }
  }
  schedule()
 }
 worker.onerror=e=>{e.preventDefault();fail()}
 worker.onmessageerror=fail
 window.addEventListener('pagehide',stop)
 send({type:'warm'},20000)
 return {stop}
}
