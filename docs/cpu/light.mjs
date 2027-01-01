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
const width=960,height=960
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

import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'
for(const [layer,y,z,yaw] of [['skeleton',1.62,3270,31],['organs',1.255,2420,16],['muscles',1.39,1420,28]]){
 for(const [name,l] of Object.entries(layers)){l.on=name===layer;l.alpha=100}
 engine.sync(layers,null,false)
 engine.orient({target:V(0,y,0),yaw,pitch:2,panX:0,panY:0,scale:z})
 let old
 for(const enabled of [false,true]){
  engine.studio=enabled;engine.setLook('natural');engine.draw(false)
  const bytes=Buffer.from(engine.renderer.pixels.buffer)
  if(!enabled)old=Buffer.from(bytes)
  else{
   let n=0
   for(let i=0;i<bytes.length;i+=4){
    assert.equal(bytes[i+3],old[i+3])
    n+=bytes.readUInt32LE(i)!==old.readUInt32LE(i)
   }
   console.log(layer,n,'changed RGB pixels, zero changed alpha')
   assert(n>5000)
  }
  if(process.env.SOMA_RENDER_DIR)await writeFile(join(process.env.SOMA_RENDER_DIR,layer+enabled+'.rgba'),bytes)
 }
}
