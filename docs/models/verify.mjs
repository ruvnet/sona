import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {Box3} from 'three'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const dist=(process.env.MODELS || '../../dist/models')+'/', data=JSON.parse(readFileSync(dist+'index.json'))
assert.equal(data.length,new Set(data.map(n=>n.id)).size)
const manifest=JSON.parse(readFileSync(dist+'sources.json'))
assert.deepEqual(new Set(Object.keys(manifest)),new Set(data.map(e=>e.id)))
assert.equal(new Set(Object.values(manifest).flat()).size,2180)
assert.equal(Object.values(manifest).flat().length,2180)
assert.equal(data.length,1531)
const composites=JSON.parse(readFileSync(dist+'groups.json'))
const ids=new Map(data.map(e=>[e.id,e]))
assert.equal(composites.length,9)
assert.equal(new Set([...data,...composites].map(e=>e.name)).size,data.length+composites.length)
assert.equal(new Set([...data,...composites].map(e=>e.id)).size,data.length+composites.length)
const byName=new Map(data.map(e=>[e.name,e]))
const children=new Set()
for(const group of composites){
  for(const key of group.ids) {
    assert(!children.has(key),key)
    children.add(key)
    assert.equal(ids.get(key)?.layer,group.layer)
  }
  for(const edge of ['min','max']){
    for(let dim=0;dim<3;dim++){
      assert.equal(group[edge][dim], Math[edge](...group.ids.map(id=>ids.get(id)[edge][dim])))
    }
  }
}
for(const [id,n] of Object.entries({FJ1730:93,FJ2417:13,FJ2816:7,FJ2566:5,FJ2574:2,FMA7333:3,FMA7370:2,FJ1289:6,FJ1340:6})){
  assert.equal(composites.find(g=>g.id===id)?.ids.length,n)
}
assert.equal(data.filter(e=>e.layer==='organs').length,95)
assert.equal(data.filter(e=>e.layer==='nerves').length,129)
const pairs=[]
for(const item of data){
 if(!['nerves','organs'].includes(item.layer)||!/\bleft\b/i.test(item.name))continue
 const other=byName.get(item.name.replace('Left','Right').replace('left','right'))
 if(other&&other!==item)pairs.push([item.id,other.id])
}
assert.equal(pairs.length,77)
console.log('Verified',pairs.length,'bilateral name pairs and',composites.length,'composites')
const names=['skeleton','organs','arteries','veins','muscles','nerves','skin']
const required=names.flatMap(n=>n==='skin'?['skin.glb']:[n+'.glb',n+'-lite.glb'])
assert.deepEqual(readdirSync(dist).filter(f=>f.endsWith('.glb')).sort(),required.sort())
let total=0,lite=0
for(const file of readdirSync(dist).filter(f=>f.endsWith('.glb'))){
 const raw=readFileSync(dist+file)
 const g=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length),'')
 const items=data.filter(n=>n.layer===file.replace(/(-lite)?\.glb/,''))
 let count=0,tris=0
 const seen=new Set(),midpoints=new Map()
 g.scene.updateMatrixWorld()
 g.scene.traverse(m=>{
   if(!m.isMesh)return
   const entry=items.find(o=>o.id===m.name)
   assert(entry,m.name)
   assert(!seen.has(m.name))
   seen.add(m.name)
   assert.equal(entry.name,m.userData.label)
   assert(entry.name?.length)
   const geo=m.geometry
   assert(geo.index.count>0)
   if(!file.includes('lite'))assert.equal(geo.index.count,entry.triangles*3)
   assert.equal(geo.index.count%3,0)
   assert.equal(geo.attributes.position.count,geo.attributes.normal.count)
   for(const v of geo.index.array)assert(v<geo.attributes.position.count)
   const box=new Box3().setFromObject(m,true)
   if(!file.includes('lite'))for(const p of ['min','max'])box[p].toArray().forEach((v,k)=>assert(Math.abs(v-entry[p][k])<.0001))
   midpoints.set(entry.id,box.max.x+box.min.x)
   count++;tris+=geo.index.count/3
 })
 for(const [left,right] of pairs)if(midpoints.has(left))assert(midpoints.get(left)>midpoints.get(right),left+' vs '+right)
 assert.equal(count,items.length)
 if(!file.includes('lite'))total+=tris
 if(file.includes('lite')||file==='skin.glb')lite+=tris
 console.log(file,count,tris)
}
assert.equal(total,4218203)
assert.equal(lite,1230689)
console.log('full:',data.length,'meshes',total,'triangles')
console.log('compact:',data.length,'meshes',lite,'triangles')
