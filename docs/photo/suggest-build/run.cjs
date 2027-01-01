// Execute the checked in classic worker bundle against local files only.
const {workerData,parentPort}=require('node:worker_threads')
const fs=require('node:fs')
const path=require('node:path')
const {gunzipSync}=require('node:zlib')
const base=path.resolve(__dirname,'../../../dist/photo/pose')
const calls=[]
globalThis.self=globalThis
globalThis.WorkerGlobalScope=Object
globalThis.importScripts=()=>{throw Error('No dynamic code')}
globalThis.location=new URL('https://soma.invalid/pose/worker.js')
globalThis.fetch=async(href,opts={})=>{
 const url=new URL(href)
 if(url.origin!==location.origin||url.search||url.hash||(opts.method&&opts.method!=='GET')||opts.body)throw Error('Unexpected network request')
 const file=path.basename(url.pathname)
 calls.push(file)
 if(!['tfjs-backend-wasm-simd.wasm','tfjs-backend-wasm.wasm','movenet-lightning.json','movenet-lightning.bin'].includes(file))throw Error(file)
 return new Response(fs.readFileSync(path.join(base,file)),{headers:{'Content-Type':file.endsWith('wasm')?'application/wasm':'application/octet-stream'}})
}
globalThis.postMessage=values=>parentPort.postMessage({values,calls})
globalThis.process=undefined
require(path.join(base,'worker.js'))
const rgb=workerData==='blank'?new Uint8Array(192*192*3):new Uint8Array(gunzipSync(fs.readFileSync(path.join(__dirname,'sample.rgb.gz'))))
globalThis.onmessage({data:rgb})
