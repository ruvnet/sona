import test from 'node:test'
import assert from 'node:assert/strict'
import {heart,brightness,acceleration,lines,monitor,camera,serial} from '../../dist/lab/sensors.js'
import {readFileSync} from 'node:fs'
const packet=(...a)=>heart(new DataView(Uint8Array.from(a).buffer))
test('Heart Rate Service encoding and contact status',()=>{
 assert.deepEqual(packet(0,72),{bpm:72,contact:false})
 assert.deepEqual(packet(31,2,1,0,0,1,2),{bpm:258,contact:true})
 assert.deepEqual(packet(6,80),{bpm:80,contact:true})
 for(const bytes of [[],[1,80],[4,72],[0,0],[16,62,3],[8,72],[16,72],[128,72]])assert.equal(packet(...bytes),null)
})
test('Absent or untrusted motion is never a zero measurement',()=>{
 const a={x:3,y:0,z:4}
 assert.equal(acceleration({acceleration:a}),null)
 assert.equal(acceleration({isTrusted:true,acceleration:{...a,x:null}}),null)
 assert.equal(acceleration({isTrusted:true,acceleration:a}),5)
 assert.equal(acceleration({isTrusted:true,acceleration:{x:0,y:0,z:0}}),0)
})
test('Camera samples average green channel only',()=>{
 assert.equal(brightness(Uint8Array.of(255,20,30,255,120,60,0,255)),40)
})
const row=(t,a=[1,2])=>JSON.stringify({timestamp:t,subcarriers:a})+'\n'
test('USB framing spans reads and rejects malformed streams',()=>{
 const feed=lines(),a=row(0)
 assert.equal(feed(a.slice(0,5)).length,0)
 assert.equal(feed(a.slice(5)+row(1)).length,2)
 for(const invalid of [row(1),row(2,[1]),row(2,[-1,2]),'bad\n','A'.repeat(65537)])assert.throws(()=>feed(invalid))
})
test('No generated recording in shipped Field modules',()=>{
 for(const f of ['lab','core','sensors'])assert.doesNotMatch(readFileSync(new URL('../../dist/lab/'+f+'.js',import.meta.url),'utf8'),/simulat|Math\.random|Math\.sin/i)
})
test('Late device approvals release resources without sampling',async()=>{
 const ac=new AbortController(),events=[]
 for(const [key,api] of Object.entries({mediaDevices:{getUserMedia:async()=>({getTracks:()=>[{stop:()=>events.push('closed')}]})},bluetooth:{requestDevice:async()=>({})},serial:{requestPort:async()=>({})}}))Object.defineProperty(navigator,key,{value:api})
 globalThis.document={createElement:()=>({})}
 const pending=[monitor,camera,serial].map(f=>f(ac.signal,()=>events.push('unexpected')))
 ac.abort()
 await Promise.all(pending)
 assert.deepEqual(events,['closed'])
})
import {liveField} from '../../dist/lab/sensors.js'
import {replay} from '../../dist/lab/core.js'
test('Incremental RuField matches a separate full WASM replay across chunk boundaries',async()=>{
 const engine=async()=>(await WebAssembly.instantiate(readFileSync(new URL('../../dist/lab/field.wasm',import.meta.url)))).instance.exports
 const feed=lines(),process=liveField(await engine(),16)
 let text='',data,n=0
 for(const count of [5,11,1,15,204,1,450]){
  let chunk=''
  for(let j=0;j<count;j++,n++)chunk+=row(n/20,[1+n%3,3+n%5])
  text+=chunk
  data=process(feed(chunk))
  if(n<=16){assert.equal(data,null);continue}
  const batch=replay(await engine(),text,16)
  assert.deepEqual(data.values,[...batch.values])
  assert.deepEqual(data.t,batch.t)
 }
})
