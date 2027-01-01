import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { parseVolume, readBlob, pixels, locate, limit } from '../../dist/mri/volume.js';

function fixture(little=true) {
  const buffer=new ArrayBuffer(352+2*24);
  const h=new DataView(buffer);
  const s=(p,v)=>h.setInt16(p,v,little);
  const f=(p,v)=>h.setFloat32(p,v,little);
  h.setInt32(0,348,little);
  h.setUint32(344,0x6e2b3100,false);
  s(40,3);s(42,2);s(44,3);s(46,4);
  s(70,4);s(72,16);
  f(76,1);f(80,1);f(84,2);f(88,3);f(108,352);
  for(let n=0;n<24;n++)s(352+n*2,n-12);
  return {buffer,h,s,f};
}
for(const le of [true,false]) {
  test((le?'Little':'Big')+' endian compressed and uncompressed signed volumes',async()=>{
    const {buffer,f}=fixture(le);
    f(112,-2);f(116,15);
    for(const blob of [new Blob([buffer]),new Blob([gzipSync(Buffer.from(buffer))])]){
      const v=await readBlob(blob);
      assert.deepEqual(v.dim,[2,3,4]);
      assert.deepEqual(v.step,[1,2,3]);
      assert.equal(v.transform,'storage');
      assert.equal(v.values[locate(v,1,2,3)],11);
      assert.equal(v.high,39);assert.equal(v.low,-7);
      assert.equal(v.values[1],-11);
    }
  });
}
test('Orthogonal slice extraction uses increasing RAS horizontally and decreasing vertically',()=>{
  const v=parseVolume(fixture().buffer);
  const observed=[0,1,2].map(i=>Array.from(pixels(v,i,[1,1,2],0,1,null,0)).filter((_,idx)=>idx%4===0).map(value=>Math.round(value*23/255)));
  assert.deepEqual(observed[0],[16,17,14,15,12,13]);
  assert.deepEqual(observed[1],[20,21,14,15,8,9,2,3]);
  assert.deepEqual(observed[2],[19,21,23,13,15,17,7,9,11,1,3,5]);
});
test('Sform dominates qform, correct flips and anisotropic scaling',()=>{
  const {buffer,s,f}=fixture();
  s(252,1);s(254,2);
  f(280,-2);f(292,7);f(300,4);f(320,8);
  const v=parseVolume(buffer);
  assert.equal(v.transform,'sform');
  assert.deepEqual(v.dim,[2,3,4]);assert.deepEqual(v.step,[2,4,8]);
  assert.deepEqual(v.offset,[5,0,0]);
  assert.equal(locate(v,0,0,0),1);assert.equal(locate(v,1,2,3),22);
});
test('Qform axis swaps with negative qfac',()=>{
  const {buffer,s,f}=fixture();
  s(252,1);f(76,-1);f(264,Math.SQRT1_2);
  const v=parseVolume(buffer);
  assert.equal(v.transform,'qform');assert.deepEqual(v.dim,[3,2,4]);
  assert.equal(locate(v,0,0,0),22);assert.equal(locate(v,2,1,3),1);
});
test('Oblique grid excludes empty corners and preserves center',()=>{
  const {buffer,s,f}=fixture();
  s(252,1);f(264,Math.sin(Math.PI/8));
  const v=parseVolume(buffer);
  assert.equal(locate(v,0,0,0),-1);
  assert.ok(locate(v,...v.dim.map(n=>Math.floor(n/2)))>=0);
});
test('Scalar floating point, affine scale and intercept',()=>{
  const {buffer,s,f}=fixture();
  const data=new Uint8Array(352+4*24);
  s(70,16);s(72,32);f(112,3);f(116,-50);
  data.set(new Uint8Array(buffer));const array=new Float32Array(data.buffer,352);
  array.fill(17.5);array[9]=25.25;array[6]=NaN;
  const v=parseVolume(data.buffer);
  assert.equal(v.low,2.5);assert.equal(v.high,25.75);
});
test('Reject malformed, unsupported and truncated files',async()=>{
  for(const mutate of [
    ({s})=>s(40,2),({s})=>{s(40,4);s(48,2);},({s})=>s(42,-1),
    ({s})=>s(44,1500),({s})=>s(254,1),({s})=>s(70,128),
    ({s})=>s(72,8),({f})=>f(108,600),({f})=>f(108,0),
    ({h})=>h.setInt8(344,0),({s,f})=>{s(252,1);f(256,3.5);},
    ({s,f})=>{s(254,1);f(280,1);f(300,1);f(320,1);f(292,NaN);}
  ]) {
    const fix=fixture();mutate(fix);assert.throws(()=>parseVolume(fix.buffer));
  }
  assert.throws(()=>parseVolume(new ArrayBuffer(351)));
  await assert.rejects(readBlob({size:limit+1}),/128 MiB/);
  await assert.rejects(readBlob(new Blob([new Uint8Array([31,139,0,1,2])])),/gzip/);
});
const reference={
  t1:['421a10e872fd6cadae7f61d358dffbcc1795a497d61ee76c5dda2503e1a1e9e6',198],
  gm:['97a5ca69bd24db37a9cb7b32525e1733a209af904129bf1cd36da06d24243bed',126],
  wm:['382d92812de4744f9c86c7a0e4f680dc317a0a50e4da1f0153618a6798c7b7db',124]
};
const asset=key=>readFileSync(new URL('../../dist/mri/'+key+'.bin',import.meta.url));
test('Real atlas and tissue files have expected checksums, dimensions, geometry and central voxel values',async()=>{
  const ref={};
  for(const [key,[sha,val]] of Object.entries(reference)){
    const bytes=asset(key);
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
    const vol=await readBlob(new Blob([bytes]));
    ref[key]={...vol,key};
    assert.deepEqual(vol.dim,[197,233,189]);assert.deepEqual(vol.step,[1,1,1]);
    assert.deepEqual(vol.offset,[-98,-134,-72]);
    assert.equal(vol.values[locate(vol,98,116,94)],val);
  }
  const rgba=(key,alpha)=>pixels(ref.t1,0,[98,116,94],0,1,ref[key],alpha).slice((116*197+98)*4,(116*197+98)*4+4);
  const gm=rgba('gm',.7),wm=rgba('wm',.7);
  assert.ok(gm[0]>gm[2] && wm[2]>wm[0]);
  assert.deepEqual(rgba('gm',0),rgba('wm',0));
});
import { makeLocator } from '../../dist/mri/locator.js';
test('3D locator keeps slices aligned, fits mobile and desktop extents, and reuses unchanged textures',()=>{
  const flags=new Set();
  const grid={classList:{toggle:(key,on)=>on?flags.add(key):flags.delete(key),contains:key=>flags.has(key)}};
  const header={setAttribute:()=>{},querySelector:()=>({})};
  const button={setAttribute:()=>{}};
  const stage={clientHeight:175,clientWidth:166};
  let copies=0;
  const panes=[0,1,2].map(k=>({last:'point'+k,context:{canvas:{width:150,height:120}}}));
  const faces=panes.map(()=>({style:{},dataset:{},getContext:()=>({drawImage:()=>copies++})}));
  const space={style:{},querySelectorAll:()=>faces};
  const root={querySelector:name=>({'.grid':grid,'.space':space,'#angle':header,'#spatial':button,'.locator':stage}[name])};
  const viewer=makeLocator(root,panes,()=>{});
  button.onclick();
  assert.ok(flags.has('spatial'));
  const volume={dim:[197,233,189],step:[1,1,1]};
  const center=[98,116,94];
  for(const [w,h] of [[166,175],[350,332],[734,536]]){
    stage.clientWidth=w;stage.clientHeight=h;
    viewer.paint(volume,center);
    const lengths=[faces[0].style.width,faces[0].style.height,faces[1].style.height].map(s=>parseFloat(s));
    assert.ok(Math.hypot(...lengths)<=Math.min(w,h));
    faces.forEach(face=>assert.match(face.style.transform,/translate[XYZ]\(0px\)/));
  }
  assert.equal(copies,3);
  panes[0].last='new slice';
  viewer.paint(volume,[98,116,100]);
  assert.equal(copies,4);
  assert.match(faces[0].style.transform,/translateZ\([1-9]/);
  const before=space.style.transform;
  stage.onkeydown({key:'ArrowLeft',preventDefault:()=>{},stopPropagation:()=>{}});
  assert.notEqual(space.style.transform,before);
  header.onclick();assert.ok(flags.has('focused'));
  button.onclick();assert.ok(!flags.size);
});
test('Direct stride path matches general affine sampler in every plane, with an overlay',async()=>{
  const v=await readBlob(new Blob([asset('t1')]));
  const gm=await readBlob(new Blob([asset('gm')]));
  assert.ok(v.strides);
  for(let i=0;i<3;i++){
    const args=[i,[97,178,121],-.05,1.14,{key:'gm',values:gm.values},.64];
    assert.deepEqual(pixels(v,...args),pixels({...v,strides:null},...args));
  }
});
