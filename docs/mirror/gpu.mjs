// Headless WebGPU and WebGL2 smoke test. See gpu.md for native backends.
// A texture stands in for HTMLCanvasElement presentation, preserving the
// engine, TSL shaders, WebGPU pipeline, materials and MultiSample settings.
import { registerHooks } from 'node:module'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import {checkRecord} from '../../dist/mirror/records.js'
import {fitPose} from '../../dist/mirror/fit.js'


const glMode=process.argv.includes('--gl')
if(!glMode){
  const {create,globals}=await import(process.env.DAWN_MODULE||'webgpu')
  Object.assign(globalThis,globals)
  globalThis.navigator.gpu=create(['backend=vulkan'])
}
globalThis.self=globalThis
globalThis.ImageBitmap??=class ImageBitmap{}
const frames=new Map()
let ticket=0
globalThis.requestAnimationFrame=callback=>{frames.set(++ticket,callback);return ticket}
globalThis.cancelAnimationFrame=id=>frames.delete(id)
function advance(){
  const batch=[...frames.values()]
  frames.clear()
  for(const fn of batch)fn(performance.now())
}
globalThis.devicePixelRatio=1
if(!glMode){
  const adapter=await navigator.gpu.requestAdapter({featureLevel:'compatibility'})
  assert(adapter,'No Vulkan adapter found')
  console.log(adapter.info.description)
}

registerHooks({resolve(specifier,context,nextResolve){
  const aliases={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
  const file=aliases[specifier]
  return nextResolve(file?new URL('../../dist/vendor/'+file,import.meta.url).href:specifier,context)
}})
let texture,config
const width=390,height=760
const context={
  configure(options){config=options},
  getCurrentTexture(){
    const {device,format,usage}=config
    if(!texture||texture.width!==canvas.width||texture.height!==canvas.height){
      texture?.destroy()
      texture=device.createTexture({size:[canvas.width,canvas.height],format,usage})
    }
    return texture
  }
}
let gl
if(glMode) {
  const pkg=await import(process.env.GLES_MODULE||'node-gles-webgl2')
  gl=pkg.default.createWebGLRenderingContext({width,height,majorVersion:3,minorVersion:0})
  console.log(gl.getParameter(gl.VERSION))
  // Native addon handles are integers. WebGL framebuffers have object identity.
  const native=gl
  gl=new Proxy({}, {get(_,key){
    // The addon accepts a three argument call. Apply WebGL2 source range parameters explicitly.
    if(key==='bufferSubData')return (target,offset,array,start=0,count=0)=>native.bufferSubData(target,offset,array.slice(start,count?start+count:undefined))
    if(key==='createFramebuffer')return ()=>({id:native.createFramebuffer()})
    if(key==='bindFramebuffer')return (target,fbo)=>native.bindFramebuffer(target,fbo?.id??fbo)
    if(key==='deleteFramebuffer')return fbo=>native.deleteFramebuffer(fbo?.id??fbo)
    if(key==='canvas')return canvas
    return typeof native[key]==='function'?native[key].bind(native):native[key]
  }})
}
const canvas={width,height,style:{},addEventListener(){},removeEventListener(){},getContext(type){assert.equal(type,glMode?'webgl2':'webgpu');return glMode?gl:context}}
if(gl)gl.canvas=canvas
context.canvas=canvas
globalThis.document={createElement(name){assert.equal(name,'canvas');return canvas}}
const host={clientWidth:width,clientHeight:height,replaceChildren(){}}
globalThis.location={search:glMode?'?renderer=gl':''}
globalThis.ResizeObserver=class {observe(){} disconnect(){}}
globalThis.ProgressEvent=class {constructor(type,init){this.type=type;Object.assign(this,init)}}
const StandardRequest=globalThis.Request
globalThis.Request=class extends StandardRequest {
  constructor(input,init){super(new URL(input,'https://local.invalid/'),init)}
}
globalThis.fetch=async request=>{
  const url=new URL(request.url)
  assert.equal(url.origin,'https://local.invalid')
  assert.match(url.pathname,/^\/models\/[a-z]+-lite\.glb$/)
  const data=await readFile(new URL('../../dist'+url.pathname,import.meta.url))
  return new Response(data,{headers:{'Content-Length':String(data.length),'Content-Type':'model/gltf-binary'}})
}
const {makeStage}=await import('../../dist/mirror/stage.js')
const sample=checkRecord(JSON.parse(await readFile(new URL('../../dist/mirror/instant/example.json',import.meta.url))))
// Dawn configures the presentation texture on first use. Capture the device
// created by the unmodified renderer so validation surrounds the first frame.
const {Engine}=await import('../../dist/engine.js')
const original=Engine.prototype.init
let device,stats
Engine.prototype.init=async function(...args){
  await original.apply(this,args)
  device=this.renderer.backend?.device
}
const ink={getContext(){return {setTransform(){},clearRect(){}}}}
const stage=await makeStage(host,ink,value=>stats=value,(reason,err)=>{throw err})
Engine.prototype.init=original
const uncaught=[]
device?.addEventListener('uncapturederror',evt=>uncaught.push(evt.error.message))
if(!glMode)assert(device)
const w=canvas.width,h=canvas.height
const stride=Math.ceil(w/64)*256
console.log({w,h})
const readback=device?.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
async function capture(name){
  device?.pushErrorScope('validation')
  advance()
  assert.equal(stats?.backend,glMode?'WebGL 2':'WebGPU')
  const bytes=new Uint8Array(w*h*4)
  if(gl){
    const raw=new Uint8Array(w*h*4)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,raw)
    assert.equal(gl.getError(),gl.NO_ERROR)
    for(let y=0;y<h;y++) bytes.set(raw.subarray(4*w*y,4*w*(y+1)),4*w*(h-y-1))
  }else{
    const cmd=device.createCommandEncoder()
    cmd.copyTextureToBuffer({texture},{buffer:readback,bytesPerRow:stride},{width:w,height:h})
    device.queue.submit([cmd.finish()])
    const error=await device.popErrorScope()
    assert(!error,error?.message)
    await readback.mapAsync(GPUMapMode.READ)
    const mapped=new Uint8Array(readback.getMappedRange())
    for(let row=0;row<h;row++)bytes.set(mapped.subarray(row*stride,row*stride+4*w),4*w*row)
    readback.unmap()
  }
  const r=config?.format.startsWith('bgra')?2:0
  let coverage=0,red=0,blue=0
  for(let i=0;i<bytes.length;i+=4){
    if(bytes[i+3]===0)continue
    coverage++
    if(bytes[i+r]>bytes[i+2-r]+25)red++
    if(bytes[i+2-r]>bytes[i+r]+25)blue++
  }
  console.log(name,{coverage,red,blue})
  assert.deepEqual(uncaught,[])
  return {coverage,red,blue,bytes}
}
function difference(a,b){
  const x=new Uint32Array(a.bytes.buffer),y=new Uint32Array(b.bytes.buffer)
  let n=0
  for(let i=0;i<x.length;i++)n+=Number(x[i]!==y[i])
  return n
}
try{
  await stage.show(sample)
  const front=await capture('Composite')
  assert(front.coverage>10000&&front.red>100&&front.blue>2000)
  let previous=front
  for(const preset of ['skin','muscles','organs','neural','vessels']){
    await stage.setLayer(preset)
    const image=await capture(preset)
    assert(image.coverage>10000&&difference(previous,image)>2000)
    if(preset==='muscles'||preset==='organs')assert(image.red>900)
    previous=image
  }
  await stage.setLayer('skeleton')
  const skeleton=await capture('Skeleton')
  assert(difference(front,skeleton)>2000)
  stage.slice(38)
  const sliced=await capture('Cutaway')
  assert(sliced.coverage>0&&sliced.coverage<skeleton.coverage)
  stage.slice(100)
  assert.equal(difference(skeleton,await capture('Restored')),0)
  host.onkeydown({key:'ArrowRight',preventDefault(){}})
  assert(difference(skeleton,await capture('Rotated'))>2500)
  stage.home()
  assert.equal(difference(skeleton,await capture('Home')),0)
  // Synthetic import target only. This exercises the geometry contract,
  // with two independent triangles and no model inference.
  const groups=[-.45,.15].map((x,i)=>({
    name:'Fixture '+i,vertices:[[x,0,0],[x+.3,0,0],[x,.5,.02]],faces:[[0,1,2]]
  }))
  await stage.show(checkRecord({schema:'soma.anatomy.v1',source:'FASCIA',groups}))
  const pair=await capture('Import fixture')
  stage.select(1)
  const single=await capture('Import selection')
  assert(single.coverage>2000&&Math.abs(single.coverage/pair.coverage-.5)<.03)
  await stage.show(sample)
  assert.equal(difference(skeleton,await capture('Import cleared')),0)
  await stage.liveSource(2/3)
  const b=sample.body
  const ids=[0,1,2,3,4,5,6,7,8,62,41,9,10,11,12,13,14]
  const points=ids.map(i=>[b.points[i][0]/b.width,b.points[i][1]/b.height,.95])
  const rest=fitPose(points,b.width,b.height)
  stage.applyPose(rest,2/3)
  const neutral=await capture('Live rest')
  assert(neutral.blue>3000)
  points[9]=[.86,.19,.98]
  points[7]=[.81,.28,.98]
  stage.applyPose(fitPose(points,b.width,b.height),2/3)
  const lifted=await capture('Live raised arm'),changed=difference(neutral,lifted)
  console.log('Animated pixel delta',changed)
  assert(changed>700)
  // In the frontal reference, the person's left wrist appears on our right.
  const countNearWrist=img=>{
    const scale=Math.min(w/(2/3),h)
    const x=Math.round(w/2+(.86-.5)*scale*(2/3)),y=Math.round(h/2+(.19-.5)*scale)
    let count=0
    for(let j=y-10;j<=y+10;j++)for(let i=x-10;i<=x+10;i++)if(img.bytes[4*(j*w+i)+3])count++
    return count
  }
  const atWrist=countNearWrist(lifted),before=countNearWrist(neutral)
  console.log('Wrist coverage',before,atWrist)
  assert(atWrist>before+30)
  stage.applyPose(rest,2/3)
  assert.equal(difference(neutral,await capture('Live reset')),0)
  stage.applyPose(null,2/3)
  assert.equal((await capture('Tracking lost')).coverage,0)
  console.log('Mirror passed',stats.backend)
}finally{
  stage.destroy()
  readback?.destroy()
  texture?.destroy()
  device?.destroy()
  gl?.destroy()
  delete navigator.gpu
}
