// Render frontal educational overlays from SOMA's actual full resolution meshes.
// BodyParts3D © The Database Center for Life Science. CC BY 4.0.
// To regenerate from the repository root, run node docs/photo/renders.mjs.
import { registerHooks } from 'node:module'
import { readFile, mkdir, stat } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'
import { SoftwareRenderer } from '../../dist/cpu.js'
import { prepare } from '../../dist/data.js'
import { color, parentOf } from '../../dist/learn/model.js'
registerHooks({resolve(specifier,context,nextResolve){
  const aliases={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}
  const file=aliases[specifier]
  return nextResolve(file?new URL('../../dist/vendor/'+file,import.meta.url).href:specifier,context)
}})
const {GLTFLoader}=await import('../../dist/vendor/gltf.js')
const {Engine,V,palette,joinMeshes}=await import('../../dist/engine.js')
const {learningScene}=await import('../../dist/learn/scene.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const engine=new Engine({}),width=1080,height=2520,n=2
engine.w=width
engine.h=height
engine.cpu=true
const cpu=engine.renderer=new SoftwareRenderer({canvas:{getContext:()=>({
  createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
  putImageData(){}
})}})
// Supersample during the offline build. The browser's software path retains its own cap.
cpu.fullW=n*width
cpu.fullH=n*height
const folder=new URL('../../dist/models/',import.meta.url)
const out=new URL('../../dist/photo/layers/',import.meta.url)
await mkdir(out,{recursive:true})
const items=prepare(JSON.parse(await readFile(new URL('index.json',folder))))
for(const name of ['skeleton','organs','muscles','nerves','arteries','veins']){
  const data=await readFile(new URL(name+'.glb',folder))
  const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  const meshes=[]
  scene.updateMatrixWorld(true)
  scene.traverse(m=>{if(m.isMesh)meshes.push(m)})
  const mesh=new T.Mesh(joinMeshes(meshes),engine.materials[name])
  mesh.name=name
  mesh.visible=false
  mesh.renderOrder=palette[name][2]
  mesh.layers.set(mesh.renderOrder)
  engine.scene.add(mesh)
  engine.parts[name]=mesh
}
engine.orient({target:V(0,.86,0),yaw:0,pitch:0,panX:0,panY:0,scale:1400})
for(const [point,x,y] of [[[0,.86,0],540,1260],[[.1,0,0],680,2464],[[-.1,1.72,0],400,56]]){
  const [u,v]=engine.project(V(...point))
  assert(Math.hypot(x-u,y-v)<.001)
}
const scene=learningScene(engine)
function raw(layer){return items.filter(p=>p.layer===layer&&!p.ids)}
function system(layer,base,rim){
 const mesh=engine.parts[layer]
 mesh.visible=true
 Object.assign(mesh.material.userData.paint,{base,rim,alpha:1,look:'atlas'})
}
function render(){
 engine.draw(false)
 const image=Buffer.alloc(width*height*4)
 const src=cpu.frame.data
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let a=0,r=0,g=0,b=0
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const k=4*((y*n+j)*width*n+(x*n+i)),w=src[k+3]
   a+=w;r+=src[k]*w;g+=src[k+1]*w;b+=src[k+2]*w
  }
  if(a){
   const k=4*(y*width+x)
   image[k]=Math.round(r/a);image[k+1]=Math.round(g/a)
   image[k+2]=Math.round(b/a);image[k+3]=Math.round(a/(n*n))
  }
 }
 scene.clear()
 for(const part of Object.values(engine.parts))part.visible=false
 return image
}
async function save(name,image){
 let left=width,top=height,right=0,bottom=0,opaque=0
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const a=image[4*(y*width+x)+3]
  if(!a)continue
  if(a>245)opaque++
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)
 }
 assert(opaque>5000&&left>0&&top>0&&right<width-1&&bottom<height-1,'Overlay is cropped or empty')
 const file=fileURLToPath(new URL(name+'.webp',out))
 const cmd=spawnSync('magick',['-size',width+'x'+height,'-depth','8','rgba:-','-quality','92','-define','webp:method=6','-define','webp:use-sharp-yuv=true',file],{input:image})
 assert.equal(cmd.status,0,cmd.stderr?.toString()||cmd.error?.message)
 console.log(name, [left,top,right,bottom],opaque,'opaque pixels,',(await stat(file)).size,'bytes')
}
const organPaint={
 Heart:'#ff3235',Liver:'#e56841',Stomach:'#ff866a',Colon:'#56d1c7',Trachea:'#9fe9fa',
 'Small intestine':'#ffb580','Right lung':'#e06e89','Left lung':'#e06e89','Bronchial tree':'#a3ddec'
}
const organs=items.filter(p=>p.layer==='organs'&&!parentOf.has(p.id))
scene.show(organs.map(part=>({
 part,color:organPaint[part.name]||color(part),rim:part.name==='Heart'?'#ffab60':'#ffd8ba',
 order:part.name==='Heart'?2:1
})))
const viscera=render()
await save('organs',viscera)
scene.show(raw('nerves').map(part=>({
 part,color:color(part),rim:'#9ef6ff',order:1
})))
const neural=render()
await save('brain',neural)
system('skeleton','#d8edfc','#61e3ff')
const bone=render()
await save('skeleton',bone)
system('arteries','#ff273d','#ffaf88')
system('veins','#196fff','#73cfff')
engine.parts.veins.renderOrder=engine.parts.arteries.renderOrder
const vessels=render()
await save('vessels',vessels)
system('muscles','#f06750','#ffbf99')
await save('muscles',render())

// The combined teaching view keeps each system distinguishable. Bone recedes
// over viscera. The heart and the brain have their own display priority.
scene.show([{part:items.find(p=>p.name==='Heart'),color:'#ff2026',rim:'#ff9a50',order:1}])
const heart=render()
const atlas=Buffer.alloc(width*height*4)
for(let k=0;k<atlas.length;k+=4){
 const b=bone[k+3]/255, o=viscera[k+3]/255, v=vessels[k+3]/255, h=neural[k+3]/255
 if(!(b||o||v||h))continue
 const t=heart[k+3]/255
 const rib=Math.min(1,Math.max(0,(912-Math.floor(k/4/width))/95))
 const boneWeight=b*(1-(.42-.21*rib)*o)*(1-.67*h)
 const organWeight=o*(1-boneWeight)
 const brainWeight=h*.87
 const vesselWeight=v*(1-.65*o)*(1-.53*h)*.86
 for(let i=0;i<3;i++){
  const c=(bone[k+i]*boneWeight+viscera[k+i]*organWeight)/(boneWeight+organWeight||1)
  const head=(b||o)?neural[k+i]*brainWeight+c*(1-brainWeight):neural[k+i]
  const channel=(b||o||h)?head*(1-vesselWeight)+vessels[k+i]*vesselWeight:vessels[k+i]
  const tint=i===0?.92:i===1?1.05:1.13
  atlas[k+i]=Math.min(255,Math.round((channel*(1-t*.94)*(1+(tint-1)*b)+heart[k+i]*t*.94)*1.11))
 }
 atlas[k+3]=Math.round(255*(1-(1-b)*(1-o)*(1-v)*(1-h)))
}
await save('atlas',atlas)
