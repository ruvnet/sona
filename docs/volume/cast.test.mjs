import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prepare} from '../../dist/volume/model.js'
import {readBlob,locate} from '../../dist/mri/volume.js'
import {readPair} from '../../dist/mri/segments.js'
const file=x=>readFileSync(new URL('../../dist/'+x,import.meta.url))
const engine=async()=>(await WebAssembly.instantiate(file('volume/cast.wasm'),{})).instance.exports
test('Front and back pick the expected voxel, clip changes depth and maximum returns the bright sample',async()=>{
 const dim=[9,9,9],values=new Uint8Array(729),v={dim,native:dim,values,step:[1,1,1],coord:[[1,0,0,0],[0,1,0,0],[0,0,1,0]],low:0,high:255,slope:1,bias:0}
 for(const y of [1,4,7])values[locate(v,4,y,4)]=y===4?255:150
 const m=await prepare(v,await engine())
 const point=opts=>m.view(opts,51).pick(25,25)?.point
 assert.deepEqual(point({}),[4,7,4]);assert.deepEqual(point({yaw:180}),[4,1,4])
 assert.deepEqual(point({mode:1}),[4,4,4]);assert.deepEqual(point({clip:40}),[4,4,4])
 assert.equal(point({clip:90}),undefined)
 assert.throws(()=>m.view({},999))
})
for(const study of ['t1','segment'])test(study+' picks resolve to matching display and source voxels',async()=>{
 const blob=s=>new Blob([file('mri/'+s+'.bin')])
 const v=study==='t1'?await readBlob(blob(study)):await readPair([blob('segment-study'),blob('segment-model')])
 const m=await prepare(v,await engine())
 for(const mode of v.segments?[0,1,2]:[0,1]){
  const before=performance.now()
  const f=m.view({yaw:26,pitch:12,mode},320)
  let hits=0
  for(let i=0;i<320;i+=4)for(let j=0;j<320;j+=4){
   const hit=f.pick(i,j);if(!hit)continue
   hits++;assert.ok(hit.index>=0);assert.equal(locate(v,...hit.point),hit.index)
   assert.equal(hit.value,v.values[hit.index]*v.slope+v.bias)
   if(mode===2)assert.ok(hit.label&&hit.label===v.segments.values[hit.index])
  }
  console.log(study,mode,hits,performance.now()-before)
  assert.ok(hits>15)
 }
})
test('Isolated labels use all components for framing and cannot pick another label',async()=>{
 const vol=await readPair(['segment-study','segment-model'].map(id=>new Blob([file('mri/'+id+'.bin')])))
 const m=await prepare(vol,await engine()),label=m.labels.find(r=>r.name==='liver').id,zoom=m.fit(label)
 assert.ok(zoom>=.6&&zoom<=2.5)
 for(const yaw of [0,45,90,180]){
  const n=151,f=m.view({mode:2,label,zoom,yaw,pitch:10},n)
  assert.ok(f.visible)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   const hit=f.pick(x,y)
   if(hit){assert.equal(hit.label,label);assert.ok(x>0&&y>0&&x<n-1&&y<n-1)}
  }
 }
})
