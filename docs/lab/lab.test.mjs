import test from 'node:test'
import assert from 'node:assert/strict'
import {readBlob} from '../../dist/mri/volume.js'
import {readFileSync} from 'node:fs'
import {build,replay,unpack,digest} from '../../dist/lab/core.js'
const load=s=>readFileSync(new URL('../../dist/'+s,import.meta.url))
async function engine(s){return (await WebAssembly.instantiate(load('lab/'+s+'.wasm'),{})).instance.exports}
test('RuField Rust baseline and replay agree with known profile',async()=>{
 const w=await engine('field'),line=(t,a)=>JSON.stringify({timestamp:t,subcarriers:a})
 const f=[line(0,[1,3]),line(1,[1,3]),line(2,[2,4])].join('\n')
 assert.deepEqual([...replay(w,f,2).values],[0,0,.5])
 assert.throws(()=>replay(w,f+'\n'+line(1,[3,2]),2))
 assert.throws(()=>replay(w,f+'\n'+line(4,[3]),2))
 assert.equal(replay(w,Array.from({length:300},(_,i)=>line(i,[1,2])).join("\n"),16).values.length,300)
})
test('RVF MNI round trip skips uniform slices and excludes requested radius',async()=>{
 const vol=await readBlob(new Blob([load('mri/t1.bin')]))
 const idx=await build(await engine('rvf'),vol)
 const hits=idx.search(94,6,2)
 console.log(idx.n,idx.bytes.length,hits)
 assert.equal(hits.length,6);assert.equal(new Set(hits).size,6)
 assert.ok(hits.every(j=>j>=0&&j<189&&Math.abs(j-94)>2))
 assert.equal(idx.n,155);for(let j=155;j<189;j++)assert.deepEqual(idx.search(j,6,2),[])
})
test('Session rejects corrupted payloads',async()=>{
 const payload=JSON.stringify({rows:[{source:'A',summary:'A',z:1,at:1,preview:'data:image/jpeg;base64,AAAA'}],index:''})
 const b={schema:'soma.session.1',payload,sha256:await digest(new TextEncoder().encode(payload))}
 assert.ok((await unpack(JSON.stringify(b))).rows[0].imported)
 await assert.rejects(unpack(JSON.stringify({...b,payload:payload+' '})))
})
import {compatible,render,locked,seal,unseal} from '../../dist/lab/compare.js'
test('Only separate renderings of the exact same local slice can be composited',()=>{
 const a={key:1,z:1,pixels:{width:2,height:1,data:[20,50,80,255,30,60,90,255]}}
 const b={...a,pixels:{...a.pixels,data:[10,50,80,255,50,60,90,255]}}
 assert.ok(compatible(a,b))
 for(const c of [a,null,{...b,key:2},{...b,imported:true},{...b,z:2},{...b,pixels:{...b.pixels,width:4}}])assert.ok(!compatible(a,c))
 const out=new Uint8ClampedArray(8)
 render(a,b,'wipe',50,out);assert.deepEqual([...out],[20,50,80,255,50,60,90,255])
 render(a,b,'blend',50,out);assert.equal(out[0],15)
 assert.equal(render(a,b,'diff',10,out),1)
 assert.equal(render(a,b,'diff',20,out),0)
})
test('Private session encryption rejects altered bytes, invalid passwords and truncation',async()=>{
 const s='sample study ☼',p='sample passphrase 123'
 const x=await seal(s,p),y=await seal(s,p)
 assert.ok(locked(x));assert.notDeepEqual(x,y)
 assert.equal(await unseal(x,p),s)
 await assert.rejects(unseal(x,'wrong password'))
 await assert.rejects(seal(s,'tiny'))
 await assert.rejects(unseal(y.subarray(0,49),p))
 x[35]^=1;await assert.rejects(unseal(x,p))
})
