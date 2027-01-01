import {test} from 'node:test';
import assert from 'node:assert/strict';
import {project,progressive,targetAt} from '../../dist/mri/projection.js';
import {geometry} from '../../dist/mri/volume.js';
const vol={...geometry([2,2,3],[[1,0,0],[0,1,0],[0,0,1]],[0,0,0]),native:[2,2,3],
 values:Float32Array.from([0,9,NaN,5, -4,9,NaN,6, 0,2,NaN,7]),padding:2,slope:-2,bias:1};
test('Use scaled extrema and first ties, excluding nonfinite values and padding',()=>{
 const high=project(vol,0,0,2,'max');
 assert.deepEqual([...high.values],[NaN,-9,9,-17]);
 assert.deepEqual(targetAt(high,0,0,1),[0,0,1]);
 assert.equal(targetAt(high,0,0,0),null);
 assert.equal(targetAt(high,0,2,1),null);
 const low=project(vol,0,0,2,'min');
 assert.deepEqual([...low.depth],[-1,2,0,0]);
 assert.deepEqual(targetAt(low,0,1,0),[1,1,2]);
 const mean=project(vol,0,0,2,'mean');
 assert.deepEqual([...mean.depth],[-1,-1,-1,-1]);
 assert.equal(mean.values[1],-11);
 assert.equal(mean.values[3],-17);
});
test('Projection bounds are inclusive and invalid input stops immediately',()=>{
 assert.deepEqual([...project(vol,0,2,2,'max').values],[NaN,-13,1,NaN]);
 for(const p of [[3,0,1,'max'],[1,0,1,'sum'],[0,2,1,'min'],[0,-1,1,'max'],[0,0,3,'max']])
   assert.throws(()=>project(vol,...p),RangeError);
});
test('Cancel without partial display. Progressive results equal full results',async()=>{
 const controller=new AbortController();
 const args=[vol,0,0,2,'max'];
 assert.deepEqual(await progressive(args,controller.signal,()=>{}),project(...args));
 const big={...vol,values:new Uint8Array(512*512*48),dim:[512,512,48],strides:[1,512,512*512]};
 const partial=await progressive([big,0,0,47,'max'],controller.signal,()=>controller.abort());
 assert.equal(partial,null);
 assert.equal(await progressive(args,controller.signal,()=>{}),null);
});
