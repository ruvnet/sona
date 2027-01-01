import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readBlob,planes,pixels} from '../../dist/mri/volume.js';
import {playback,nextFrame,rulerPoint,spacing,distance,locatorTexture} from '../../dist/mri/motion.js';

test('Cine visits each endpoint once, reverses and never skips a position',()=>{
  for(const count of [2,3,4,1024]){
    let position=0,direction=-1;
    const actual=[];
    for(let tick=0;tick<count*2-2;tick++){
      actual.push(position);
      ({position,direction}=nextFrame(position,count,direction));
    }
    const linear=Array.from({length:count},(_,k)=>k);
    assert.deepEqual(actual,[...linear,...linear.slice(1,-1).reverse()]);
    assert.equal(position,0);
  }
});

test('Cine starts paused, follows configured speed, avoids duplicate timers and cancels stale callbacks',()=>{
  let id=0,advances=0;
  const callbacks=new Map();
  const clock=playback(dir=>{advances++;return dir},fn=>{callbacks.set(id,fn);return id++},id=>callbacks.delete(id));
  function frame(time){
    assert.equal(callbacks.size,1);
    const [key,fn]=callbacks.entries().next().value;
    callbacks.delete(key);fn(time);
  }
  assert.equal(clock.active,false);assert.equal(callbacks.size,0);
  clock.play();clock.play();frame(0);frame(124);
  assert.equal(advances,0);
  frame(125);assert.equal(advances,1);
  clock.speed(4);frame(126);frame(375);assert.equal(advances,1);
  frame(376);assert.equal(advances,2);
  frame(8000);assert.equal(advances,3);
  const stale=callbacks.values().next().value;
  clock.pause();stale(9000);
  assert.equal(advances,3);assert.equal(callbacks.size,0);
  clock.play();frame(10000);frame(10250);clock.reset();
  assert.equal(clock.active,false);assert.equal(callbacks.size,0);assert.equal(advances,4);
});

test('Physical ruler respects units and disables unknown spacing',()=>{
  for(const [unit,step] of [['m',[.001,.002,.003]],['mm',[1,2,3]],['µm',[1000,2000,3000]]]){
    const scale=spacing({unit,step});
    assert.deepEqual(scale,[1,2,3]);
    assert.equal(distance(scale,0,[0,0],[3,2]),5);
    assert.equal(distance(scale,1,[0,0],[4,1]),5);
    assert.equal(distance(scale,2,[3,2],[0,0]),Math.hypot(6,6));
  }
  assert.equal(spacing({unit:'',step:[1,1,1]}),null);
  assert.equal(spacing({unit:'mm',step:[1,Infinity,1]}),null);
  assert.deepEqual(spacing({unit:'',step:[1,1,1],reference:true}),[1,1,1]);
});

const volume={
  dim:[4,5,6],native:[4,5,6],step:[1,2,3],strides:[1,4,20],
  coord:[[1,0,0,0],[0,1,0,0],[0,0,1,0]],values:new Float32Array(120)
};
test('Ruler maps screen coordinates into all planes and excludes empty or invalid positions',()=>{
  const rect={left:25,top:50,width:450,height:320};
  assert.deepEqual(rulerPoint(volume,0,2,rect,25,50),[0,4]);
  assert.deepEqual(rulerPoint(volume,1,2,rect,25,50),[0,5]);
  assert.deepEqual(rulerPoint(volume,2,2,rect,474,369),[4,0]);
  assert.equal(rulerPoint(volume,0,2,rect,475,370),null);
  const values=new Float32Array(volume.values).fill(NaN);
  assert.equal(rulerPoint({...volume,values},1,2,rect,45,50),null);
  const coord=[[1,0,0,-2],...volume.coord.slice(1)];
  assert.equal(rulerPoint({...volume,coord},1,2,rect,25,50),null);
});

test('Locator preserves nonzero MRI values in all planes, independent of windowing',async()=>{
  const atlas=await readBlob(new Blob([readFileSync(new URL('../../dist/mri/t1.bin',import.meta.url))]));
  const pos=[98,116,94];
  for(let k=0;k<3;k++){
    const src=pixels(atlas,k,pos,-.6,2.5,null,0),dest=new Uint8ClampedArray(src.length);
    const [u,v]=planes[k].axes;
    locatorTexture(atlas,k,pos,src,dest);
    const center=4*(Math.floor(atlas.dim[v]/2)*atlas.dim[u]+Math.floor(atlas.dim[u]/2));
    assert.equal(src[3],255);assert.equal(dest[3],0);
    assert.deepEqual(dest.slice(center,center+4),src.slice(center,center+4));
    const exposed=pixels(atlas,k,pos,.6,.1,null,0);
    const next=new Uint8ClampedArray(exposed.length);
    locatorTexture(atlas,k,pos,exposed,next);
    for(let j=3;j<src.length;j+=4)assert.equal(next[j],dest[j]);
  }
});
