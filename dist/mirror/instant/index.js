import {cropInput,orderFiles} from './infer.js'

// inputCanvas remains with the caller. The worker owns only two 288px crops,
// immutable local model handles and temporary inference buffers.
export async function infer(inputCanvas,files,onStatus=()=>{},signal,box){
  signal?.throwIfAborted()
  const pair=orderFiles(files)
  const {width,height}=inputCanvas
  if(width*height>4194304||width<16||height<16)throw Error('Choose a photo up to 2048 × 2048 pixels.')
  const ctx=inputCanvas.getContext('2d')
  if(!ctx)throw Error('Cannot read the photo on this device.')
  const rgba=ctx.getImageData(0,0,width,height).data
  const input=cropInput({rgba,width,height,box})
  rgba.fill(0)
  signal?.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module',name:'InstantHMR'})
    const timeout=setTimeout(()=>finish(null,Error('Body reconstruction timed out. Try the local computer workflow.')),120000)
    const abort=()=>finish(null,new DOMException('Reconstruction cancelled.','AbortError'))
    function finish(result,error){
      clearTimeout(timeout)
      signal?.removeEventListener('abort',abort)
      worker.terminate()
      if(error)reject(error)
      else resolve(result)
    }
    signal?.addEventListener('abort',abort,{once:true})
    worker.onmessage=({data})=>{
      if(data.status){
        try{onStatus(data.status)}catch(e){finish(null,e)}
      }else if(data.error)finish(null,Error(data.error))
      else finish(data.result)
    }
    worker.onerror=e=>{e.preventDefault();finish(null,Error('Could not start local 3D fitting. Try the local computer workflow.'))}
    worker.onmessageerror=()=>finish(null,Error('Could not read the body fit.'))
    try{worker.postMessage({input,files:pair},[input.image.buffer])}
    catch(e){finish(null,e)}
  })
}
