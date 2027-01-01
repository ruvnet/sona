import test from 'node:test';
import assert from 'node:assert/strict';
import {baseline,run,cases,fixture} from './fixture.mjs';
import {planes, locate} from '../../dist/mri/volume.js';
import * as current from '../../dist/mri/region.js';

function compare(args){
 const [vol,pos]=args;
 const prev=run(baseline,args),next=run(current,args);
 assert.deepEqual(next,prev);
 for(let k=0;k<3;k++){
  const [u,v]=planes[k].axes;
  const a=new Uint8ClampedArray(vol.dim[u]*vol.dim[v]*4);
  for(let j=0;j<a.length;j++)a[j]=j*17%256;
  const b=a.slice();
  current.blendRegion(vol,k,pos,a,next.mask);
  baseline.blendRegion(vol,k,pos,b,prev.mask);
  assert.deepEqual(a,b);
 }
}
test('Exact masks, stats and all overlay planes match v3 on CT, MRI and the two million cell limit',async()=>{
 for(const args of Object.values(await cases()))compare(args);
});
test('512 seeded volumes reproduce v3 across rotations, shear, subbyte rows, partial bytes and threshold ties',()=>{
 let seed=9876;
 function random(n){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(seed/4294967296*n);
 }
 const matrices=[undefined,[[0,0,-1],[0,2,0],[3,0,0]],[[1,0,0],[0,-1,0],[0,0,1]],[[1,.25,0],[.5,2,.125],[0,0,-3]]];
 const types=[Float32Array,Int16Array,Uint8Array,Float64Array];
 for(let k=0;k<512;k++){
  const dims=[2+random(29),2+random(13),2+random(9)];
  const v=fixture(dims,matrices[k%4],types[(k>>>2)%4]);
  v.slope=k%2?-.5:.5;v.bias=3;
  const pos=v.dim.map(n=>n>>1);
  const index=locate(v,...pos);
  assert.ok(index>=0);
  for(let j=0;j<v.values.length;j++)v.values[j]=[0,1,2,3,4,5,6,7,NaN,Infinity,-Infinity][random(11)];
  v.values[index]=2;
  const q=v.values[index]*v.slope+v.bias;
  compare([v,pos,q-random(5)*.5,q+random(5)*.5]);
 }
});
test('Alternating singleton and long connected runs reuse queue blocks without losing a frontier',()=>{
 const v=fixture([127,67,41]);
 for(let i=0;i<v.values.length;i++){
  const x=i%127;
  v.values[i]=(Math.floor(i/127)%2 && x%3===0)?0:1;
 }
 compare([v,[1,0,0],1,1]);
});
test('A paused growth exposes only numeric progress and is cancellable without returning a partial mask',()=>{
 const v=fixture([128,128,90]);
 const job=current.growRegion(v,[1,1,1],0,0);
 let last=0;
 for(let i=0;i<3;i++){
  const {value,done}=job.next();
  assert.equal(done,false);assert.ok(Number.isInteger(value)&&value>=last&&value<v.values.length);
  last=value;
 }
 assert.deepEqual(job.return(),{value:undefined,done:true});
 assert.deepEqual(job.next(),{value:undefined,done:true});
});
