// Area weighted sampling of original BodyParts3D triangles. This is reference geometry.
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
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const folder=new URL('../../dist/models/',import.meta.url)
const lookup=[...JSON.parse(await readFile(new URL('index.json',folder))),...JSON.parse(await readFile(new URL('groups.json',folder)))]
const cloud=JSON.parse(await readFile(process.argv[2]))
assert(cloud.source==='Surface'&&cloud.groups.length===1&&cloud.groups[0].points.length===16384&&cloud.note.includes('BodyParts3D'))
cloud.source='BodyParts3D'
cloud.note='Reference surface and structures adapted from BodyParts3D, © The Database Center for Life Science, CC BY 4.0. https://creativecommons.org/licenses/by/4.0/'
const meshes=new Map()
for(const layer of ['organs','arteries','skeleton']){
 const data=await readFile(new URL(layer+'.glb',folder))
 const {scene}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 scene.updateMatrixWorld(true)
 scene.traverse(m=>{if(m.isMesh)meshes.set(m.name,m)})
}
function sample(names,n){
 let total=0
 const triangles=[]
 for(const name of names){
  const item=lookup.find(g=>g.name===name)
  assert(item,name)
  for(const id of item.ids||[item.id]){
   const m=meshes.get(id)
   assert(m,id)
   const geo=m.geometry
   const attr=geo.attributes.position
   const points=Array.from({length:attr.count},(_,i)=>new Vector3().fromBufferAttribute(attr,i).applyMatrix4(m.matrixWorld))
   const ids=geo.index.array
   for(let i=0;i<ids.length;i+=3){
    const a=points[ids[i]],b=points[ids[i+1]],c=points[ids[i+2]]
    const area=b.clone().sub(a).cross(c.clone().sub(a)).length()*.5
    if(area>0)triangles.push([a,b,c,total+=area])
   }
  }
 }
 assert(total>0)
 let i=0
 return Array.from({length:n},(_,j)=>{
  const target=(j+.5)*total/n
  while(triangles[i][3]<target)i++
  const [a,b,c]=triangles[i]
  const u=Math.sqrt(((j+1)*Math.SQRT2)%1),v=((j+1)*Math.sqrt(3))%1
  return a.clone().multiplyScalar(1-u).addScaledVector(b,u*(1-v)).addScaledVector(c,u*v)
   .toArray().map(n=>Number(n.toFixed(6)))
 })
}
const parts=['Heart','Right lung','Left lung','Liver','Right kidney','Left kidney','Pancreas','Duodenum','Aorta','Sacrum',
 'Right hip bone','Left hip bone','Right clavicle','Left clavicle','Left femur','Right femur','Left scapula','Right scapula',
 'Fourth lumbar vertebra','Fifth lumbar vertebra']
for(const name of parts){
 const names=name==='Aorta'?['Arch of aorta','Ascending aorta','Descending thoracic aorta','Abdominal aorta']:[name]
 cloud.groups.push({name,points:sample(names,2048)})
}
const data=JSON.stringify(cloud)+'\n'
assert(Buffer.byteLength(data)<1800000)
await writeFile(new URL('../../dist/mirror/depth/example.json',import.meta.url),data)
console.log(cloud.groups.length+' reference groups')
