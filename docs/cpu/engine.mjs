// Exercise the same batched geometry, materials, and camera as the interactive
// study. This test excludes GPU work, network, the DOM, and browser compositing.
import { registerHooks } from 'node:module'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'
import { SoftwareRenderer } from '../../dist/cpu.js'
import { defaults,prepare } from '../../dist/data.js'

registerHooks({resolve(specifier,context,nextResolve){
  const aliases={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
  const file=aliases[specifier]
  return nextResolve(file?new URL('../../dist/vendor/'+file,import.meta.url).href:specifier,context)
}})
const { GLTFLoader }=await import('../../dist/vendor/gltf.js')
const { Engine,V,palette,joinMeshes }=await import('../../dist/engine.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const engine=new Engine({})
const width=1400,height=1000
engine.w=width
engine.h=height
engine.cpu=true
engine.renderer=new SoftwareRenderer({canvas:{getContext:()=>({
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData(){}
})}})
engine.renderer.setSize(width,height)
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
const heart=items.find(m=>m.name==='Heart')
assert(heart)
const state={target:V(0,1.26,0),yaw:0,pitch:0,panX:0,panY:0,scale:970}
engine.sync(layers,heart,false)
console.log({full,triangles})
const visible=()=>engine.renderer.pixels.reduce((n,p)=>n+(p!==0),0)
for (const moving of [true,'motion',false]) {
  const times=[]
  for(let i=0;i<12;i++) {
    const t=performance.now()
    engine.orient({...state,yaw:i*2})
    engine.draw(moving)
    times.push(performance.now()-t)
  }
  assert(visible()>1000)
  console.log({moving,visible:visible(),medianMs:times.slice(3).sort((a,b)=>a-b)[4].toFixed(1)})
}
engine.orient(state)
engine.draw(false)
const whole=visible()
function colors(){
 let red=0,blue=0
 for(const pixel of engine.renderer.pixels){
  const delta=(pixel&255)-((pixel>>>16)&255)
  if(delta>25)red++
  if(delta< -25)blue++
 }
 return {red,blue}
}
const base=colors()
const shape=engine.highlight.geometry
for(const key of ['natural','xray','atlas']){
 engine.setLook(key)
 engine.draw(false)
 assert.equal(engine.highlight.geometry,shape)
 const counts=colors()
 if(key==='xray')assert(counts.red===0&&counts.blue>base.blue)
 if(key==='natural')assert(counts.red>base.red*1.5)
 if(key==='atlas')assert.deepEqual(counts,base)
}
assert.throws(()=>engine.setLook('invalid'),RangeError)
assert.equal(engine.look,'atlas')
engine.section('x',0)
engine.draw(false)
assert(visible()>whole*.4 && visible()<whole*.6)
engine.section(null)
for(let yaw of [0,180]){
 engine.orient({...state,yaw})
 engine.section('x',0)
 engine.draw(false)
 const partial=visible()
 assert(partial<.6*whole && partial>.4*whole)
 for(let i=0;i<width*height;i++){
  const x=i%width
  if((yaw===0?x>=width/2:x<width/2))assert.equal(engine.renderer.pixels[i],0)
 }
}
engine.section(null)
engine.orient(state)
const point=engine.project(V(...heart.center))
const pick=engine.pick(...point,'organs')
const picked=items.find(m=>m.id===pick)
assert.equal(picked?.layer,'organs')
engine.sync(layers,heart,true)
engine.draw(false)
const alone=visible()
assert(alone>100 && alone<whole)
const pixel=(engine.renderer.pixels[Math.floor(point[1])*width+Math.floor(point[0])])
assert((pixel&255)>((pixel>>>8)&255))
const skull=items.find(m=>m.name==='Skull')
engine.sync(layers,skull,true)
engine.draw(false)
assert(visible()>1000)
for (const layer of Object.values(layers)) layer.on=false
engine.sync(layers,null,false)
engine.draw(false)
assert.equal(visible(),0)
console.log('Passed camera, rendering, cutaway, ray pick, isolated heart, grouped skull, and all layers hidden.')

// A paused chapter must leave the last full resolution image on screen, even
// after a cutaway and an interactive resize while moving between chapters.
const lung=items.find(m=>m.name==='Right lung')
const opacity={skeleton:32,organs:82,veins:14,arteries:16,nerves:22,skin:9,muscles:0}
for(const name in layers){
 layers[name].on=!!opacity[name];layers[name].alpha=opacity[name]
}
engine.w=1363;engine.h=827
engine.renderer.setSize(2181,1323)
engine.section(null)
engine.sync(layers,lung,false)
const span=Math.max(...lung.max.map((n,i)=>n-lung.min[i]))
engine.orient({target:V(...lung.center),yaw:-38,pitch:5,panX:0,panY:-84,scale:413.5/span})
for(const look of ['xray','natural','atlas']){
 engine.setLook(look)
 for(const mode of [true,'motion',false]){
  engine.draw(mode)
  const coverage=visible()/engine.renderer.pixels.length
  console.log(look,mode,coverage)
  assert(coverage>.2)
 }
}
