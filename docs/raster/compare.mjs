// Paired review of the real six layer atlas with a fixed selection and changing camera.
import { registerHooks } from 'node:module'
import { readFile } from 'node:fs/promises'

import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'
import { SoftwareRenderer } from '../../dist/cpu.js'
import { defaults,prepare } from '../../dist/data.js'

const source=await readFile(new URL('../baseline/cpu.js',import.meta.url))
const {SoftwareRenderer:Base}=await import('data:text/javascript;base64,'+source.toString('base64'))
registerHooks({resolve(specifier,context,nextResolve){
  const aliases={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
  const file=aliases[specifier]
  return nextResolve(file?new URL('../../dist/vendor/'+file,import.meta.url).href:specifier,context)
}})
const { GLTFLoader }=await import('../../dist/vendor/gltf.js')
const { Engine,V,palette,joinMeshes }=await import('../../dist/engine.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const engine=new Engine({})
engine.studio=false;engine.setLook("atlas") // Compare classic lighting with the historical rasterizer.
const width=1400,height=1000
engine.w=width
engine.h=height
engine.cpu=true
const pair=[Base,SoftwareRenderer].map(R=>{
  const r=new R({canvas:{getContext:()=>({
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    putImageData(){}
  })}})
  r.setSize(width,height)
  return r
})
const folder=new URL('../../dist/models/',import.meta.url)
const items=prepare(JSON.parse(await readFile(new URL('index.json',folder))))
const layers={}
const full=process.argv.includes('--full')
let triangles=0
for (const [name,[label,on,alpha]] of Object.entries(defaults)) {
  layers[name]={name:label,on,alpha}
  if(!on)continue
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
  triangles+=batched.index.count/3
}
const heart=items.find(m=>m.name==='Heart')
const lung=items.find(m=>m.name==='Right lung')
engine.sync(layers,heart,false)
const poses={
  body:{target:V(0,.87,0),yaw:0,pitch:0,panX:0,panY:0,scale:530},
  torso:{target:V(0,1.26,0),yaw:0,pitch:0,panX:0,panY:0,scale:970},
  lung:{target:V(...lung.center),yaw:-38,pitch:5,panX:0,panY:-84,scale:413.5/Math.max(...lung.max.map((n,i)=>n-lung.min[i]))}
}
let frames=0
const count=Number(process.env.N||21)
const fixed=v=>Number(v.toFixed(2))
function check(pose,i,mode,times) {
  for (const k of i%2?[1,0]:[0,1]) {
    engine.renderer=pair[k]
    const start=performance.now()
    engine.orient(pose)
    engine.draw(mode)
    const ms=performance.now()-start
    if(times)times[k].push(ms)
  }
  assert.equal(Buffer.compare(...pair.map(r=>Buffer.from(r.pixels.buffer))),0,'Pixel mismatch in frame '+frames)
  frames++
}
console.log({node:process.version,full,triangles})
for(const [name,base] of Object.entries(poses)){
  const times=[[],[]]
  for(let i=-4;i<count;i++){
    const pose={...base,yaw:base.yaw+2*i,pitch:base.pitch+i*.3}
    check(pose,i,true,i>=0?times:null)
  }
  times.forEach(t=>t.sort((x,y)=>x-y))
  const [a,b]=times.map(t=>t.at(Math.floor((t.length-1)*.5)))
  const p95=times.map(t=>fixed(t.at(Math.ceil(t.length*.95)-1)))
  console.log(name,{baseline:fixed(a),candidate:fixed(b),ratio:fixed(a/b),p95,n:count})
}
if(!process.argv.includes('--quick')){
  let j=0
  for(const [key,axis,limit] of [['natural','x',0],['xray','y',1.3],['atlas','z',0]]){
    engine.setLook(key)
    engine.section(axis,limit)
    for(const mode of [true,'motion',false]){
      check({...poses.lung,yaw:123*j,pitch:-14*j,panY:(j-4)*101,panX:92*j},j++,mode)
    }
  }
  engine.section(null)
  // Cross both edges while updating a cached batch, then exercise partial ranges.
  const organ=engine.parts.organs
  for (const [key,value] of Object.entries(engine.parts)) value.visible=(key==='organs')
  engine.highlight.visible=false
  const geo=organ.geometry
  const attr=geo.attributes.position
  organ.frustumCulled=false
  for(const dx of [2,-2]){
    geo.translate(dx,0,0)
    assert(attr.version>0)
    check(poses.lung,j++,true)
    if(dx>0)assert(!pair[1].pixels.some(Boolean))
    else assert(pair[1].pixels.some(Boolean))
  }
  geo.setDrawRange(3,Math.floor(geo.index.count/6)*3)
  check(poses.torso,j++,true)
  geo.setDrawRange(0,Infinity)
  engine.sync(layers,heart,true)
  check(poses.torso,j++,false)
}
console.log(frames,'paired frames matched in all channels')
