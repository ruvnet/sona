import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {prepare} from '../../dist/data.js'
import {adjustFit,neutral,example,template,pinch,dist} from '../../dist/photo/controls.js'
import {projectLayerPoint} from '../../dist/photo/warp.js'
import {markers} from '../../dist/photo/labels.js'
const close=(p,q)=>assert.ok(dist(p,q)<1e-7,JSON.stringify({p,q}))
test('Manual translation preserves the fitted pose and input',()=>{
 const source=structuredClone(example)
 assert.deepEqual(adjustFit(source,neutral()),example)
 const out=adjustFit(source,{x:50,y:20})
 close(out.knees[0],[479,1119])
 close(out.feet,[552,1511])
 assert.deepEqual(source,example)
})
test('Two finger transformations preserve touch anchors through zoom, rotation, translation and reversal',()=>{
 const a=example.left,b=example.right,na=[44,212],nb=[530,285]
 const fit=pinch(neutral(),a,b,na,nb,example)
 const moved=adjustFit(example,fit)
 close(moved.left,na);close(moved.right,nb)
 const undo=adjustFit(example,pinch(fit,na,nb,a,b,example))
 close(undo.crown,example.crown);close(undo.ankles[1],example.ankles[1])
})
test('Crop templates keep the crown inside and extend below cropped images',()=>{
 const [a,b,c]=['body','torso','head'].map(mode=>template(400,600,mode))
 assert.ok(a.feet[1]<600&&b.feet[1]>600&&c.feet[1]>b.feet[1])
 for(const p of [a,b,c]){
  assert.ok(p.crown[1]>0&&p.crown[1]<600)
  assert.equal(p.crown[0],200)
  assert.ok(p.left[0]<200&&p.right[0]>200)
 }
})
test('All 28 label placements map to catalog geometry and fixed public 3D routes',()=>{
 const raw=JSON.parse(readFileSync(new URL('../../dist/models/index.json',import.meta.url)))
 const named=Object.fromEntries(prepare(raw).map(p=>[p.name,p]))
 let count=0
 for(const system of ['atlas','skeleton','organs','brain','vessels','muscles']){
  for(const m of markers(system)){
   assert.ok(Object.hasOwn(named,m.name),m.name)
   const [x,y]=named[m.name].center
   assert.deepEqual(m.point,[Math.round(x*1400+540),Math.round(2464-y*1400)],m.name)
   const pt=projectLayerPoint(m.point,example)
   assert.ok(pt?.every(Number.isFinite),m.name)
   assert.match(m.href,/^\.\/#(brain|organs|structure)\/[A-Za-z0-9%]+$/)
   assert.equal(m.href.split('/').at(-1),encodeURIComponent(m.name))
   count++
  }
 }
 assert.equal(count,28)
})
