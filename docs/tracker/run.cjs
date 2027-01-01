// Emulate classic worker messaging while exercising the actual production bundle,
// graph, weights and WASM. Only the four explicitly named asset URLs can resolve.
const {parentPort}=require('node:worker_threads')
const fs=require('node:fs')
const path=require('node:path')
const base=path.resolve(__dirname,'../../dist/photo/pose')
const calls=[]
globalThis.self=globalThis
globalThis.WorkerGlobalScope=Object
globalThis.importScripts=()=>{throw Error('No dynamic code')}
globalThis.location=new URL('https://soma.invalid/photo/pose/worker.js')
globalThis.fetch=async(href,opts={})=>{
 const url=new URL(href)
 if(url.origin!==location.origin||url.search||url.hash||(opts.method&&opts.method!=='GET')||opts.body)throw Error('Unexpected network request')
 const file=path.basename(url.pathname)
 if(url.pathname!=='/photo/pose/'+file||!['tfjs-backend-wasm-simd.wasm','tfjs-backend-wasm.wasm','movenet-lightning.json','movenet-lightning.bin'].includes(file))throw Error(file)
 calls.push(file)
 return new Response(fs.readFileSync(path.join(base,file)),{headers:{'Content-Type':file.endsWith('wasm')?'application/wasm':'application/octet-stream'}})
}
globalThis.postMessage=(data,transfer)=>parentPort.postMessage({data,calls},transfer)
globalThis.process=undefined
require(path.join(base,'worker.js'))
parentPort.on('message',data=>globalThis.onmessage({data}))
