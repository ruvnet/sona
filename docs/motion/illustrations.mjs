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
const width=768,height=768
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
const full=true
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
import {deflateSync,crc32} from 'node:zlib'
import {writeFile} from 'node:fs/promises'
const size=192,samples=4
function png(pixels){
  const int=value=>{const buf=Buffer.alloc(4);buf.writeUInt32BE(value);return buf}
  const chunk=(name,data=Buffer.alloc(0))=>{
    const bytes=Buffer.concat([Buffer.from(name),data])
    return Buffer.concat([int(data.length),bytes,int(crc32(bytes))])
  }
  // Box filter in premultiplied alpha. Transparent pixels should not add black fringes.
  const rows=Buffer.alloc(size*(size*4+1))
  let k=0
  for (let y=0;y<size;y++){
    rows[k++]=0
    for (let x=0;x<size;x++) {
      let r=0,g=0,b=0,a=0
      for(let j=0;j<samples;j++) for(let i=0;i<samples;i++){
        const p=pixels[(y*samples+j)*size*samples+x*samples+i]
        const w=p>>>24
        a+=w
        r+=w*(p&255)
        g+=w*((p>>>8)&255)
        b+=w*((p>>>16)&255)
      }
      rows[k++]=a?Math.round(r/a):0
      rows[k++]=a?Math.round(g/a):0
      rows[k++]=a?Math.round(b/a):0
      rows[k++]=Math.round(a/(samples*samples))
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([int(size),int(size),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(rows,{level:9})),chunk('IEND')])
}


async function save(name,look,sel,y,yaw,span,isolate=false){
 engine.setLook(look)
 engine.sync(layers,items.find(i=>i.name===sel),isolate)
 engine.orient({target:V(0,y,0),yaw,pitch:4,panX:0,panY:0,scale:width/span})
 engine.draw(false)
 await writeFile('dist/thumb/'+name+'.png',png(engine.renderer.pixels))
}
for(const look of ['atlas','xray','natural'])await save('style-'+look,look,'Heart',1.38,-22,.48)
await save('chest','atlas','Heart',1.32,-25,.38)
await save('head','natural','Brain',1.604,-64,.249)
await save('abdomen','xray','Liver',1.107,28,.38)
