import {decode} from './decode.js';
self.onmessage=async({data:{kind,files}})=>{
 let last=-1;
 try{
  const data=await decode(kind,files,f=>{
   const pct=Math.floor(f*100);
   if(pct>=last+5&&pct<=100){postMessage({pct});last=pct;}
  });
  postMessage({data},[data.values.buffer,data.segments?.values.buffer,data.alternate?.values.buffer].filter(Boolean));
 }catch(err){
  const msg=err instanceof Error&&err.name==='Error'?err.message:'Unable to decode this volume. Check the file type, geometry and size.';
  postMessage({error:msg});
 }
};
