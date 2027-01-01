import {legacy} from '../slices/v3.mjs';
import {readBlob} from '../../dist/mri/volume.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
const pairs=process.argv.includes('--long')?40:12;
const raw=new Uint8Array(352+256*256*256*2);
const h=new DataView(raw.buffer);
h.setInt32(0,348,true);h.setUint32(344,0x6e2b3100);
for(const [p,v] of [[40,3],[42,256],[44,256],[46,256],[70,4],[72,16]])h.setInt16(p,v,true);
for(const p of [80,84,88,108])h.setFloat32(p,p===108?352:1,true);
const values=new Int16Array(raw.buffer,352);
for(let i=0;i<values.length;i++)values[i]=((17*i+Math.floor(i/35))&4095)-2048;
for(const [label,input] of [['MNI',readFileSync('dist/mri/t1.bin')],['32 MiB uncompressed',raw],['32 MiB gzip',gzipSync(raw)]]){
  const blob=new Blob([input]);
  assert.deepStrictEqual(await readBlob(blob),await legacy.readBlob(blob));
  const times=[[],[]];
  for(let j=-2;j<pairs;j++){
   for(const k of j%2?[1,0]:[0,1]){
    const start=performance.now();
    await [legacy.readBlob,readBlob][k](blob);
    if(j>=0)times[k].push(performance.now()-start);
   }
  }
  console.log(label,times.map(v=>{v.sort((a,b)=>a-b);return {median:(v[pairs/2-1]+v[pairs/2])/2,p90:v[Math.ceil(pairs*.9)-1]}}));
}
