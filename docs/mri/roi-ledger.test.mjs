import assert from 'node:assert/strict';
import test from 'node:test';
import {createTransport} from '../../dist/mri/transport.js';

// Minimal DOM fixture, no browser or storage. Exercise the actual event
// handlers and the plain data exported by the running transport.
class Item extends EventTarget {
  constructor(){
    super();
    this.children=[];this.style={};this.classList={toggle(){},contains(){return false}};
    this.refs={};this.options=[{},{},{}];this.attributes={};
  }
  append(...children){this.children.push(...children)}
  replaceChildren(){this.children=[];this.refs={}}
  setAttribute(name,value){this.attributes[name]=value}
  set innerHTML(s){if(s.includes('ellipse'))this.children=Array.from({length:6},()=>new Item())}
  querySelector(key){return this.refs[key]??=new Item()}
  querySelectorAll(){return []}
  getBoundingClientRect(){return {left:0,top:0,width:100,height:100}}
}
const mockVolume=()=>({
  native:[5,5,5],dim:[5,5,5],coord:[[1,0,0,0],[0,1,0,0],[0,0,1,0]],
  step:[1,2,3],strides:[1,5,25],transform:'sform',unit:'mm',
  slope:1,bias:0,values:new Float32Array(125).fill(11)
});
test('Ledger captures taps, drags and keyboard marks, jumps, deletes and clears on replacement or close',()=>{
  const mocks={document:Object.assign(new Item(),{createElement:()=>new Item(),createElementNS:()=>new Item()}),
    window:new Item(),requestAnimationFrame:()=>0,cancelAnimationFrame:()=>{}};
  const previous=Object.fromEntries(Object.keys(mocks).map(k=>[k,globalThis[k]]));
  Object.assign(globalThis,mocks);
  try{
    const root=new Item(),el=s=>root.querySelector(s);
    const panes=['Axial','Coronal','Sagittal'].map(title=>({
      pic:new Item(),stage:new Item(),el:new Item(),label:{textContent:title}
    }));
    const controller=new AbortController();
    let chosen=null;
    const cine=createTransport(root,panes,controller.signal,()=>{},idx=>chosen=idx);
    const v=mockVolume(),pos=[2,2,2];
    const xy=(x,y)=>({clientX:x,clientY:y});
    const tap=(x,y)=>{cine.start(0,xy(x,y));cine.end();cine.annotate()};
    cine.reset(v,pos);
    el('#roi').onclick();
    cine.start(0,xy(10,10));cine.move(0,xy(90,90));cine.annotate();cine.end();cine.annotate();
    const records=cine.records();
    assert.equal(records.length,1);assert.equal(records[0].stats.n,13);
    records[0].stats.mean=9;
    assert.equal(cine.records()[0].stats.mean,11);
    el('#measureAngle').onclick();tap(10,10);tap(10,50);tap(70,50);
    assert.equal(cine.records()[0].angleDeg,90);
    el('#ruler').onclick();tap(10,10);tap(70,50);
    assert.equal(cine.records()[0].distanceMm,5);
    cine.scrub(0);pos[2]=4;cine.annotate();
    const row=()=>el('#measurements').querySelector('.measure-list').children[0];
    row().children[0].onclick();
    assert.equal(chosen,0);assert.equal(pos[2],2);
    row().children[1].onclick();
    assert.equal(cine.records().length,2);
    cine.reset(v,pos);
    assert.equal(cine.records().length,2);
    cine.reset(mockVolume(),pos);
    assert.equal(cine.records().length,0);
    assert.equal(el('#measurements').hidden,true);
    const stage=panes[0].stage;
    const key=(key,shiftKey=false)=>stage.dispatchEvent(Object.assign(new Event('keydown'),{key,shiftKey}));
    key('ArrowRight');assert.equal(stage.tabIndex,-1);
    el('#roi').onclick();
    assert.equal(stage.tabIndex,0);
    key('ArrowLeft',true);key('ArrowDown',true);key('Enter');
    key('ArrowRight',true);key('ArrowUp',true);key(' ');
    assert.equal(cine.records().length,1);
    assert.deepEqual(cine.records()[0].points,[[0,0],[4,4]]);
    assert.equal(cine.records()[0].stats.n,13);
    assert.match(el('#measureStatus').textContent,/Mean 11/);
    key('ArrowRight');assert.equal(pos[0],4);
    el('#measureAngle').onclick();key('Enter');
    key('ArrowLeft');key('Enter');
    key('ArrowDown');key('Enter');
    assert.equal(cine.records()[0].angleDeg,90);
    el('#ruler').onclick();key('Enter');key('ArrowDown');key('Enter');
    assert.equal(cine.records()[0].distanceMm,2);
    controller.abort();
    assert.deepEqual(cine.records(),[]);
    assert.equal(el('#measurements').children.length,0);
  }finally{
    for(const [name,value] of Object.entries(previous)){
      if(value===undefined)delete globalThis[name];
      else globalThis[name]=value;
    }
  }
});
