import {recover} from './infer.js'

self.onmessage=async({data:{input,files}})=>{
  try{
    const result=await recover(input,files,status=>self.postMessage({status}))
    self.postMessage({result})
  }catch(error){
    const message=error?.message||''
    self.postMessage({error:/^(Unexpected model|The model could not|Missing|Model verification)/.test(message)
      ?message:'Local reconstruction stopped. Check the weights and try a desktop browser.'})
  }finally{input.image.fill(0)}
}
