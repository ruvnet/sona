import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import {projectPose,silhouette,suggest,stopSuggest} from '../../dist/photo/suggest.js'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
function infer(workerData){
 const worker=new Worker(new URL('./suggest-build/run.cjs',import.meta.url),{workerData})
 return new Promise((resolve,reject)=>{
  worker.once('message',resolve)
  worker.once('error',reject)
 }).finally(()=>worker.terminate())
}
const sample=()=>gunzipSync(readFileSync(new URL('./suggest-build/sample.rgb.gz',import.meta.url)))
const close=(pt,ref,tol=30)=>assert.ok(Math.hypot(pt[0]-ref[0],pt[1]-ref[1])<tol,pt+' vs '+ref)
test('Shipped Lightning graph and worker return the expected demo alignment in source coordinates',async()=>{
 const {values,calls}=await infer('example')
 assert.equal(values?.length,51)
 assert.equal(calls.length,3)
 assert.ok(calls.some(s=>s.endsWith('.wasm')))
 const pose=projectPose(values,1024,1536)
 assert.ok(pose)
 close(pose.crown,[504,46])
 close(pose.feet,[501,1491])
 close(pose.left,[305,349])
 close(pose.right,[706,349])
 for(const key of ['shoulders','hips','wrists','ankles','knees','elbows']){
  const [left,right]=pose[key]
  assert.ok(left[0]<right[0],key)
 }
 const doubled=projectPose(values,2048,3072)
 assert.deepEqual(doubled.left,pose.left.map(v=>2*v))
 for(const [index,v] of [[0,NaN],[17,.1],[45,.42],[15,.08],[31,NaN]]){
  const altered=values.slice();altered[index]=v
  assert.equal(projectPose(altered,1024,1536),null)
 }
 const uncertainty=values.slice();uncertainty[23]=.1
 assert.ok(!projectPose(uncertainty,1024,1536).elbows)
})
test('Blank thumbnail and malformed predictions are not accepted',async()=>{
 const {values}=await infer('blank')
 assert.equal(values.length,51)
 assert.equal(projectPose(values,1024,1536),null)
 assert.equal(projectPose([],1024,1536),null)
 assert.equal(projectPose(null,1024,1536),null)
})
test("Demo remains alignable using the silhouette fallback",()=>{
 const fit=silhouette(sample(),1024,1536)
 close(fit.crown,[504,46]);close(fit.feet,[501,1491])
 close(fit.left,[305,349]);close(fit.right,[706,349])
})
test('Silhouette accepts standing contours and rejects uniform, rectangle, cropped and noisy scenes',()=>{
 const rgb=new Uint8Array(192*192*3).fill(255)
 const block=(x,y,w,h,c=25)=>{for(let j=y;j<y+h;j++)rgb.fill(c,3*(j*192+x),3*(j*192+x+w))}
 assert.equal(silhouette(rgb,192,192),null)
 block(76,15,40,166)
 assert.equal(silhouette(rgb,192,192),null)
 rgb.fill(255)
 block(89,10,14,25);block(76,35,40,50);block(81,83,13,95);block(98,83,13,95)
 const fit=silhouette(rgb,960,960)
 assert.ok(fit)
 close(fit.left,[380,218],1)
 close(fit.crown,[480,50],1)
 close(fit.feet,[480,890],1)
 block(81,175,13,17)
 assert.equal(silhouette(rgb,960,960),null)
 for(let i=0;i<rgb.length;i++)rgb[i]=(i*19+i%13)%256
 assert.equal(silhouette(rgb,960,960),null)
})
test('Cancellation terminates the active worker and suppresses stale fallback',async t=>{
 let stopped=0
 const rgb=sample()
 const rgba=new Uint8ClampedArray(192*192*4)
 for(let i=0;i<rgb.length;i+=3)rgba.set(rgb.subarray(i,i+3),i/3*4)
 const ctx={fillRect(){},drawImage(){},getImageData:()=>({data:rgba})}
 globalThis.document={createElement:()=>({getContext:()=>ctx})}
 globalThis.Worker=class{postMessage(){} terminate(){stopped++}}
 t.after(()=>{delete globalThis.document;delete globalThis.Worker})
 const old=suggest({width:1024,height:1536})
 const next=suggest({width:1024,height:1536})
 stopSuggest()
 assert.equal(await old,null)
 assert.equal(await next,null)
 assert.equal(stopped,2)
})
