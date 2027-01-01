// Headless WebGPU and WebGL2 smoke test. See README for native backends.
// A texture stands in for HTMLCanvasElement presentation, preserving the
// engine, TSL shaders, WebGPU pipeline, materials and MultiSample settings.
import { registerHooks } from 'node:module'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import {createCycle} from '../../dist/motion.js'
import { defaults,prepare } from '../../dist/data.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'

const glMode=process.argv.includes('--gl')
if(!glMode){
  const {create,globals}=await import(process.env.DAWN_MODULE||'webgpu')
  Object.assign(globalThis,globals)
  globalThis.navigator.gpu=create(['backend=vulkan'])
}
globalThis.self=globalThis
globalThis.ImageBitmap??=class ImageBitmap{}
let nextFrame
globalThis.requestAnimationFrame=callback=>{nextFrame=callback;return 1}
globalThis.cancelAnimationFrame=()=>{}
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
const T=await import('../../dist/vendor/three.webgpu.min.js')
const { GLTFLoader }=await import('../../dist/vendor/gltf.js')
const { Engine,V,palette,joinMeshes }=await import('../../dist/engine.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

let texture,config
const width=768,height=896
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
const engine=new Engine(host)
if(glMode)engine.mode='lite'
await engine.init(glMode?'gl':'')
assert.equal(engine.backend,glMode?'WebGL 2':'WebGPU')
const device=engine.renderer.backend.device
const uncaught=[]
device?.addEventListener('uncapturederror',evt=>uncaught.push(evt.error.message))
console.log('API',engine.backend,'MSAA samples',engine.renderer.samples)
const folder=new URL('../../dist/models/',import.meta.url)
const items=prepare(JSON.parse(await readFile(new URL('index.json',folder))))
const layers={}
const full=process.argv.includes('--full')
let triangles=0
for (const [name,[label,on,alpha]] of Object.entries(defaults)) {
  layers[name]={name:label,on,alpha}
  const file=name+(full||name==='skin'?'':'-lite')+'.glb'
  const data=await readFile(new URL(file,folder))
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  const meshes=[]
  scene.updateMatrixWorld(true)
  scene.traverse(mesh=>{if (mesh.isMesh)meshes.push(mesh)})
  const batched=joinMeshes(meshes)
  const mesh=new T.Mesh(batched,engine.materials[name])
  mesh.name=name
  mesh.renderOrder=palette[name][2]
  mesh.layers.set(mesh.renderOrder)
  engine.scene.add(mesh)
  engine.parts[name]=mesh
  if(on) triangles+=batched.index.count/3
}
console.log({full,triangles})
const state={target:V(0,1.26,0),yaw:0,pitch:0,panX:0,panY:0,scale:865}
const heart=items.find(m=>m.name==='Heart')
const skull=items.find(m=>m.name==='Skull')
const w=canvas.width,h=canvas.height
const stride=Math.ceil(w/64)*256
console.log({w,h})
const readback=device?.createBuffer({size:stride*h,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
async function capture(name,selection,isolate=false,yaw=0){
  device?.pushErrorScope('validation')
  nextFrame?.(performance.now())
  if(!name.startsWith('Learning'))engine.sync(layers,selection,isolate)
  engine.orient({...state,yaw})
  engine.draw(false)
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
  if(name==='Heart') {
    const [x,y]=engine.project(V(...heart.center))
    const i=4*(Math.floor(x*w/width)+Math.floor(y*h/height)*w)
    assert(bytes[i+3] && bytes[i+r]>bytes[i+2-r]+25,'Selected heart does not align with projected center')
  }
  return isolate&&(selection===heart||name.startsWith('Learning'))?{coverage,red,blue,bytes}:{coverage,red,blue}
}
try {
  const body=await capture('Default',heart)
  assert(body.coverage>40000 && body.red>1000 && body.blue>1000)
  const picked=engine.pick(...engine.project(V(...heart.center)),'organs')
  assert.equal(items.find(m=>m.id===picked)?.layer,'organs')
  engine.setLook('natural')
  const warm=await capture('Natural',heart)
  assert(warm.red>1.5*body.red)
  engine.setLook('xray')
  const xray=await capture('Xray',heart)
  assert(xray.red===0 && xray.blue>body.blue)
  engine.setLook('atlas')
  const restored=await capture('Atlas restored',heart)
  assert.deepEqual(body,restored)
  if(process.argv.includes('--budget')&&device){
    // Isolate pixel cost from the timing policy. Force each tier at matched poses.
    const times=[[],[]]
    let referencePick
    for(let i=-1;i<6;i++)for(const tier of (i%2?[2,0]:[0,2])){
      nextFrame?.(performance.now())
      engine.orient({...state,yaw:i*4})
      engine.probe.budget.level=tier
      const t=performance.now()
      engine.draw(true)
      await device.queue.onSubmittedWorkDone()
      if(i>=0)times[tier/2].push(+(performance.now()-t).toFixed(2))
      assert.equal(canvas.width,Math.round(w*(tier?.7:1)))
      const hit=engine.pick(...engine.project(V(...heart.center)),'organs')
      if(tier===(i%2?2:0))referencePick=hit
      else assert.equal(hit,referencePick)
    }
    console.log('Paired motion ms',JSON.stringify(times))
    assert.deepEqual(await capture('Restored after motion',heart),body)
    assert.equal(canvas.width,w)
  }
  engine.section('x',0)
  const section=await capture('Cutaway',heart)
  assert(section.coverage>body.coverage*.4 && section.coverage<body.coverage*.6)
  engine.section(null)
  const isolated=await capture('Heart',heart,true)
  assert(isolated.coverage>1000 && isolated.coverage<body.coverage)
  assert(isolated.red>isolated.blue)
  const cycle=createCycle(engine.highlight,heart)
  cycle.update(.32)
  const contracted=await capture('Peak contraction',heart,true)
  assert(contracted.coverage<isolated.coverage*.95 && contracted.coverage>isolated.coverage*.65)
  let changed=0
  const rest=new Uint32Array(isolated.bytes.buffer),peak=new Uint32Array(contracted.bytes.buffer)
  for(let i=0;i<rest.length;i++)if(rest[i]!==peak[i])changed++
  assert(changed>isolated.coverage*.1)
  cycle.restore()
  const relaxed=await capture('Heart restored',heart,true)
  assert(Buffer.from(isolated.bytes).equals(Buffer.from(relaxed.bytes)),'Restored heart must reproduce every original pixel')
  console.log('Heart cycle changed',changed,'pixels, restored exactly')
  {
  const {learningScene}=await import('../../dist/learn/scene.js')
  const stomach=items.find(m=>m.name==='Stomach')
  const base=await capture('Atlas',stomach)
  const learn=learningScene(engine)
  const entries=['Spleen','Trachea','Pancreas','Liver','Rib cage'].map(name=>items.find(m=>m.name===name)).filter(Boolean).map(part=>({part,color:'#1461dd',rim:'#74aaff',order:1,opacity:.75}))
  entries.push({part:stomach,color:'#fd4030',rim:'#ff805c',order:2,selected:true})
  learn.show(entries)
  assert(learn.solo())
  const put=await capture('Learning',stomach,true)
  assert(put.red>1000&&put.blue>1000)
  assert.equal(learn.pick(...engine.project(V(...stomach.center))),stomach.id)
  const {createBodyCycle}=await import('../../dist/learn/cycles.js')
  const cycle=createBodyCycle(learn.solo(),stomach)
  cycle.update(.42)
  const wave=await capture('Learning wave',stomach,true)
  assert(Buffer.from(wave.bytes).compare(Buffer.from(put.bytes)))
  cycle.restore()
  const restored=await capture('Learning rest',stomach,true)
  assert(Buffer.from(restored.bytes).equals(Buffer.from(put.bytes)))
  engine.section('x',0)
  const clip=await capture('Learning clip',stomach,true)
  assert(clip.coverage>1000&&clip.coverage<put.coverage)
  engine.section(null)
  learn.show(entries)
  const back=await capture('Learning back',stomach,true)
  assert(Buffer.from(back.bytes).equals(Buffer.from(put.bytes)))
  learn.clear()
  assert.deepEqual(await capture('Atlas restored',stomach),base)
  const {entryList}=await import('../../dist/learn/model.js')
  const brain=items.find(m=>m.name==='Brain')
  state.target=V(...brain.center)
  state.scale=3700
  for(const [name,deep] of [['Left precentral gyrus',false],['Left hippocampus',true]]){
    const part=items.find(m=>m.name===name)
    const sceneEntries=entryList({mode:'brain',m:part,deep,items})
    learn.show(sceneEntries)
    const image=await capture('Learning '+name,stomach,true,40)
    let count=0
    const r=config?.format.startsWith('bgra')?2:0
    for(let i=0;i<image.bytes.length;i+=4)if(image.bytes[i+r]>180&&image.bytes[i+1]>135&&image.bytes[i+2-r]<140&&image.bytes[i+3]>225)count++
    console.log(name,sceneEntries.length,engine.scene.children.filter(m=>m.visible).length,'gold',count)
    assert.ok(count>100)
  }
  learn.clear()
  console.log('Passed',engine.backend,'learning scene')
  state.target=V(0,1.26,0)
  state.scale=865
  }
  const cranium=await capture('Skull',skull,true,35)
  assert(cranium.coverage>1000 && cranium.blue>cranium.red)
  layers.muscles.on=true
  const rotated=await capture('Rotated muscles',null,false,70)
  assert(rotated.coverage>10000 && rotated.red>1000)
  for(const layer of Object.values(layers))layer.on=false
  const hidden=await capture('Empty',null)
  assert.equal(hidden.coverage,0)
  console.log('Passed',engine.backend,'draw, cutaway, selection, rotation, muscle switch and all layers hidden.')
}finally{
  readback?.destroy()
  texture?.destroy()
  engine.renderer.dispose()
  device?.destroy()
  gl?.destroy()
  delete navigator.gpu
}
