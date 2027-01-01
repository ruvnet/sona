import {test} from 'node:test';
import assert from 'node:assert/strict';
import {legacy} from '../slices/v3.mjs';
import {readBlob,parseVolume,limit} from '../../dist/mri/volume.js';
import {gzipSync} from 'node:zlib';

function volume(offset=352,le=false) {
 const buffer=new ArrayBuffer(offset+65536+77);
 const view=new DataView(buffer);
 const s=(p,n)=>view.setInt16(p,n,le),f=(p,n)=>view.setFloat32(p,n,le);
 view.setInt32(0,348,le);view.setUint32(344,0x6e2b3100);
 s(40,3);s(42,32);s(44,32);s(46,32);s(70,4);s(72,16);
 f(80,.7);f(84,1);f(88,2);f(108,offset);f(112,-2);f(116,4096);
 new Uint8Array(buffer).fill(221,348,offset);
 for(let i=0;i<32768;i++)s(offset+2*i,i-16384);
 return buffer;
}
test('Retain exactly one voxel payload with extensions, nonstandard offsets and trailing bytes',async()=>{
 for(const le of [false,true])for(const offset of [352,65538,131072]){
   const data=volume(offset,le),baseline=legacy.parseVolume(data.slice(0));
   for(const raw of [data,gzipSync(new Uint8Array(data))]){
     const result=await readBlob(new Blob([raw]));
     assert.deepEqual(result,baseline);
     assert.equal(result.values.buffer.byteLength,65536);
     assert.equal(result.values.byteOffset,0);
   }
   const keep=data.slice(0);assert.deepEqual(parseVolume(data),baseline);
   assert.deepEqual(new Uint8Array(data),new Uint8Array(keep));
 }
});
test('Reject truncated payloads, late CRC mismatch and excessive offsets',async()=>{
 const pack=b=>new Blob([gzipSync(new Uint8Array(b))]);
 const buf=volume();
 await assert.rejects(readBlob(pack(buf.slice(0,400))),/Truncated/);
 const bad=gzipSync(new Uint8Array(buf));
 bad[bad.length-7]^=1;
 await assert.rejects(readBlob(new Blob([bad])),/gzip/);
 new DataView(buf).setFloat32(108,limit,false);
 await assert.rejects(readBlob(pack(buf)),/misaligned/);
});
