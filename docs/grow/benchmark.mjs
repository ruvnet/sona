// Run at repo root with v3 commit available in local history.
import assert from 'node:assert/strict';
import {baseline,run,cases} from './fixture.mjs';
import * as current from '../../dist/mri/region.js';
import {planes} from '../../dist/mri/volume.js';

function measure(fn,iterations=1){
 const old=[],next=[];
 for(let i=0;i<26;i++){
  for(const m of i%2?[current,baseline]:[baseline,current]){
   const t=performance.now();
   for(let k=0;k<iterations;k++)fn(m);
   if(i>=5)(m===current?next:old).push((performance.now()-t)/iterations);
  }
 }
 const stats=a=>{
  a.sort((a,b)=>a-b);
  return {medianMs:+a[10].toFixed(4),p95Ms:+a[19].toFixed(4)};
 };
 return {baseline:stats(old),current:stats(next),ratio:+(old[10]/next[10]).toFixed(2)};
}
// Separately account for all Uint32 queue allocations, excluding mask and JS
// metadata. No instrumented code runs inside the timings.
function queueBytes(m,args){
 const Native=globalThis.Uint32Array;
 let bytes=0;
 try{
  globalThis.Uint32Array=class extends Native{
   constructor(n){super(n);bytes+=this.byteLength}
  };
  run(m,args);
 }finally{globalThis.Uint32Array=Native}
 return bytes;
}
console.log(process.version,process.arch);
for(const [name,args] of Object.entries(await cases())){
 const [vol,pos]=args;
 const {mask,stats}=run(current,args);
 assert.deepEqual({mask,stats},run(baseline,args));
 const images=planes.map(({axes:[u,v]})=>new Uint8ClampedArray(vol.dim[u]*vol.dim[v]*4));
 function blend(m){
  for(let k=0;k<3;k++)m.blendRegion(vol,k,pos,images[k],mask);
 }
 const queue=[baseline,current].map(m=>queueBytes(m,args));
 const grow=measure(m=>run(m,args),name==='CT insert'?10:1);
 const overlay=measure(blend,4);
 console.log(name,{voxels:stats.voxelCount,maskBytes:mask.byteLength,queueBytes:queue,grow,overlay});
}
