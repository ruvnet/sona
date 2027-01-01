import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Worker} from 'node:worker_threads'
import {infer} from '../../dist/mirror/instant/index.js'
import {runInstant,checkRecord} from '../../dist/mirror/records.js'
import {cropInput,names,orderFiles,specs,recover} from '../../dist/mirror/instant/infer.js'
const demo=JSON.parse(readFileSync(new URL('../../dist/mirror/instant/example.json',import.meta.url)))
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
function demoCanvas(){
  const rgb=gunzipSync(readFileSync(new URL('../photo/suggest-build/sample.rgb.gz',import.meta.url)))
  return {width:128,height:192,getContext(){return {getImageData(){
    const data=new Uint8ClampedArray(128*192*4)
    for(let y=0;y<192;y++)for(let x=0;x<128;x++){
      const i=3*(y*192+x+32)
      data.set([rgb[i],rgb[i+1],rgb[i+2],255],4*(y*128+x))
    }
    return {data}
  }}}}
}
test('InstantHMR example has closed index bounds, complete MHR70 labels and consistent projected endpoints',()=>{
  assert.deepEqual(names,demo.names)
  assert.equal(new Set(names).size,70)
  assert.equal(names[41],'right_wrist')
  assert.equal(names[62],'left_wrist')
  const checked=checkRecord(demo)
  assert.equal(checked.total,18439)
  assert.equal(demo.faces.length,36874)
  assert.equal(demo.mhr.length,204)
  assert.equal(demo.shape.length,45)
  assert.ok(checked.extent[1]>1.3&&checked.extent[1]<2.1)
  for(const i of [0,5,6,7,8,9,10,11,12,13,14,41,62]){
    const [x,y,z]=demo.joints[i].map((p,j)=>p+demo.cameraTranslation[j])
    const uv=[demo.width/2-demo.focalPx*x/z,demo.height/2+demo.focalPx*y/z]
    assert.ok(distance(uv,demo.points[i])<demo.height*.035,'keypoint '+names[i])
  }
})
test('Two crops preserve RGB channels, focal length, z padding and pixel centers',()=>{
  const rgba=new Uint8Array(480*720*4)
  for(let i=0;i<rgba.length;i+=4){rgba[i]=41;rgba[i+1]=56;rgba[i+2]=223;rgba[i+3]=255}
  const input=cropInput({rgba,width:480,height:720})
  assert.equal(input.image.length,288*288*6)
  assert.deepEqual([...input.image.slice(0,3)],[0,0,0])
  const mid=3*(144*288+144)
  assert.deepEqual([...input.image.slice(mid,mid+3)],[41,56,223])
  assert.deepEqual(input.cam,[Math.hypot(480,720)*1.05,240,360])
  assert.equal(input.cond[0],0)
  assert.throws(()=>cropInput({rgba,width:480,height:720,box:[3,5,14,22]}))
  assert.throws(()=>cropInput({rgba,width:720,height:720}))
})
test('Wrong sizes, altered model bytes and aborted requests are rejected before runtime load',async()=>{
  assert.throws(()=>orderFiles([{size:0},{size:123}]))
  const fake=specs.map(s=>({size:s.size,arrayBuffer:async()=>new ArrayBuffer(2)}))
  assert.equal(orderFiles([...fake].reverse())[0],fake[0])
  await assert.rejects(recover(null,fake),/Unexpected model/)
  await assert.rejects(infer(null,null,undefined,AbortSignal.abort()),{name:'AbortError'})
})
class Bridge{
  constructor(url,o){
    assert.equal(o.type,'module')
    assert.equal(url.pathname.split('/').at(-1),'worker.js')
    this.worker=new Worker(new URL('./worker.mjs',import.meta.url))
    this.worker.on('message',data=>this.onmessage({data}))
    this.worker.on('error',e=>{console.error(e);this.onerror({preventDefault(){}})})
  }
  terminate(){this.worker.terminate()}
  postMessage(request,transfer){
    assert.equal(request.input.image.length,288*288*6)
    assert.equal(request.input.rgba,undefined)
    this.worker.postMessage(request,transfer)
  }
}
test('Staged weights run through the actual model loader, WASM worker and atlas importer without outbound photo calls',async t=>{
  const requested=[],statuses=[]
  const originalFetch=globalThis.fetch,originalWorker=globalThis.Worker
  globalThis.fetch=async (path,o)=>{
    assert.match(path,/^\.\/mirror\/weights\/[01]\.[0-6]\.bin$/)
    assert.deepEqual(Object.keys(o).sort(),['credentials','mode','signal'])
    assert.equal(o.credentials,'omit')
    assert.equal(o.mode,'same-origin')
    requested.push(path)
    const f=readFileSync(new URL('../../dist/'+path,import.meta.url))
    return {ok:true,blob:async()=>new Blob([f])}
  }
  globalThis.Worker=Bridge
  t.after(()=>{globalThis.fetch=originalFetch;globalThis.Worker=originalWorker})
  const {body}=await runInstant(demoCanvas(),s=>statuses.push(s),new AbortController().signal)
  assert.equal(requested.length,9)
  assert.ok(statuses.at(-1).includes('surface'))
  assert.equal(body.source,'InstantHMR')
  assert.equal(body.vertices.length,demo.vertices.length)
  assert.deepEqual(body.faces,demo.faces)
  assert.equal(body.model,'medium-commercial-fit2')
  for(const i of [0,5,6,7,8,9,10,11,12,13,14,41,62]){
    const pixel=body.points[i].map(v=>v*8)
    assert.ok(distance(pixel,demo.points[i])<demo.height*.05,'coordinate '+names[i])
  }
})
