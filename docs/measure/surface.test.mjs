import {test} from 'node:test'
import {strict as assert} from 'node:assert'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import {MeshoptDecoder} from '../../dist/vendor/meshopt_decoder.module.js'
import {prepare,defaults} from '../../dist/data.js'

registerHooks({resolve(name,context,next){
 const aliases={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
 return next(aliases[name]?new URL('../../dist/vendor/'+aliases[name],import.meta.url).href:name,context)
}})
const {GLTFLoader}=await import('../../dist/vendor/gltf.js')
const {Engine,joinMeshes,V}=await import('../../dist/engine.js')
const {createMeasure}=await import('../../dist/measure.js')

class Node {
 constructor(){this.attrs={};this.children=[];this.style={}}
 append(node){this.children.push(node)}
 insertBefore(node){this.children.unshift(node)}
 setAttribute(key,value){this.attrs[key]=String(value)}
}
const stage={parentElement:new Node()}
const dir=new URL('../../dist/models/',import.meta.url)
const data=prepare(JSON.parse(await readFile(new URL('index.json',dir))))
const heart=data.find(m=>m.name==='Heart')
const kidney=data.find(m=>m.name==='Left kidney')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const engine=new Engine(stage)
engine.w=840;engine.h=660
const layers=Object.fromEntries(Object.entries(defaults).map(([k,[name,on,alpha]])=>[k,{name,on,alpha}]))
for(const key of ['organs','skeleton']){
 const file=await readFile(new URL(key+(process.env.SOMA_FULL?'.glb':'-lite.glb'),dir))
 const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
 scene.updateMatrixWorld(true)
 const nodes=[]
 scene.traverse(m=>{if(m.isMesh)nodes.push(m)})
 const mesh=new T.Mesh(joinMeshes(nodes),engine.materials[key])
 mesh.name=key
 mesh.layers.set(key==='organs'?1:3)
 engine.scene.add(mesh)
 engine.parts[key]=mesh
}
globalThis.document={createElementNS:()=>new Node()}
let status,msg
const measure=createMeasure({engine,stage,toast:v=>msg=v,onStatus:v=>status=v})
const svg=stage.parentElement.children[0]
const badge=svg.children[3]
const state={target:V(...heart.center),yaw:0,pitch:0,panX:0,panY:0,scale:2100}
function setup(isolate=false){
 engine.sync(layers,heart,isolate)
 engine.section(null)
 engine.orient(state)
 measure.start('organs',isolate)
}
const first=[391,340],second=[509,350]
test('Model distance uses 3D heart geometry and survives pan, zoom and rotation',()=>{
 setup(true)
 const chest=engine.highlight
 const ray=new T.Raycaster()
 ray.layers.enableAll()
 const [a,b]=[first,second].map(([x,y])=>{
  const point=new T.Vector3(x*2/engine.w-1,1-y*2/engine.h,-1).unproject(engine.camera)
  ray.set(point,new T.Vector3(0,0,-1))
  return ray.intersectObject(chest)[0].point
 })
 assert(measure.pick(...first))
 assert.match(status,/second/)
 assert(measure.pick(...second))
 assert.equal(status,Math.round(a.distanceTo(b)*1000)+' mm · Tap to restart')
 const text=badge.children[1].textContent
 assert.equal(text,Math.round(a.distanceTo(b)*1000)+' mm')
 assert.notEqual(text,Math.round(Math.hypot(first[0]-second[0],first[1]-second[1])/state.scale*1000)+' mm')
 const old=badge.attrs.transform
 engine.orient({...state,yaw:55,scale:3500,panY:41})
 measure.draw()
 assert.notEqual(old,badge.attrs.transform)
 assert.equal(badge.children[1].textContent,text)
 const projected=svg.children[1].attrs.transform.slice(10,-1).split(' ').map(Number)
 assert(projected.every((n,i)=>Math.abs(n-engine.project(a)[i])<.0001))
})
test('Cutaway excludes removed surfaces, then invalidates existing anchors',()=>{
 setup(true)
 assert(measure.pick(...first))
 const x=V(...heart.center).x
 engine.section('x',x)
 assert.equal(measure.pick(...second),false)
 assert.match(msg,/isolated/)
 assert.match(status,/second/)
 engine.section('x',heart.min[0]-.01)
 measure.draw()
 assert.equal(svg.style.display,'none')
 assert.match(status,/first/)
 assert.equal(measure.pick(...first),false)
})
test('Isolated picks never hit surrounding organs. A third tap restarts.',()=>{
 setup(true)
 engine.orient({...state,scale:1050})
 const kidneyPoint=engine.project(V(...kidney.center))
 assert(!measure.pick(...kidneyPoint))
 setup()
 engine.orient({...state,scale:1050})
 assert(measure.pick(...kidneyPoint))
 assert(measure.pick(...first))
 assert.match(status,/mm/)
 assert(measure.pick(...second))
 assert.match(status,/second/)
 measure.reset();assert.match(status,/first/)
 measure.stop();assert.equal(status,'')
 assert(!measure.active);assert(!measure.pick(...first))
 assert.equal(svg.style.display,'none')
})
test('Hidden active system rejects taps even if another layer is visible',()=>{
 setup()
 assert(measure.pick(...first))
 engine.parts.organs.visible=false
 measure.draw()
 assert.equal(svg.style.display,'none')
 assert(!measure.pick(...second))
 assert.match(msg,/visible/)
})
