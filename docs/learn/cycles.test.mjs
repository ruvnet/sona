import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import {MeshoptDecoder} from '../../dist/vendor/meshopt_decoder.module.js'
import {cycles,createBodyCycle} from '../../dist/learn/cycles.js'
registerHooks({resolve(name,context,next){
 const map={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
 return next(map[name]?new URL('../../dist/vendor/'+map[name],import.meta.url).href:name,context)
}})
const {GLTFLoader}=await import('../../dist/vendor/gltf.js')
const {Engine,joinMeshes}=await import('../../dist/engine.js')
const dir=new URL('../../dist/models/',import.meta.url)
const atlas=JSON.parse(await readFile(new URL('index.json',dir)))
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const layers={organs:{on:true,alpha:86}}
for(const suffix of ['-lite','']){
 const engine=new Engine({})
 const bytes=await readFile(new URL('organs'+suffix+'.glb',dir))
 const {scene}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 scene.updateMatrixWorld(true)
 const parts=[]
 scene.traverse(o=>{if(o.isMesh)parts.push(o)})
 const geometry=joinMeshes(parts)
 const group=engine.parts.organs=new T.Mesh(geometry,engine.materials.organs)
 const raw=geometry.attributes.position.array.slice(),normals=geometry.attributes.normal.array.slice()
 for(const [name,entry] of Object.entries(cycles))test((suffix?'Compact':'Full')+' motion and exact restoration for '+name,()=>{
  const m=atlas.find(a=>a.name===name)
  const part={...m,center:m.max.map((x,i)=>(x+m.min[i])/2)}
  assert.equal(part.layer,'organs')
  assert.ok(entry.name&&entry.button&&entry.caption&&entry.phases.length>=3&&entry.period>0)
  assert.throws(()=>createBodyCycle(group,part),/isolated/)
  engine.sync(layers,part,true)
  const selected=engine.highlight
  const attrs=selected.geometry.attributes
  const p=attrs.position.array,n=attrs.normal.array
  const base=p.slice(),norm=n.slice()
  const model=createBodyCycle(selected,part)
  // Ignore pre-existing degenerate and poorly aligned faces. Require a
  // positive dot product for every initially well aligned triangle.
  const ix=selected.geometry.index.array
  const face=(p,n,i)=>{
   const a=ix[i]*3,b=ix[i+1]*3,c=ix[i+2]*3
   const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
   const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
   const X=y*w-z*v,Y=z*u-x*w,Z=x*v-y*u
   const nx=n[a]+n[b]+n[c],ny=n[a+1]+n[b+1]+n[c+1],nz=n[a+2]+n[b+2]+n[c+2]
   const area=Math.hypot(X,Y,Z)
   return area<1e-10?0:(X*nx+Y*ny+Z*nz)/(area*Math.hypot(nx,ny,nz))
  }
  const valid=[]
  for(let i=0;i<ix.length;i+=3)if(face(base,norm,i)>.4)valid.push(i)
  assert.ok(valid.length)
  const yRange=()=>{
   let lo=Infinity,hi=-Infinity
   for(let j=1;j<p.length;j+=3){lo=Math.min(lo,p[j]);hi=Math.max(hi,p[j])}
   return hi-lo
  }
  const stationary=yRange()
  let peak,lit
  const yMass=[],xMass=[]
  for(let j=0;j<=40;j++){
   model.update(j/40)
   assert.ok(p.every(Number.isFinite))
   for(const i of valid)assert.ok(face(p,n,i)>0,'Face orientation and lighting agree')
   let max=0,y=0,x=0,total=0
   for(let i=0;i<p.length;i+=3){
    const d=Math.hypot(p[i]-base[i],p[i+1]-base[i+1],p[i+2]-base[i+2])
    const unit=Math.hypot(n[i],n[i+1],n[i+2])
    assert.ok(Math.abs(unit-1)<.0002,`Normal length ${unit}`)
    max=Math.max(max,d)
    y+=d*base[i+1];x+=d*base[i];total+=d
   }
   xMass.push(total?x/total:0);yMass.push(total?y/total:0)
   assert.ok(max<.034,'Bounded displacement')
   if(j===0||j===40){assert.deepEqual(p,base);assert.deepEqual(n,norm)}
   if(j===20){
    assert.ok(max>.0004,'Visible motion')
    peak=p.slice();lit=n.slice()
    assert.notDeepEqual(n,norm)
    if(name==='Urinary bladder')assert.ok(yRange()>stationary)
    if(name==='Gallbladder')assert.ok(yRange()<stationary)
   }
  }
  if(name==='Stomach')assert.ok(xMass[10]>xMass[29]+.01)
  if(name==='Esophagus'||name.endsWith('ureter'))assert.ok(yMass[10]>yMass[29]+.045)
  model.update(.5);assert.deepEqual(p,peak);assert.deepEqual(n,lit)
  model.update(.2);model.restore()
  assert.deepEqual(p,base);assert.deepEqual(n,norm)
  assert.deepEqual(geometry.attributes.position.array,raw)
  assert.deepEqual(geometry.attributes.normal.array,normals)
 })
}
