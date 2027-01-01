// Recreate the atlas thumbnails from the same GLBs used by the interactive view.
// Node >= 22.15, no package installation.
import { registerHooks } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { deflateSync, crc32 } from 'node:zlib'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'
import { SoftwareRenderer } from '../../dist/cpu.js'

registerHooks({resolve(specifier,context,nextResolve){
  return nextResolve(specifier==='three' ? new URL('../../dist/vendor/three.webgpu.min.js',import.meta.url).href : specifier,context)
}})
const { GLTFLoader }=await import('../../dist/vendor/gltf.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const renderer=new SoftwareRenderer({canvas:{getContext:()=>({
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData(){}
})}})
const size=300,samples=4
renderer.setSize(size*samples,size*samples)
const source=new URL('../../dist/models/',import.meta.url)
const target=new URL('../../dist/thumb/',import.meta.url)
await mkdir(target,{recursive:true})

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

// The thumbnail pass can afford extra shading, so darken creases where nearby
// surfaces project above the current pixel. Only the still images use this pass.
function relief(span) {
  const width=size*samples
  const taps=[]
  for (const radius of [12,32,80]) {
    for(let i=0;i<12;i++){
      const theta=i*Math.PI/6+radius*.073
      const x=Math.round(radius*Math.cos(theta)),y=Math.round(radius*Math.sin(theta))
      taps.push([x,y,(width/span)/radius])
    }
  }
  return ({covered,count,depth,front})=>{
    for(let j=0;j<count;j++){
      const i=covered[j], px=i%width, py=(i/width)|0
      let shade=0
      for(let t=0;t<taps.length;t++){
        const tap=taps[t],x=px+tap[0],y=py+tap[1]
        if(x<0 || x>=width || y<0 || y>=width)continue
        const slope=(depth[x+y*width]-depth[i])*tap[2]
        if(slope>.1)shade+=Math.min(1,slope-.1)
      }
      const k=1.095-.86*shade/taps.length,c=front[i]
      const r=Math.min(255,(c&255)*k),g=Math.min(255,((c>>>8)&255)*k),b=Math.min(255,((c>>>16)&255)*k)
      front[i]=r|(g<<8)|(b<<16)|(c&0xff000000)
    }
  }
}

const cached=new Map()
async function render(name,layer,pattern,base,rim,rotation=[0,0,0],frame){
  if(!cached.has(layer)){
    const data=await readFile(new URL(layer+'.glb',source))
    const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
    cached.set(layer,scene)
  }
  const scene=new T.Scene()
  const model=new T.Group()
  scene.add(model)
  model.rotation.set(...rotation)
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide})
  mat.userData.paint={base,rim,alpha:1}
  cached.get(layer).traverse(mesh=>{
    if(mesh.isMesh && pattern.test(mesh.userData.label)){
      const copy=mesh.clone()
      copy.material=mat
      model.add(copy)
    }
  })
  if (name==='skin') cached.get('organs').traverse(mesh=>{
    if(mesh.isMesh && / eye$/i.test(mesh.userData.label)) {
      const copy=mesh.clone()
      copy.material=mat
      model.add(copy)
    }
  })
  if(!model.children.length){
    if (name==='lung')return
    throw new Error('Missing '+name+' model')
  }
  const bounds=new T.Box3().setFromObject(model,true)
  const ext=bounds.getSize(new T.Vector3())
  const center=bounds.getCenter(new T.Vector3())
  const [cx,cy,span]=frame||[center.x,center.y,Math.max(ext.x,ext.y)*1.05]
  const camera=new T.OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,100)
  camera.position.set(cx,cy,5)
  renderer.beforeComposite=relief(span)
  renderer.render(scene,camera)
  await writeFile(new URL(name+'.png',target),png(renderer.pixels))
  console.log(name,model.children.length)
}

const bone='#9ad9ff',ice='#e4fdff'
await render('skeleton','skeleton',/./,bone,ice,[0,-.21,0],[0,1.315,.37])
await render('skull','skeleton',/teeth|mandible|nasal|zygomatic|vomer|ethmoid|sphenoid|palatine|lacrimal|maxilla|frontal bone|parietal bone|temporal bone|occipital bone/i,bone,ice,[.08,-.59,0])
await render('clavicle','skeleton',/^Left clavicle$/i,bone,ice,[.69,.53,-.31])
await render('organs','organs',/^heart$/i,'#ff483e','#ffbb8b',[.15,-.16,0])
await render('liver','organs',/^liver$/i,'#e15c49','#ffa884',[.26,.25,0])
await render('kidney','organs',/^left kidney$/i,'#e84b51','#ff9b83',[.12,-.43,0])
await render('stomach','organs',/^stomach$/i,'#f58d7c','#ffd4a8',[.19,-.18,0])
await render('lung','organs',/lung/i,'#ed8984','#ffddba',[0,-.19,0])
await render('nerves','nerves',/^brain$/i,'#ffad84','#ffdfb4',[.36,-1,0])
await render('arteries','arteries',/./,'#ff4d3d','#ffbea9',[0,.12,0],[.009,1.365,.213])
await render('veins','veins',/./,'#3b88ff','#85e4ff',[0,.12,0],[.009,1.365,.213])
await render('muscles','muscles',/./,'#ff7b69','#fdb18f',[0,-.61,0],[.013,1.344,.322])
await render('skin','skin',/./,'#38d8cf','#8cfffb',[0,-.45,0],[0,1.524,.42])
