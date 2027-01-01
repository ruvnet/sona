// Heart Rate Service 1.0, section 3.1.1. Device reports only.
export function heart(v){
 if(!v||v.byteLength<2)return null
 const f=v.getUint8(0),wide=f&1,offset=2+wide+((f&8)?2:0)
 if(f&224||v.byteLength<offset||(f&16?v.byteLength<offset+2||(v.byteLength-offset)%2:v.byteLength!==offset))return null
 const bpm=wide?v.getUint16(1,true):v.getUint8(1)
 if(!bpm||(f&6)===4)return null
 return {bpm,contact:!!(f&4)}
}
export function acceleration(e){
 const a=e.acceleration
 if(!e.isTrusted||!a||![a.x,a.y,a.z].every(Number.isFinite))return null
 return Math.hypot(a.x,a.y,a.z)
}
export function brightness(pixels){
 let sum=0
 for(let i=1;i<pixels.length;i+=4)sum+=pixels[i]
 return sum/(pixels.length/4)
}
export function lines(){
 let tail='',prior=-1,width=0,total=0
 const data=[]
 return chunk=>{
  const parts=(tail+chunk).split('\n')
  tail=parts.pop()
  if(tail.length>65536)throw Error()
  for(const line of parts){
   if(!line.trim())continue
   const {timestamp:t,subcarriers:a}=JSON.parse(line)
   if(!Number.isFinite(t)||t<0||t>1e11||t<=prior||!Array.isArray(a)||!a.length||a.length>2048||width&&width!==a.length||!a.every(x=>Number.isFinite(x)&&x>=0&&x<1e12))throw Error()
   if((total+=line.length+1)>4000000||(data.length+1)*a.length>1500000||data.length>=12000)throw Error()
   prior=t;width=a.length;data.push({t,a})
  }
  return data
 }
}
export async function monitor(signal,emit,fail){
 const d=await navigator.bluetooth.requestDevice({filters:[{services:['heart_rate']}]})
 if(signal.aborted)return
 const disconnect=()=>d.gatt.disconnect()
 signal.addEventListener('abort',disconnect,{once:true})
 d.addEventListener('gattserverdisconnected',()=>fail('Monitor disconnected.'),{signal})
 const server=await d.gatt.connect()
 if(signal.aborted)return disconnect()
 const s=await server.getPrimaryService('heart_rate')
 if(signal.aborted)return
 const c=await s.getCharacteristic('heart_rate_measurement')
 if(signal.aborted)return
 c.addEventListener('characteristicvaluechanged',e=>{
  if(!e.isTrusted)return
  const h=heart(c.value)
  if(!h)return fail('No valid heart rate or sensor contact. Check the monitor.')
  emit(h.bpm,h.contact?'Contact detected':'Contact unreported')
 },{signal})
 await c.startNotifications()
}
export async function camera(signal,emit,fail){
 const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:320},height:{ideal:240}}})
 const video=document.createElement('video'),canvas=document.createElement('canvas')
 let frame
 function close(){video.cancelVideoFrameCallback?.(frame);media.getTracks().forEach(t=>t.stop());video.srcObject=null;canvas.width=1}
 if(signal.aborted)return close()
 signal.addEventListener('abort',close,{once:true})
 const track=media.getVideoTracks()[0]
 for(const event of ['ended','mute'])track.addEventListener(event,()=>fail('Camera interrupted.'),{signal})
 video.muted=true;video.playsInline=true;video.srcObject=media
 await video.play()
 if(signal.aborted)return
 canvas.width=canvas.height=16
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 function read(){
  if(signal.aborted)return
  try{
   const w=video.videoWidth,h=video.videoHeight
   if(w&&h&&video.readyState>=2){
    ctx.drawImage(video,w*.375,h*.375,w*.25,h*.25,0,0,16,16)
    emit(brightness(ctx.getImageData(0,0,16,16).data))
   }
   if(!signal.aborted)frame=video.requestVideoFrameCallback(read)
  }catch{fail('Camera frame unavailable.')}
 }
 frame=video.requestVideoFrameCallback(read)
}
export async function serial(signal,emit,rate){
 const port=await navigator.serial.requestPort()
 if(signal.aborted)return
 await port.open({baudRate:rate})
 let reader
 try{
  if(signal.aborted)return
  reader=port.readable.getReader()
  signal.addEventListener('abort',()=>reader.cancel().catch(()=>{}),{once:true})
  const decoder=new TextDecoder(),feed=lines()
  let n=0
  while(!signal.aborted){
   const {done,value}=await reader.read()
   if(signal.aborted)return
   if(done)throw Error()
   const data=feed(decoder.decode(value,{stream:true}))
   if(data.length>n){n=data.length;emit(data)}
  }
 }finally{reader?.releaseLock();await port.close()}
}

// Only copy baseline and new frames. The Rust replay kernel overwrites its input.
export function liveField(w,k){
 let p,capacity=0
 const data={t:[],values:[],base:k,kind:'usb'}
 return rows=>{
  const width=rows[0].a.length
  const skip=Math.max(k,data.t.length),n=k+rows.length-skip
  if(rows.length<=k||n<=k)return null
  if(n>capacity){
   capacity=Math.min(12000,Math.floor(1500000/width),Math.max(n,capacity*2,128))
   p=w.reserve(width*capacity)
  }
  const buffer=new Float32Array(w.memory.buffer,p,n*width)
  for(let j=0;j<n;j++)buffer.set(rows[j<k?j:skip+j-k].a,j*width)
  w.replay(p,n,width,k)
  const out=new Float32Array(w.memory.buffer,p,n)
  for(let i=data.t.length;i<rows.length;i++){
   data.t.push(rows[i].t-rows[0].t)
   data.values.push(out[i<k?i:i-skip+k])
  }
  data.width=width
  return data
 }
}
