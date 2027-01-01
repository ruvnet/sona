import { test } from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {prepare} from '../../dist/data.js'
import {createSearch} from '../../dist/search/index.js'
import {catalog,portals,entryList,source,fact,motionFor} from '../../dist/learn/model.js'
import {groups} from '../../dist/learn/groups.js'
const read=file=>readFileSync(new URL('../../dist/'+file,import.meta.url))
const raw=JSON.parse(read('models/index.json'))
const rawIds=new Set(raw.map(o=>o.id))
const items=prepare(raw.slice())
const named=Object.fromEntries(items.map(o=>[o.name,o]))
const views=portals.map(mode=>[mode,catalog(mode,items)])
test('serialized groups and runtime selection IDs match the model pipeline',()=>{
 assert.deepEqual(groups,JSON.parse(read('models/groups.json')))
 assert.equal(raw.length,1531)
 assert.equal(items.length,1544)
 assert.equal(new Set(items.map(o=>o.id)).size,items.length)
 for(const g of groups)assert.equal(named[g.name].id,g.id)
 assert.equal(named.Brain.ids.length,93)
 assert.equal(named.Heart.ids.length,13)
})
test('every study target has one independently highlighted instance and no repeated triangles',()=>{
 let scenarios=0
 for(const [mode,rows] of views){
  const cases=mode==='functions'?rows.flatMap(path=>path.steps.map(([s])=>({path,m:named[s]}))):rows.map(m=>({m}))
  for(const {m,path} of cases)for(const isolated of [true,false])for(const deep of mode==='brain'?[true,false]:[false]){
   const entries=entryList({mode,m,items,isolated,deep,path})
   assert.deepEqual(entries.filter(e=>e.selected).map(e=>e.part.id),[m.id])
   if(isolated)assert.equal(entries.length,1)
   const ids=entries.flatMap(e=>e.part.ids||[e.part.id])
   assert.equal(new Set(ids).size,ids.length,m.name)
   assert.ok(ids.every(id=>rawIds.has(id)),m.name)
   scenarios++
  }
 }
 assert.equal(scenarios,934)
})
test('every atlas card has a role, a detail and an HTTPS reading. Nine selections animate',()=>{
 assert.deepEqual(views.map(([_,rows])=>rows.length),[131,103,20])
 for(const [mode,rows] of views)if(mode!=='functions')for(const m of rows){
  assert.ok(fact(m)?.role&&fact(m)?.detail,m.name)
  assert.equal(new URL(source(m).url).protocol,'https:')
 }
 assert.equal(items.filter(m=>motionFor(m)).length,9)
})
test('RuVector retrieves all brain and organ names including original composites',async()=>{
 const index=await createSearch(items,{wasm:read('search/ruvector_wasm_bg.wasm')})
 assert.equal(index.engine,'RuVector WASM')
 try{
  for(const [mode,rows] of views)if(mode!=='functions')for(const m of rows)assert.equal(index.search(m.name)[0]?.id,m.id,m.name)
 }finally{index.dispose()}
})

test('movement ends in a right hand with the corresponding 27 bones',()=>{
 const entries=entryList({items,m:named['Right opponens pollicis'],mode:'functions'})
 assert.equal(entries.length,28)
 for(const {part} of entries.slice(0,-1)){
   assert.equal(part.layer,'skeleton')
   assert.match(part.name,/right/i)
 }
})
