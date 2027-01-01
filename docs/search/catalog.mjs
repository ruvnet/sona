import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {prepare} from '../../dist/data.js'
import {createSearch} from '../../dist/search/index.js'
const rows=prepare(JSON.parse(await readFile('dist/models/index.json')))
const samples=['Heart','Brain','Left kidney','Right femur','Liver','Right lung','Right clavicle','Skull','Spine','Pelvis','Rib cage','Right eye','Left eye','Right humerus']
const wasm=await readFile('dist/search/ruvector_wasm_bg.wasm')
const index=await createSearch(rows,{wasm})
assert.equal(index.engine,'RuVector WASM')
for (const q of samples)assert.equal(index.search(q)[0]?.name,q)
const times=[]
for (let i=0;i<300;i++){
 const t=performance.now()
 index.search(samples[i%samples.length])
 if(i>=20)times.push(performance.now()-t)
}
times.sort((a,b)=>a-b)
console.log(index.engine,rows.length,'catalog entries',samples.length,'exact matches. Median',times[140],'p95',times[266],'ms')
index.dispose()
