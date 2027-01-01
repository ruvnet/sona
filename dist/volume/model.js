import {locate} from '../mri/volume.js'
import {windowModel} from '../mri/window.js'
export async function prepare(vol,wasm,signal,notify=()=>{}){
 const {dim,step}=vol,limit=208
 if(dim.some(d=>d<2)||!step.every(v=>v>0&&Number.isFinite(v)))throw Error('A 3D grid with spacing is required.')
 const ext=step.map((s,i)=>dim[i]*s),size=Math.max(...ext)
 if(!Number.isFinite(size)||Math.min(...ext)/size<.0001)throw Error('Unsupported sampling geometry.')
 const shape=dim.map(n=>Math.min(limit,n)),[w,h,d]=shape
 const scale=shape.map((n,i)=>n*size/ext[i])
 const win=windowModel(vol).options.auto
 const low=win.center-win.width/2,span=Math.max(1,win.width-1)
 const src=wasm.reserve(Math.ceil(w*h*d/2)),pixels=wasm.reserve(512**2),ids=wasm.reserve(512**2),depth=wasm.reserve(512**2),stage=wasm.reserve(512**2),pal=wasm.reserve(256),basis=wasm.reserve(12)
 const buf=wasm.memory.buffer,data=new Uint16Array(buf,src,w*h*d),colors=new Uint32Array(buf,pal,256)
 const labels=vol.segments?.rows||[]
 if(labels.some(r=>r.id>255))throw Error('Use the slice viewer for label IDs above 255.')
 for(const {id,rgb:[r,g,b]} of labels)colors[id]=r|(g<<8)|(b<<16)
 const coords=shape.map((n,k)=>Array.from({length:n},(_,i)=>Math.round(i*(dim[k]-1)/(n-1))))
 const resolve=i=>[coords[0][i%w],coords[1][Math.floor(i/w)%h],coords[2][Math.floor(i/w/h)]]
 const focus=new Map()
 let j=0
 for(let z=0;z<d;z++){
  if(z%16===0){
   if(signal?.aborted)throw Error('Closed')
   notify(Math.round(100*z/d));await new Promise(r=>setTimeout(r,0))
  }
  for(let y=0;y<h;y++)for(let x=0;x<w;x++,j++){
   const i=locate(vol,coords[0][x],coords[1][y],coords[2][z])
   if(i<0)continue
   const raw=vol.values[i],v=raw*vol.slope+vol.bias
   const l=vol.segments?.values[i]||0
   const q=Number.isFinite(v)&&raw!==vol.padding?Math.max(1,Math.min(255,Math.round(254*(v-low)/span)+1)):0
   data[j]=q|(l<<8)
   if(l){
    let b=focus.get(l)
    if(!b){b=[x,y,z,x,y,z];focus.set(l,b)}
    if(x<b[0])b[0]=x;if(y<b[1])b[1]=y;if(z<b[2])b[2]=z
    if(x>b[3])b[3]=x;if(y>b[4])b[4]=y;if(z>b[5])b[5]=z
   }
  }
 }
 const toValue=q=>low+span*(q-1)/254
 function view({yaw=0,pitch=0,mode=0,level=80,label=0,clip=0,zoom=1},n=384,fast=false){
  if(!Number.isInteger(n)||n<1||n>512||![yaw,pitch,zoom,clip,level].every(Number.isFinite)||zoom<=0||zoom>4||clip<0||clip>100)throw Error('Invalid view')
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180,s=Math.sin(a),c=Math.cos(a),t=Math.sin(b),u=Math.cos(b)
  const right=[-c,s,0],up=[-s*t,-c*t,u],direction=[-s*u,-c*u,-t]
  const axis=v=>v.map((x,i)=>x*scale[i]/(n*.90*zoom))
  const dir=direction.map((x,i)=>x*scale[i]),stride=Math.max(...dir.map(Math.abs)),ray=dir.map(x=>x/stride)
  const box=mode===2&&label?focus.get(label):null
  const center=box?shape.map((_,i)=>(box[i]+box[i+3]+1)/2):[w/2,h/2,d/2]
  new Float32Array(buf,basis,12).set([...axis(right),...axis(up),...ray,...center])
  const cut=Math.max(1,Math.round(h*(1-clip/100)))
  wasm.cast(src,pixels,ids,depth,stage,pal,basis,n,w,h,d,mode,level,label,cut,fast?1.25:.52)
  const picks=new Uint32Array(buf,ids,n*n)
  return {visible:picks.some(i=>i!==0),rgba:new Uint8ClampedArray(buf,pixels,n*n*4),n,pick(x,y){
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=n||y>=n)return null
    const k=picks[y*n+x]-1
    if(k<0)return null
    const point=resolve(k),index=locate(vol,...point)
    return {point,index,value:vol.values[index]*vol.slope+vol.bias,label:vol.segments?.values[index]||0}
  }}
 }
 function fit(label){
  const b=focus.get(label)
  if(!b)return 1
  const diameter=Math.hypot(...shape.map((_,i)=>(b[i+3]-b[i]+1)/scale[i]))
  return Math.max(.6,Math.min(2.5,Math.floor(100/diameter)/100))
 }
 return {view,shape,toValue,labels,fit,defaultLevel:vol.intensityUnit==='HU'?Math.max(2,Math.min(250,Math.round((280-low)*254/span)+1)):80}
}
