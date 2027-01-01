import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {angleDegrees,ellipseStats,measurement} from '../../dist/mri/motion.js';
import {readBlob,locate,planes} from '../../dist/mri/volume.js';

function sample(){
  return {
    dim:[5,5,5],native:[5,5,5],step:[1,2,3],strides:[1,5,25],unit:'mm',transform:'sform',
    slope:2,bias:-14,values:Float64Array.from({length:125},(_,i)=>i),
    coord:[[1,0,0,0],[0,1,0,0],[0,0,1,0]]
  };
}
const near=(n,expected)=>assert.ok(Math.abs(n-expected)<1e-9,n+' vs '+expected);
test('Middle point is the vertex, anisotropic angles respect every plane',()=>{
  const v=sample();
  for(let k=0;k<3;k++){
    const [u,w]=planes[k].axes;
    const a=[4,2],b=[2,2],c=[4,4];
    const expected=Math.atan2(v.step[w],v.step[u])*180/Math.PI;
    near(angleDegrees(v.step,k,a,b,c),expected);
    near(angleDegrees(v.step,k,c,b,a),expected);
    near(measurement(v,'angle',k,2,[a,b,c]).angleDeg,expected);
    assert.equal(angleDegrees(v.step,k,b,b,a),null);
    assert.equal(angleDegrees(v.step,k,a,b,[0,2]),180);
    assert.equal(angleDegrees(v.step,k,a,b,[2,0]),90);
  }
});
test('Ellipse membership, area, population SD and intensity are independent of display settings',()=>{
  const v=sample();
  for(let k=0;k<3;k++){
    const [u,w]=planes[k].axes;
    const stats=ellipseStats(v,k,2,[0,0],[4,4]);
    const values=[];
    for(let x=0;x<5;x++)for(let y=0;y<5;y++){
      if((x-2)**2+(y-2)**2>4)continue;
      const pos=[2,2,2];pos[u]=x;pos[w]=y;
      values.push(2*v.values[locate(v,...pos)]-14);
    }
    assert.equal(stats.n,13);assert.equal(stats.validCells,13);
    assert.equal(stats.areaMm2,13*v.step[u]*v.step[w]);
    assert.equal(stats.unit,'intensity');
    near(stats.min,Math.min(...values));near(stats.max,Math.max(...values));
    const mean=values.reduce((a,b)=>a+b)/13;
    near(stats.mean,mean);
    near(stats.sd,Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/13));
    const windowed={...v,low:100,high:200,window:{width:22,center:33},inverted:true};
    assert.deepEqual(ellipseStats(windowed,k,2,[4,4],[0,0]),stats);
  }
});
test('Nonfinite padding and outside reformatted cells are excluded, real zero remains valid',()=>{
  const v=sample();v.values.fill(NaN);
  assert.equal(ellipseStats(v,0,2,[0,0],[4,4]),null);
  v.values[62]=0;v.values[63]=Infinity;
  const stats=ellipseStats(v,0,2,[0,0],[4,4]);
  assert.deepEqual(stats,{n:1,mean:-14,sd:0,min:-14,max:-14,unit:'intensity',areaMm2:2,validCells:1,excludedCells:12});
  assert.equal(measurement(v,'distance',0,2,[[2,2],[3,2]]),null);
  const w=sample();w.strides=null;w.coord[0][3]=-2;
  const shifted=ellipseStats(w,0,2,[0,0],[4,4]);
  assert.equal(shifted.n,9);assert.equal(shifted.excludedCells,4);
  assert.equal(shifted.areaMm2,18);
});
test('Repeated native voxels in a reformat count once toward intensity but preserve displayed area',()=>{
  const v=sample();v.strides=null;v.coord[0][0]=.25;
  const stats=ellipseStats(v,0,2,[0,0],[4,4]);
  const ids=new Set();
  for(let x=0;x<5;x++)for(let y=0;y<5;y++){
    if((x-2)**2+(y-2)**2<=4)ids.add(locate(v,x,y,2));
  }
  assert.equal(stats.validCells,13);assert.equal(stats.n,ids.size);assert.ok(stats.n<13);
  near(stats.mean,[...ids].reduce((sum,id)=>sum+id*2-14,0)/ids.size);
  assert.equal(stats.areaMm2,26);
});
test('Measurements refuse malformed inputs and suppress physical quantities when units are missing',()=>{
  const v=sample();v.unit='';v.transform='storage';
  const points=[[0,0],[4,4]];
  assert.equal(measurement(v,'distance',0,2,points),null);
  const roi=measurement(v,'roi',1,2,points);
  assert.equal(roi.stats.areaMm2,null);assert.equal(roi.plane,'J plane');
  assert.equal(roi.slice,3);
  for(const pair of [[[0,0],[0,4]],[[0,0],[4,0]],[[0,0],[1,1]],[[1,2],[5,4]],[[-1,0],[1,2]],[[.3,3],[1,1]]]){
    assert.equal(measurement(v,'roi',0,2,pair),null);
  }
  assert.equal(measurement(v,'roi',0,5,points),null);
  assert.equal(measurement(v,'other',0,2,points),null);
});
test('The export includes new geometry and aggregate values only',()=>{
  const v=sample();v.intensityUnit='HU';v.filename='private scan';v.patient='private';
  const points=[[0,0],[4,4]];
  const item=measurement(v,'roi',0,2,points);
  assert.equal(item.stats.unit,'HU');points[0][0]=4;
  assert.equal(item.points[0][0],0);
  assert.deepEqual(Object.keys(item).sort(),['plane','points','slice','stats','type']);
  assert.doesNotMatch(JSON.stringify(item),/private|values|patient|filename|slope|bias/);
  assert.deepEqual(item,JSON.parse(JSON.stringify(item)));
});
test('Reference atlas produces identical results via direct and affine paths',async()=>{
  const v=await readBlob(new Blob([readFileSync(new URL('../../dist/mri/t1.bin',import.meta.url))]));
  v.reference=true;
  for(let k=0;k<3;k++){
    const a=measurement(v,'roi',k,94,[[60,70],[130,144]]);
    const b=measurement({...v,strides:null},'roi',k,94,[[60,70],[130,144]]);
    assert.deepEqual(a,b);
    assert.equal(a.stats.n,a.stats.areaMm2);
    assert.ok(a.stats.min<a.stats.mean&&a.stats.mean<a.stats.max);
  }
});

test('Synthetic CT series resolves geometry and HU before display windowing',async()=>{
  const {readSeries}=await import('../../dist/mri/dicom.js');
  const {fixture}=await import('../dicom/fixture.mjs');
  const v=await readSeries([fixture(2),fixture(0),fixture(1)]);
  const {stats}=measurement(v,'roi',0,1,[[0,0],[3,2]]);
  assert.equal(stats.n,4);
  assert.equal(stats.mean,-918.5);assert.equal(stats.unit,'HU');
  assert.equal(stats.min,-920);assert.equal(stats.max,-917);
  assert.equal(stats.areaMm2,4.5);
  near(stats.sd,Math.sqrt(1.25));
});
