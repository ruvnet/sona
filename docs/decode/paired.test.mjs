import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture,element} from '../dicom/fixture.mjs';
import {baseline} from './reference.mjs';
import {readSeries} from '../../dist/mri/dicom.js';

const files=(options={})=>[2,0,1].map(i=>fixture(i,{
  rows:131,cols:129,pixel:(z,x)=>((z+1)*347+x*373)^0xbeef,...(typeof options==='function'?options(i):options)
}));
async function equalStack(inputs){
  const a=[],b=[];
  const before=await baseline(inputs,{onProgress:value=>a.push(value)});
  const after=await readSeries(inputs,{onProgress:value=>b.push(value)});
  assert.deepEqual(after,before);
  assert.deepEqual(a,b);
  return after;
}

test('Exact v3 output across signedness, stored depth, shuffled slices and both encodings',async()=>{
  for(const signed of [false,true])for(const stored of [8,9,10,11,12,13,14,15,16]){
    await equalStack(files({signed,stored,modality:stored<12||stored===16?'MR':'CT',explicit:stored%2===0}));
  }
});

test('Calibration, invalid samples and histogram sample order are preserved',async()=>{
  for(const vary of [false,true])for(const padding of [false,true]){
    await equalStack(files(z=>({signed:true,tags:{
      0x00281053:['DS',vary?z+1.125:.875],0x00281052:['DS',vary?z-2.75:-4.125],
      ...(padding?{0x00280120:['SS',-512],0x00280121:['SS',1023]}:{})
    }})));
  }
  // The unusual value at global index one is missed by sampling stride two.
  const x=await equalStack(files({pixel:(z,i)=>z===0&&i===1?1777:5}));
  assert.deepEqual([x.low,x.high],[-1019,753]);
  const y=await equalStack(files({pixel:()=>5}));
  assert.deepEqual([y.low,y.high],[-1019.5,-1018.5]);
});

test('Oversized metadata, long data elements and valid trailing fields force full reparse',async()=>{
  const field=['OB',Buffer.alloc(11222)];
  for(const extra of [{meta:{0x00020102:field}},{tags:{0x00110010:field}},{tags:{0xfffcfffc:field}}]){
    await equalStack(files(extra));
  }
  const split=(await fixture(0,{rows:131,cols:129}).arrayBuffer()).byteLength-131*129*2;
  // Put the end of a Pixel Data header on both sides of the prefix boundary.
  for(const diff of [-2,0,2,6,12]){
    const size=8192+diff-split-12;
    await equalStack(files({tags:{0x00110010:['OB',Buffer.alloc(size)]}}));
  }
});

test('A final pixel payload must cover the file exactly or pass the original trailing field checks',async()=>{
  const series=files();
  const bytes=Buffer.from(await series[0].arrayBuffer());
  for(const bad of [bytes.subarray(0,-4),Buffer.concat([bytes,Buffer.alloc(2)]),
    Buffer.concat([bytes,element(0x7fe00010,'OW',Buffer.alloc(24))]),
    Buffer.concat([bytes,element(0x00280010,'US',4)])]){
    const inputs=[new Blob([bad]),...series.slice(1)];
    const error=async fn=>fn(inputs).then(()=>assert.fail('bad series accepted'),err=>err.message);
    assert.equal(await error(readSeries),await error(baseline));
  }
});

test('Short prefix read and cancellation during second pass do not release a partial volume',async()=>{
  const series=files();
  class ShortRead extends Blob{
    slice(start,end){return super.slice(start,end-2);}
  }
  const input=[new ShortRead([series[0]]),...series.slice(1)];
  await assert.rejects(readSeries(input),/Could not read/);
  const controller=new AbortController();
  await assert.rejects(readSeries(series,{signal:controller.signal,onProgress:t=>{if(t>.5)controller.abort()}}),{name:'AbortError'});
});

test('Small headers read only prefix plus pixels before returning a sorted volume',async()=>{
  const chunks=[];
  class Audit extends Blob{
    slice(start,end){chunks.push(end-start);return super.slice(start,end)}
    async arrayBuffer(){throw Error('unexpected full file request')}
  }
  const vol=await readSeries(files().map(file=>new Audit([file])));
  assert.deepEqual(chunks,[8192,8192,8192,33798,33798,33798]);
  assert.equal(vol.values.length,131*129*3);
});
