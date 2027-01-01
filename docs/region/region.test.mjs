import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {geometry, locate, planes, readBlob} from '../../dist/mri/volume.js';
import {unpackPhantom} from '../../dist/mri/phantom.js';
import {locatorTexture} from '../../dist/mri/motion.js';
import {readSeries} from '../../dist/mri/dicom.js';
import {maxRegion, growRegion, blendRegion, createRegion} from '../../dist/mri/region.js';

function volume(native=[5,5,5],matrix=[[1,0,0],[0,1,0],[0,0,1]]) {
  return {native,...geometry(native,matrix,[3,-5,7]),unit:'mm',slope:1,bias:0,
    values:new Float32Array(native.reduce((a,b)=>a*b))};
}
function grow(...args){
  const work=growRegion(...args);
  let step;
  do step=work.next();while(!step.done);
  return step.value;
}
const contains=(bits,i)=>i>=0 && !!(bits[i>>>3]&(1<<(i&7)));
const asset=file=>readFileSync(new URL('../../dist/mri/'+file,import.meta.url));

test('Uses inclusive scaled intensities, finite voxels, six neighbours and no diagonal jumps',()=>{
  const v=volume();
  v.values.fill(NaN);v.slope=-2;v.bias=5;
  const center=locate(v,2,2,2);
  const voxels=[center,center+1,center-1,center+5,center-5,center+25,center-25];
  for(const i of voxels)v.values[i]=i%2?3:4;
  v.values[center+2]=Infinity;
  v.values[center+31]=3;
  v.values[center-50]=-Infinity;
  v.values[center+10]=4.001;
  const {mask,stats}=grow(v,[2,2,2],-3,-1);
  assert.equal(stats.voxelCount,7);
  assert.equal(stats.seedValue,-3);
  assert.equal(stats.touchesBoundary,false);
  assert.equal(stats.volume,7);assert.equal(stats.unit,'mm³');
  for(let i=0;i<125;i++)assert.equal(contains(mask,i),voxels.includes(i));
});

test('No wrap to the next row or plane',()=>{
  const v=volume();
  for(const pair of [[4,5],[24,25],[20,25],[21,26]]){
    v.values.fill(0);for(const i of pair)v.values[i]=7;
    const seed=[pair[0]%5,Math.floor(pair[0]/5),0];
    const {mask,stats}=grow(v,seed,7,7);
    assert.equal(stats.voxelCount,1);assert.ok(stats.touchesBoundary);
    assert.ok(!contains(mask,pair[1]));
  }
});

test('Affine determinant handles shear and reflection independently of view spacing',()=>{
  const v=volume([5,6,7],[[-2,.5,0],[0,3,0],[0,0,4]]);
  const pos=v.dim.map(d=>Math.floor(d/2));
  assert.ok(v.resampled);assert.equal(v.voxelVolume,24);
  assert.notEqual(v.step.reduce((a,b)=>a*b),24);
  const {stats}=grow(v,pos,0,0);
  assert.equal(stats.volume,5*6*7*24);assert.equal(stats.voxelCount,210);
  for(const unit of ['m','µm'])assert.equal(grow({...v,unit},pos,0,0).stats.unit,unit+'³');
  for(const bad of [{unit:''},{unit:'untrusted'},{voxelVolume:0},{voxelVolume:undefined},{voxelVolume:Infinity},{voxelVolume:Number.MAX_VALUE}]){
    const r=grow({...v,...bad},pos,0,0).stats;
    assert.equal(r.volume,null);assert.equal(r.unit,null);assert.equal(r.voxelCount,210);
  }
});

test('Mask overlay matches source voxel in every slice of all three planes, including oblique padding',()=>{
  for(const v of [volume(),volume([5,6,7],[[-2,1,0],[0,3,1],[0,0,4]])]){
    const pos=v.dim.map(d=>Math.floor(d/2));
    const seed=locate(v,...pos);v.values[seed]=1;v.values[seed+1]=1;
    const {mask}=grow(v,pos,1,1);
    let painted=0;
    for(let k=0;k<3;k++){
      const [u,j,w]=planes[k].axes,width=v.dim[u],height=v.dim[j];
      for(let z=0;z<v.dim[w];z++){
        pos[w]=z;
        const src=new Uint8ClampedArray(width*height*4).fill(83);
        blendRegion(v,k,pos,src,mask);
        let p=0;
        for(let y=height-1;y>=0;y--){
          for(let x=0;x<width;x++){
            pos[u]=x;pos[j]=y;
            const i=locate(v,...pos);
            const selected=i===seed || i===seed+1;
            assert.equal(src[p]!==83,selected);
            assert.equal(src[p+3],83);
            if(selected)painted++;p+=4;
          }
        }
      }
    }
    assert.ok(painted>=3);
  }
});

test('Rejects invalid thresholds, outside seeds, nonfinite intensities and oversized volumes',()=>{
  const v=volume();
  for(const args of [[0,-1],[NaN,1],[0,Infinity],[1,2]])assert.throws(()=>grow(v,[1,1,1],...args));
  for(const pos of [[-1,0,0],[0,0,5],[2,NaN,2]])assert.throws(()=>grow(v,pos,0,0));
  v.values[0]=NaN;assert.throws(()=>grow(v,[0,0,0],0,0));
  assert.throws(()=>grow({...v,native:[1024,1024,1024]},[1,1,1],0,0),/size/);
});

test('Two million voxels succeed. The next accepted voxel fails with no partial result.',()=>{
  const v=volume([200,100,100]);
  const {stats}=grow(v,[100,50,50],0,0);
  assert.equal(stats.voxelCount,maxRegion);
  const bigger=volume([201,100,100]);bigger.values.fill(1,maxRegion+1);
  assert.throws(()=>grow(bigger,[100,50,50],0,0),/2,000,000/);
});

test('Bundled T1 reference has a stable connected component',async()=>{
  const v=await readBlob(new Blob([asset('t1.bin')]));
  v.unit='mm';
  const r=grow(v,[98,116,94],190,210);
  assert.equal(r.stats.seedValue,198);
  assert.equal(r.stats.voxelCount,311679);
  assert.equal(r.stats.volume,311679);
  assert.equal(r.stats.touchesBoundary,false);
});

test('Synthetic CT maps the display seed into native IJK, counts the whole bounded stack correctly',async()=>{
  const raw=asset('phantom.bin');
  const v=await readSeries(unpackPhantom(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)));
  const {stats}=grow(v,[56,64,10],-1024,2976);
  assert.deepEqual(stats.seed,[63,56,10]);
  assert.equal(stats.seedValue,40);
  assert.equal(stats.voxelCount,301056);
  assert.equal(stats.volume,1070160);
  assert.equal(stats.unit,'mm³');
  assert.ok(stats.touchesBoundary);
});

// Exercise the event contract without a browser or any external packages.
test('UI captures seed, cancels cleanly, invalidates cache, hides and clears masks, exports safe data',t=>{
  let next=1;
  const tasks=new Map(),nodes=new Map();
  globalThis.requestAnimationFrame=f=>{tasks.set(next,f);return next++};
  globalThis.cancelAnimationFrame=id=>tasks.delete(id);
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame});
  const finish=()=>{while(tasks.size){const [id,fn]=tasks.entries().next().value;tasks.delete(id);fn()}};
  const node=name=>{
    if(!nodes.has(name)){
      const el=new EventTarget();
      Object.assign(el,{classList:{toggle(){}},value:'',checked:true});
      Object.defineProperty(el,'valueAsNumber',{get(){return this.value===''?NaN:Number(this.value)}});
      nodes.set(name,el);
    }
    return nodes.get(name);
  };
  const fire=(selector,kind='click')=>node(selector).dispatchEvent(new Event(kind));
  let paints=0;
  const controller=new AbortController();
  const panel={id:'region',querySelector:node};
  const root={innerHTML:'host controls',querySelector:selector=>selector==='#region'?panel:null};
  const ui=createRegion(root,controller.signal,()=>paints++);
  assert.equal(root.innerHTML,'host controls');
  assert.match(panel.innerHTML,/Segment/);
  const v=volume(),pos=[2,2,2];
  v.values[62]=42;v.private='not in report';
  ui.reset(v,pos);assert.equal(ui.state(),null);
  fire('.regionExact');fire('.regionForm','submit');
  pos[0]=3;ui.update(pos);finish();
  const state=ui.state();assert.equal(state.voxelCount,1);assert.deepEqual(state.seed,[2,2,2]);
  assert.equal(state.visible,true);
  assert.deepEqual(Object.keys(state).sort(),['method','seed','seedValue','lower','upper','voxelCount','volume','unit','touchesBoundary','visible'].sort());
  state.seed[0]=-1;assert.equal(ui.state().seed[0],2);
  const key=ui.key(),rgba=new Uint8ClampedArray(100);
  ui.blend(0,pos,rgba);assert.ok(rgba.some(Boolean));
  node('.regionVisible input').checked=false;fire('.regionVisible input','change');
  ui.blend(0,pos,rgba.fill(0));assert.ok(!rgba.some(Boolean));
  assert.equal(ui.state().visible,false);assert.notEqual(key,ui.key());
  fire('.regionForm','submit');finish();
  assert.match(node('.regionMessage').textContent,/outside/);
  assert.equal(ui.state(),null);
  fire('.regionExact');fire('.regionForm','submit');fire('.regionClear');finish();
  assert.equal(ui.state(),null);assert.equal(tasks.size,0);
  fire('.regionForm','submit');finish();
  assert.match(node('.regionMessage').textContent,/boundary/);
  fire('.regionClear');assert.equal(ui.state(),null);
  fire('.regionExact');fire('.regionForm','submit');
  ui.reset(null,null);finish();assert.equal(ui.state(),null);assert.ok(paints>0);
  ui.reset(v,pos);fire('.regionExact');fire('.regionForm','submit');
  controller.abort();assert.equal(tasks.size,0);
  assert.equal(ui.state(),null);
});


test('Locator preserves the tinted region in the axial, coronal and sagittal views',()=>{
  const v=volume();
  const pos=[2,2,2];v.values[62]=198;
  const {mask}=grow(v,pos,198,198);
  for(let k=0;k<3;k++){
    const src=new Uint8ClampedArray(100).fill(255),dst=new Uint8ClampedArray(100);
    blendRegion(v,k,pos,src,mask);
    locatorTexture(v,k,pos,src,dst);
    assert.deepEqual(Array.from(dst.slice(48,52)),Array.from(src.slice(48,52)));
    assert.equal(dst[51],255);assert.equal(dst[3],0);assert.ok(dst[49]<dst[48]);
  }
});
