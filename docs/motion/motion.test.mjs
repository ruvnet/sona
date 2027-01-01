import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { readFile } from 'node:fs/promises'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'
import { prepare, defaults } from '../../dist/data.js'
import { ease, nearest, flight, createCycle, envelope, tours } from '../../dist/motion.js'

registerHooks({resolve(name,context,next){
 const map={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
 return next(map[name]?new URL('../../dist/vendor/'+map[name],import.meta.url).href:name,context)
}})
const {GLTFLoader}=await import('../../dist/vendor/gltf.js')
const {Engine,joinMeshes,V}=await import('../../dist/engine.js')
const dir=new URL('../../dist/models/',import.meta.url)
const atlas=prepare(JSON.parse(await readFile(new URL('index.json',dir))))
const get=name=>atlas.find(m=>m.name===name)
test('Tour stops all resolve to distinct atlas entries with usable bounds',()=>{
 const stops=tours.flatMap(t=>t.steps)
 assert.equal(tours.length,3)
 assert.equal(new Set(stops.map(s=>s[0])).size,14)
 for(const [name,yaw,pitch,copy] of stops){
  const part=get(name)
  assert.ok(part,name)
  assert.ok(part.max.every((n,i)=>n>part.min[i]))
  assert.ok(Number.isFinite(yaw)&&Math.abs(pitch)<90&&copy.length>20)
 }
 assert.ok(get('Left kidney').center[1]>get('Right kidney').center[1])
})
test('Flights use the short path over the seam and reach each target smoothly',()=>{
 const a={target:V(0,1,0),yaw:350,pitch:0,zoom:3,panX:27,panY:14}
 const b={target:V(.4,1.6,.1),yaw:20,pitch:15,zoom:6,panX:0,panY:-84}
 assert.equal(nearest(350,20),380)
 assert.equal(nearest(-350,-20),-380)
 assert.ok(ease(.01)<.00002&&ease(.99)>.99998)
 assert.ok(flight(a,b,0).target.equals(a.target))
 assert.ok(flight(a,b,1).target.equals(b.target))
 assert.ok(flight(a,b,.5).zoom<3)
 let last=350
 for(let i=0;i<=100;i++){
  const p=flight(a,b,i/100)
  assert.ok(p.yaw>=last&&p.yaw<=380)
  assert.ok(p.zoom>0&&p.zoom<=6.00001)
  last=p.yaw
 }
})
test('Illustration phase loops continuously and stays within its envelope',()=>{
 for(const kind of ['Heart','Left lung']){
  for(let i=0;i<=100;i++){
   const t=i/100,f=envelope(kind,t)
   assert.ok(f>=0&&f<=1)
   assert.ok(Math.abs(f-envelope(kind,t+1))<1e-10)
  }
  assert.equal(envelope(kind,0),0)
  assert.equal(envelope(kind,kind==='Heart'?.32:.45),1)
 }
})
const engine=new Engine({})
const layers=Object.fromEntries(Object.entries(defaults).map(([key,[name,on,alpha]])=>[key,{name,on,alpha}]))
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const bytes=await readFile(new URL(process.env.SOMA_FULL?'organs.glb':'organs-lite.glb',dir))
const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
scene.updateMatrixWorld(true)
const parts=[]
scene.traverse(o=>{if(o.isMesh)parts.push(o)})
const group=engine.parts.organs=new T.Mesh(joinMeshes(parts),engine.materials.organs)
const raw=group.geometry.attributes.position.array.slice()
for(const name of ['Heart','Right lung','Left lung'])test(name+' deformation uses fresh positions and restores both buffers exactly',()=>{
 const part=get(name)
 engine.sync(layers,part,true)
 const attrs=engine.highlight.geometry.attributes
 const p=attrs.position.array,n=attrs.normal.array
 const base=p.slice(),norm=n.slice()
 const cycle=createCycle(engine.highlight,part)
 const peak=name==='Heart'?.32:.45
 cycle.update(peak)
 const maxHeight=pos=>{let low=Infinity,high=-Infinity;for(let i=1;i<pos.length;i+=3){low=Math.min(low,pos[i]);high=Math.max(high,pos[i])}return high-low}
 const ratio=maxHeight(p)/maxHeight(base)
 assert.ok(Math.abs(ratio-(name==='Heart'?.932:1.1))<1e-5)
 assert.ok(p.every(Number.isFinite)&&n.every(Number.isFinite))
 const atPeak=p.slice()
 for(let i=1;i<=9;i++)cycle.update(i/10)
 cycle.update(peak)
 assert.deepEqual(p,atPeak)
 assert.deepEqual(group.geometry.attributes.position.array,raw)
 cycle.restore()
 assert.deepEqual(p,base)
 assert.deepEqual(n,norm)
})
