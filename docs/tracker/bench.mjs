import {Worker} from 'node:worker_threads'
import {once} from 'node:events'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {makeFilter} from '../../dist/mirror/tracker/filter.js'
import {pathToFileURL} from 'node:url'

export const sample=()=>gunzipSync(readFileSync(new URL('../photo/suggest-build/sample.rgb.gz',import.meta.url)))
export async function workerLoop(callback){
 const worker=new Worker(new URL('./run.cjs',import.meta.url))
 const ask=async(data,transfer=[])=>{
  const ready=once(worker,'message',{signal:AbortSignal.timeout(10000)})
  worker.postMessage(data,transfer)
  return (await ready)[0]
 }
 try{await callback(ask)}finally{await worker.terminate()}
}
export async function bench(frames=120){
 const source=sample(),filter=makeFilter()
 const start=performance.now(),times=[]
 const stats={node:process.version,cpu:cpus()[0]?.model,frames}
 await workerLoop(async ask=>{
  const ready=await ask({type:'warm'})
  stats.backend=ready.data.backend
  stats.warmup=performance.now()-start
  let rgb=new Uint8Array(source.length)
  for(let i=0;i<=frames;i++){
   const now=performance.now()
   rgb.set(source)
   const {data,calls}=await ask({type:'live',rgb},[rgb.buffer])
   rgb=data.rgb
   const pose=filter(data.values,1024,1536,now)
   if(!pose?.anchors||calls.length!==3)throw Error('Fit failure or reloaded graph')
   const ms=performance.now()-now
   if(!i)stats.first=ms
   else times.push(ms)
  }
 })
 times.sort((a,b)=>a-b)
 return {...stats,p50:times[Math.ceil(.5*frames)-1],p95:times[Math.ceil(.95*frames)-1],average:times.reduce((a,b)=>a+b,0)/frames}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(await bench())
