// Input is a 192 square RGB thumbnail. The worker has no access to original files.
import {env, getBackend, io, setBackend, tensor4d} from '@tensorflow/tfjs-core'
import {loadGraphModel} from '@tensorflow/tfjs-converter'
import {setWasmPaths} from '@tensorflow/tfjs-backend-wasm'
import '@tensorflow/tfjs-backend-cpu'

async function load(){
 const base=new URL('./',self.location.href)
 async function asset(name){
  const r=await fetch(new URL(name,base),{mode:'same-origin',credentials:'omit'})
  if(!r.ok)throw Error('Unavailable')
  return r
 }
 async function setup(){
  env().set('WASM_HAS_MULTITHREAD_SUPPORT',false)
  setWasmPaths(base.href)
  let enabled=false
  try{enabled=await setBackend('wasm')}catch{}
  if(!enabled&&!await setBackend('cpu'))throw Error('Unavailable')
 }
 const [json,weightData]=await Promise.all([
  asset('movenet-lightning.json').then(r=>r.json()),
  asset('movenet-lightning.bin').then(r=>r.arrayBuffer()),
  setup()
 ])
 return loadGraphModel(io.fromMemory({modelTopology:json.modelTopology,weightSpecs:json.weightsManifest[0].weights,weightData}))
}
function infer(model,rgb){
 if(!(rgb instanceof Uint8Array)||rgb.length!==192*192*3)throw Error('Unexpected dimensions')
 const input=tensor4d(rgb,[1,192,192,3],'int32')
 let output
 try{
  output=model.execute(input)
  return Array.from(output.dataSync())
 }finally{output?.dispose();input.dispose()}
}

// Photo workers own one input. A live worker retains one graph until termination.
// Never enqueue work while the graph loads. A frame cannot trail another frame.
let live=null,busy=false
self.onmessage=async({data})=>{
 if(busy){self.postMessage(null);return}
 busy=true
 try{
  if(data?.type==='warm'){
   live??=await load()
   self.postMessage({status:'ready',backend:getBackend()})
  }else if(data?.type==='live'&&live){
   const values=infer(live,data.rgb)
   data.rgb.fill(0)
   self.postMessage({values,rgb:data.rgb},[data.rgb.buffer])
  }else if(data instanceof Uint8Array){
   const model=await load()
   try{self.postMessage(infer(model,data))}finally{model.dispose()}
  }else self.postMessage(null)
 }catch{self.postMessage(null)}finally{busy=false}
}
