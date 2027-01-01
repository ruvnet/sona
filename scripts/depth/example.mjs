// Project the licensed skin in orthographic front view into a 3.5 mm depth buffer.
// BodyParts3D © The Database Center for Life Science, CC BY 4.0.
import {registerHooks} from 'node:module'
import {readFile,writeFile} from 'node:fs/promises'
import {MeshoptDecoder} from '../../dist/vendor/meshopt_decoder.module.js'
import {Vector3} from '../../dist/vendor/three.webgpu.min.js'
import assert from 'node:assert/strict'

registerHooks({resolve(specifier,context,next){
 const path=specifier==='three'||specifier==='three/webgpu'?'three.webgpu.min.js':null
 return next(path?new URL('../../dist/vendor/'+path,import.meta.url).href:specifier,context)
}})
const {GLTFLoader}=await import('../../dist/vendor/gltf.js')
const data=await readFile(new URL('../../dist/models/skin.glb',import.meta.url))
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
scene.updateMatrixWorld(true)
const step=.0035,w=208,h=510,z=new Float64Array(w*h).fill(-Infinity)
function raster(a,b,c){
 const denom=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y)
 if(Math.abs(denom)<1e-10)return
 const minX=Math.ceil(Math.min(a.x,b.x,c.x)),maxX=Math.floor(Math.max(a.x,b.x,c.x))
 const minY=Math.ceil(Math.min(a.y,b.y,c.y)),maxY=Math.floor(Math.max(a.y,b.y,c.y))
 assert(minX>=0&&maxX<w&&minY>=0&&maxY<h)
 for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
  const s=((b.y-c.y)*(x-c.x)+(c.x-b.x)*(y-c.y))/denom
  const t=((c.y-a.y)*(x-c.x)+(a.x-c.x)*(y-c.y))/denom
  if(s<0||t<0||s+t>1)continue
  const d=a.z*s+b.z*t+c.z*(1-s-t)
  z[x+y*w]=Math.max(z[x+y*w],d)
 }
}
scene.traverse(m=>{
 if(!m.isMesh)return
 const attr=m.geometry.attributes.position
 const points=Array.from({length:attr.count},(_,i)=>{
  const p=new Vector3().fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld)
  p.x=p.x/step+w/2
  p.y=p.y/step+1
  return p
 })
 const idx=m.geometry.index.array
 for(let i=0;i<idx.length;i+=3)raster(points[idx[i]],points[idx[i+1]],points[idx[i+2]])
})
const lines=[]
for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(Number.isFinite(z[x+y*w])){
 lines.push([(x-w/2)*step,(y-1)*step,z[x+y*w]].map(n=>n.toFixed(8)).join(' '))
}
assert(lines.length>16384)
assert(process.argv[2],'Pass a local output .xyz file')
await writeFile(process.argv[2],lines.join('\n')+'\n')
console.log(lines.length+' samples projected')
