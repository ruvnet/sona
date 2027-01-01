import {test} from 'node:test'
import assert from 'node:assert/strict'
import {basis,layout,bounds,intersection,orientation,scalar,raster,pick,dot} from '../../dist/volume/plane.js'
import {locate,readBlob} from '../../dist/mri/volume.js'
import {readFileSync} from 'node:fs'
const equal=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const dim=[7,9,11],pivot=[3,4,5]
const v={dim,native:dim,step:[.5,1,3],coord:[[1,0,0,0],[0,1,0,0],[0,0,1,0]],slope:2,bias:-1,values:Float32Array.from({length:693},(_,i)=>i)}
const plane=(axis,tilt=0,turn=0,offset=0)=>layout(v,pivot,{axis,tilt,turn,offset,zoom:1},101)
test('Oblique physical vectors are orthonormal and center is invariant across pivots',()=>{
 for(const axis of [0,1,2])for(const tilt of [-90,-47,0,25,90])for(const turn of [-90,-14,0,55,90]){
  const {right,up,normal}=basis(axis,tilt,turn)
  equal(dot(right,up),0);equal(dot(up,normal),0);equal(dot(right,normal),0)
  for(const unit of [right,up,normal])equal(dot(unit,unit),1)
  const p=plane(axis,tilt,turn)
  p.point(50,50).forEach((x,i)=>equal(x,pivot[i]))
  const [min,max]=bounds(v,pivot,normal)
  for(const distance of [min,max]){
   const center=plane(axis,tilt,turn,distance).center
   assert.ok(center.every((x,i)=>x>=-1e-7&&x<=dim[i]-1+1e-7))
   assert.ok(center.some((x,i)=>Math.min(Math.abs(x),Math.abs(x-dim[i]+1))<1e-7))
  }
 }
})
test('Interpolated linear ramp with nonunit slope, negative bias and padded neighbors',()=>{
 equal(scalar(v,1.2,2.3,3.4,true),2*(1.2+7*2.3+63*3.4)-1)
 equal(scalar(v,1.2,2.3,3.4,false),2*(1+14+189)-1)
 assert.ok(Number.isNaN(scalar(v,-1,2,3,true)))
 assert.ok(Number.isNaN(scalar({...v,padding:1},.5,0,0,true)))
 equal(scalar({...v,padding:1},0,0,0,true),-1)
 equal(scalar(v,6,8,10,true),1383)
})
test('Reference lines lie in both planes, parallel offsets do not create false lines',()=>{
 assert.equal(intersection(plane(0),plane(0),v.step),'same')
 assert.equal(intersection(plane(0),plane(0,0,0,2),v.step),null)
 for(const i of [0,1,2]){
  const p=plane(0,22,-14,1),ref=plane(i),line=intersection(ref,p,v.step)
  assert.equal(line.length,2)
  for(const pt of line)equal(dot(ref.point(...pt).map((x,k)=>(x-p.center[k])*v.step[k]),p.normal),0)
 }
})
test('Unknown orientation uses storage axes and no anatomical claim',()=>{
 assert.equal(orientation([1,0,0],false),'+I')
 assert.equal(orientation([0,-1,0],true),'P')
})
test('Anisotropic physical offset and flipped native X map to source samples',()=>{
 const flip={...v,coord:[[-1,0,0,6],[0,1,0,0],[0,0,1,0]]}
 const p=plane(2,0,0,.5),hit=pick(flip,p,50,50,true)
 assert.deepEqual(hit.point,[4,4,5])
 equal(hit.source,2*(2+7*4+63*5)-1)
 equal(hit.value,hit.source)
 const out=raster(flip,p,{width:1600,center:800})
 assert.equal(out[(50*101+50)*4],Math.round(hit.source*255/1599))
})
test('MRI direct source round trip across multiple tilted slices and spacings',async()=>{
 const vol=await readBlob(new Blob([readFileSync(new URL('../../dist/mri/t1.bin',import.meta.url))]))
 let hits=0
 for(const offset of [-32,0,19])for(const axis of [0,1,2]){
  const p=layout(vol,[98,116,94],{axis,tilt:33,turn:1,zoom:1,offset},385)
  for(let y=0;y<385;y+=13)for(let x=0;x<385;x+=11){
   const h=pick(vol,p,x,y,true)
   if(!h)continue
   hits++;assert.equal(h.index,locate(vol,...h.point));equal(h.source,vol.values[h.index]*vol.slope+vol.bias)
  }
 }
 console.log('Oblique MRI picks',hits)
 assert.ok(hits>4000)
})
