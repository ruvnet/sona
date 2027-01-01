// No scan paths, filenames or inputs are interpolated into resource requests.
import {readBlob} from './volume.js';
import {unpackPhantom,verifyPhantom} from './phantom.js';

export async function decode(kind,files,progress){
 if(['segments','segmentMR','pair'].includes(kind)){
  const {readPair,labelStats,overlap,taskFromHeader}=await import('./segments.js')
  const demo=kind!=='pair',brain=kind==='segmentMR'
  async function asset(name){
   const r=await fetch(new URL('./'+name+'.bin',import.meta.url))
   if(!r.ok)throw Error('Example unavailable.')
   return r.blob()
  }
  if(demo)files=await Promise.all((brain?['t1','segment-mr']:['segment-study','segment-model']).map(asset))
  const vol=await readPair(files,brain)
  vol.demo=demo;vol.brain=brain;vol.predicted=demo
  vol.engine=demo?(brain?'TotalSegmentator 2.18 · MRI · CPU':'TotalSegmentator 2.18 · CT · 64³ tiles'):'Local labels · '+vol.segments.task
  if(brain)vol.reference=true
  if(demo&&!brain){
   let task
   const other=await readBlob(await asset('segment-labels'),(bytes,le)=>{task=taskFromHeader(bytes,le)})
   vol.alternate=labelStats(vol,other,task)
   vol.comparison=overlap(vol,vol.alternate)
  }
  return vol
 }
 if(kind==='nifti'){
  if(files.length!==1)throw Error('Choose a single NIfTI volume.');
  return readBlob(files[0]);
 }
 if(kind!=='dicom'&&kind!=='phantom')throw Error('Unsupported source.');
 const {readSeries}=await import('./dicom.js');
 if(kind==='phantom'){
  const res=await fetch(new URL('./phantom.bin',import.meta.url));
  if(!res.ok)throw Error('Could not open the synthetic CT.');
  files=unpackPhantom(await res.arrayBuffer());
 }
 const vol=await readSeries(files,{onProgress:progress});
 if(kind==='phantom')vol.check=await verifyPhantom(vol);
 return vol;
}
