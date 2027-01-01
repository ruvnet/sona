import {verifyPipeline,benchmark} from './mri/verify.js';
import {readSeries} from './mri/dicom.js';
import {unpackPhantom} from './mri/phantom.js';
self.onmessage=async()=>{
 try{
  const file=await fetch(new URL('./mri/phantom.bin',import.meta.url));
  if(!file.ok)throw Error('Test series unavailable.');
  const vol=await readSeries(unpackPhantom(await file.arrayBuffer()));
  const checks=await verifyPipeline(vol);
  self.postMessage({checks});
  self.postMessage({timing:benchmark()});
 }catch(e){self.postMessage({error:e.name==='Error'?e.message:'Test unavailable in this browser.'})}
};
