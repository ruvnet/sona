import assert from 'node:assert/strict';
import {fixture} from '../dicom/fixture.mjs';
import {baseline} from './reference.mjs';
import {readSeries} from '../../dist/mri/dicom.js';
import {readFile} from 'node:fs/promises';
import {unpackPhantom} from '../../dist/mri/phantom.js';
const make=(size,count,opts)=>Array.from({length:count},(_,i)=>fixture(i,{
  cols:size,rows:size,pixel:(z,j)=>((z*137+j*943)^((z+j)*13))&65535,...opts
})).reverse();
const load=async()=>unpackPhantom((await readFile(new URL('../../dist/mri/phantom.bin',import.meta.url))).buffer);
const round=n=>+n.toFixed(2);
const N=Number(process.env.SOMA_PAIRS||12);
console.log('Node',process.version,process.arch,N,'alternating measured pairs per case');
for(const [name,get] of [['CT phantom',load],['CT signed 12',()=>make(512,64,{signed:true})],['MR unsigned 16',()=>make(512,64,{modality:'MR',stored:16})]]){
  const files=await get();
  const implementations=[baseline,readSeries],times=[[],[]],bytes=[];
  for(const fn of implementations){
    let total=0;
    const instrument=blob=>{
      const read=blob.arrayBuffer.bind(blob),slice=blob.slice.bind(blob);
      blob.arrayBuffer=()=>{total+=blob.size;return read()};
      blob.slice=(...args)=>instrument(slice(...args));
      return blob;
    };
    await fn(files.map(b=>instrument(b.slice())));
    bytes.push(total);
  }
  assert.deepEqual(await readSeries(files),await baseline(files));
  for(let i=-2;i<N;i++)for(const k of i%2?[1,0]:[0,1]){
    const t=performance.now();
    await implementations[k](files);
    if(i>=0)times[k].push(performance.now()-t);
  }
  const q=(list,frac)=>list.slice().sort((a,b)=>a-b)[Math.ceil(frac*list.length)-1];
  const median=times.map(xs=>q(xs,.5));
  console.log({name,bytes,medianMs:median.map(round),p90Ms:times.map(xs=>round(q(xs,.9))),speedup:round(median[0]/median[1])});
}
