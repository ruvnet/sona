import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import {MeshoptDecoder} from '../../dist/vendor/meshopt_decoder.module.js'
import {SoftwareRenderer} from '../../dist/cpu.js'
import {prepare} from '../../dist/data.js'
import {createBodyCycle} from '../../dist/learn/cycles.js'
registerHooks({resolve(name,context,next){
 const map={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
 return next(map[name]?new URL('../../dist/vendor/'+map[name],import.meta.url).href:name,context)
}})
const {GLTFLoader}=await import('../../dist/vendor/gltf.js')
const {Engine,joinMeshes,V}=await import('../../dist/engine.js')
const {learningScene}=await import('../../dist/learn/scene.js')
function setup(meshes,target=V(),scale=400,layer='organs'){
 const engine=new Engine({})
 const width=512,height=480
 engine.w=width;engine.h=height
 engine.cpu=true
 engine.renderer=new SoftwareRenderer({canvas:{getContext:()=>({
  createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
 })}})
 engine.renderer.setSize(width,height)
 const atlas=engine.parts[layer]=new T.Mesh(joinMeshes(meshes),engine.materials[layer])
 atlas.renderOrder=1
 atlas.layers.set(1)
 engine.scene.add(atlas)
 engine.orient({target,scale,yaw:0,pitch:0,panX:0,panY:0})
 const learn=learningScene(engine)
 const visible=()=>engine.scene.children.filter(m=>m.visible)
 const draw=()=>{engine.draw(false);return engine.renderer.pixels.slice()}
 return {engine,atlas,learn,visible,draw}
}
const blue='#1049ff',red='#f81112'
function entry(id,color=blue,order=1,selected=false){
 return {part:{id,layer:'organs'},color,rim:color,opacity:1,order,selected}
}
function box(id,x=0,y=0,z=0,size=.2){
 const mesh=new T.Mesh(new T.BoxGeometry(size,size,size).translate(x,y,z))
 mesh.name=id
 return mesh
}
test('Shared depth, layer priority, clipping, group and individual picking',()=>{
 const {engine,learn,visible,draw}=setup([box('left',-.35),box('right',.35),box('rear'),box('front',0,0,.35)])
 const at=x=>learn.pick(...engine.project(V(x,0,0)))
 const entries=[entry('left'),entry('right'),entry('rear',red),entry('front')]
 learn.show(entries)
 assert.equal(visible().length,2)
 const pixel=()=>draw()[240*512+256]
 let p=pixel()
 assert.ok((p&255)<(p>>>16&255))
 assert.equal(at(-.35),'left')
 assert.equal(at(.35),'right')
 assert.equal(at(0),'front')
 assert.equal(learn.pick(-5,3),undefined)
 engine.section('z',.11)
 assert.equal(at(0),'rear')
 p=pixel()
 assert.ok((p&255)>(p>>>16&255))
 engine.section(null)
 const both=entry('pair')
 both.part.ids=['left','right']
 learn.show([both,entry('front'),entry('rear',red,2,true)])
 assert.equal(at(0),'rear')
 assert.equal(at(.35),'pair')
 assert.equal(at(-.35),'pair')
 p=pixel()
 assert.ok((p&255)>(p>>>16&255))
 const solo=learn.solo()
 assert.equal(solo.name,'rear')
 let released=0
 for(const resource of [solo.geometry,solo.material])resource.addEventListener('dispose',()=>released++)
 learn.show([{...entry('front'),opacity:0}])
 assert.equal(learn.solo(),null)
 assert.equal(at(0),undefined)
 assert.equal(released,2)
 assert.equal(draw().some(Boolean),false)
 learn.dispose()
 assert.deepEqual(visible(),[engine.parts.organs])
})
test('110 targets, cached context, three passes, two depth clears',()=>{
 const entries=Array.from({length:110},(_,i)=>entry(String(i),i%2?blue:red,1+i%3))
 const pos=i=>V((i%11-5)*.1,(Math.floor(i/11)-4.5)*.1,0)
 const {engine,learn,visible}=setup(entries.map((e,i)=>box(e.part.id,...pos(i).toArray(),.045)))
 learn.show(entries)
 const before=visible()
 assert.equal(before.length,6)
 learn.show(entries)
 assert.ok(visible().every((m,i)=>m===before[i]))
 for(let i=0;i<110;i++)assert.equal(learn.pick(...engine.project(pos(i))),String(i))
 const events=[]
 engine.cpu=false
 engine.renderer={clear(){events.push('clear')},clearDepth(){events.push('depth')},render(s,c){events.push(c.layers.mask)}}
 engine.draw(false)
 assert.deepEqual(events,['clear',2,'depth',4,'depth',8])
 learn.clear()
 learn.dispose()
 assert.equal(engine.scene.children.length,1)
})
const dir=new URL('../../dist/models/',import.meta.url)
const items=prepare(JSON.parse(await readFile(new URL('index.json',dir))))
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
for(const level of ['-lite',''])test((level?'Compact':'Full')+' stomach motion preserves atlas and restores every software pixel',async()=>{
 const bytes=await readFile(new URL('organs'+level+'.glb',dir))
 const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const meshes=[]
 scene.updateMatrixWorld(true)
 scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
 const stomach=items.find(m=>m.name==='Stomach')
 const center=V(...stomach.center)
 const {engine,atlas,learn,visible,draw}=setup(meshes,center,1800)
 const layers={organs:{on:true,alpha:86}}
 engine.sync(layers,stomach,false)
 const initial=draw()
 const attrs=atlas.geometry.attributes
 const orig=attrs.position.array.slice(),norm=attrs.normal.array.slice()
 const entries=['Trachea','Pancreas','Spleen'].map(name=>({part:items.find(p=>p.name===name),color:blue}))
 entries.push({part:stomach,color:red,selected:true,order:2})
 learn.show(entries)
 assert.equal(visible().length,2)
 const mesh=learn.solo()
 assert.notEqual(mesh.geometry.attributes.position.array.buffer,attrs.position.array.buffer)
 assert.equal(learn.pick(...engine.project(center)),stomach.id)
 const body=draw()
 const cycle=createBodyCycle(mesh,stomach)
 cycle.update(.42)
 const motion=draw()
 assert.ok(motion.some((p,i)=>body[i]!==p))
 assert.ok(orig.every((p,i)=>p===attrs.position.array[i])&&norm.every((p,i)=>p===attrs.normal.array[i]))
 cycle.restore()
 assert.ok(draw().every((p,i)=>p===body[i]))
 learn.clear()
 assert.equal(visible().length,2)
 engine.sync(layers,stomach,false)
 assert.ok(draw().every((p,i)=>p===initial[i]))
})
for(const level of ['-lite',''])test((level?'Compact':'Full')+' brain group and 93 independently pickable structures',async()=>{
 const bytes=await readFile(new URL('nerves'+level+'.glb',dir))
 const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 const meshes=[]
 scene.updateMatrixWorld(true)
 scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
 const brain=items.find(m=>m.name==='Brain')
 const {engine,learn,visible,draw}=setup(meshes,V(...brain.center),2370,brain.layer)
 const children=brain.ids.map(id=>({part:items.find(p=>p.id===id),color:blue,rim:blue}))
 assert.equal(children.length,93)
 learn.show(children)
 const batch=visible()[0]
 assert.equal(visible().length,1)
 assert.equal(batch.geometry.userData.ranges.length,children.length)
 const image=draw()
 const idx=image.findIndex((p,i)=>p&&(i%512)>=256&&Math.floor(i/512)>=240)
 assert.ok(idx>0)
 const x=idx%512+.5,y=Math.floor(idx/512)+.5
 assert.ok(brain.ids.includes(learn.pick(x,y)))
 learn.show([{part:brain,color:blue,rim:blue}])
 assert.equal(learn.pick(x,y),brain.id)
 assert.ok(draw().every((p,i)=>image[i]===p))
 // Test each structure by projecting an actual triangle centroid with
 // that structure isolated. Deep structures may be occluded in context.
 for(const entry of children){
  learn.show([{...entry,selected:true}])
  const g=learn.solo().geometry,p=g.attributes.position
  // Select the largest triangle facing this camera. The first triangle
  // might be an interior face or edge on when viewed from the front.
  let best=0,offset=-1
  for(let i=0;i<g.index.count;i+=3){
   const a=g.index.getX(i),b=g.index.getX(i+1),c=g.index.getX(i+2)
   const area=(p.getX(b)-p.getX(a))*(p.getY(c)-p.getY(a))-(p.getX(c)-p.getX(a))*(p.getY(b)-p.getY(a))
   if(area>best){best=area;offset=i}
  }
  assert.ok(offset>=0,entry.part.name)
  const v=V()
  for(let i=0;i<3;i++)v.add(V().fromBufferAttribute(p,g.index.getX(i+offset)))
  assert.equal(learn.pick(...engine.project(v.divideScalar(3))),entry.part.id,entry.part.name)
 }
 learn.dispose()
})
