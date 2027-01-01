import {readFile} from 'node:fs/promises'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readBlob,pixels} from '../../dist/mri/volume.js'
import {createWindow,paintWindow,windowModel} from '../../dist/mri/window.js'

const row=(values,extra={})=>({
  values:Float64Array.from(values),native:[values.length,1,1],dim:[values.length,1,1],
  coord:[[1,0,0,0],[0,1,0,0],[0,0,1,0]],strides:[1,values.length,values.length],
  slope:1,bias:0,...extra
})
const gray=(vol,center,width,invert=false)=>[...paintWindow(vol,0,[0,0,0],null,0,null,{center,width,invert})].filter((_,i)=>!(i%4))
const atlas=async key=>readBlob(new Blob([await readFile(new URL('../../dist/mri/'+key+'.bin',import.meta.url))]))

test('DICOM LINEAR examples cover integer, signed and threshold windows',()=>{
  assert.deepEqual(gray(row([-50,-49,-.5,48,49,50]),0,100),[0,3,128,252,255,255])
  assert.deepEqual(gray(row([-1,0,2047,2048,4095,4096]),2048,4096),[0,0,127,128,255,255])
  assert.deepEqual(gray(row([2047,2047.5,2047.51,2048]),2048,1),[0,0,255,255])
  assert.deepEqual(gray(row([-.6,-.5,-.49,0]),0,1,true),[255,255,0,0])
  assert.deepEqual(gray(row([0,.1,.2,.3,.4]),.7,1.4),[0,64,128,191,255])
})
test('Apply scaling before grayscale and keep invalid samples black under inversion',()=>{
  assert.deepEqual(gray(row([0,1,2,3],{slope:-2,bias:3}),.5,7),[255,170,85,0])
  const input=row([NaN,0,Infinity,1],{padding:0})
  assert.deepEqual(gray(input,129,256,true),[0,0,0,255])
  const v=row([0,0,0],{strides:null,coord:[[1,0,0,-1],[0,1,0,0],[0,0,1,0]]})
  assert.deepEqual(gray(v,128,256,true),[0,255,255])
  const overlay=paintWindow(v,0,[0,0,0],{key:'gm',values:[255,255,255]},1,null,{width:256,center:128,invert:true})
  assert.deepEqual([...overlay],[0,0,0,255,255,133,63,255,255,133,63,255])
})
test('Presets respect units and prioritize valid series values',()=>{
  const ct=row([-1024,34,80,1844],{intensityUnit:'HU',window:{width:97,center:35}})
  const model=windowModel(ct)
  assert.deepEqual(model.state,{center:35,width:97,invert:false,preset:'file'})
  assert.deepEqual(model.options.bone,{name:'CT bone',width:1500,center:300})
  for(const intensityUnit of ['','mm',undefined]){
    const other=windowModel({...ct,intensityUnit,window:{center:655,width:.5}})
    assert.equal(other.state.preset,'auto')
    assert.equal(other.options.brain,undefined)
    assert.equal(other.options.file,undefined)
  }
})
test('Sampling is bounded and preserves finite distributions, including constant signals',()=>{
  const input=new Float32Array(1000000)
  input.fill(12)
  const model=windowModel({values:input,low:12,high:12})
  assert.equal(model.bins.reduce((a,b)=>a+b),65536)
  assert.equal(model.state.width,2)
  assert.equal(model.state.center,12.5)
  assert.equal(windowModel(row([1,NaN,Infinity,2])).bins.reduce((a,b)=>a+b),2)
})
test('Real MNI152 planes preserve Auto output and tissue overlays under both geometry paths',async()=>{
  const vol=await atlas('t1'),map={key:'gm',values:(await atlas('gm')).values}
  const settings=windowModel(vol).state
  const pos=[98,116,94]
  for(const overlay of [null,map])for(const k of [0,1,2]){
    const previous=pixels(vol,k,pos,0,1,overlay,.7)
    const out=new Uint8ClampedArray(previous.length)
    assert.equal(paintWindow(vol,k,pos,overlay,.7,out,settings),out)
    for(let j=0;j<out.length;j++)assert(Math.abs(previous[j]-out[j])<=1)
    assert.deepEqual(paintWindow({...vol,strides:null},k,pos,overlay,.7,null,settings),out)
  }
})
class FixtureElement extends EventTarget{
  constructor(){super();this.style={setProperty(){}}}
  setAttribute(k,v){this[k]=v}
  getBoundingClientRect(){return {width:200,height:60}}
  setPointerCapture(){}
}
test('Controls update cache keys and output, support histogram dragging and detach on abort',()=>{
  const elements={}
  const root={querySelector:id=>elements[id]??=(new FixtureElement())}
  root.querySelector("#windowing").querySelector=root.querySelector
  let updates=0
  const cancel=new AbortController()
  const ctrl=createWindow(root,cancel.signal,()=>updates++)
  const elt=id=>elements['#wl-'+id]
  const event=(id,type,data={})=>elt(id).dispatchEvent(Object.assign(new Event(type),data))
  ctrl.reset(null);assert.equal(ctrl.state(),null)
  const vol=row([0,1,255],{low:0,high:255})
  ctrl.reset(vol)
  const first=ctrl.key()
  assert.equal(ctrl.state().width,256)
  event('invert','click')
  assert.notEqual(ctrl.key(),first)
  assert.equal(ctrl.paint(vol,0,[0,0,0],null,0)[0],255)
  elt('width').valueAsNumber=1
  event('width','input')
  assert.equal(ctrl.state().width,1)
  event('plot','pointerdown',{button:0,pointerId:1,clientX:0,clientY:0})
  event('plot','pointermove',{pointerId:1,clientX:100,clientY:30})
  assert.equal(ctrl.state().center,255.5)
  assert.equal(ctrl.state().width,128.5)
  event('plot','lostpointercapture')
  elt('preset').value='auto';event('preset','change')
  assert.equal(ctrl.state().center,128)
  ctrl.reset(vol)
  assert.equal(ctrl.key(),first)
  const previous=updates
  cancel.abort();event('invert','click')
  assert.equal(updates,previous)
  assert.equal(ctrl.state(),null)
})
test('Byte lookup preserves polarity, exact threshold and packed output offsets for all planes',()=>{
  const bytes=Uint8Array.from({length:256},(_,i)=>i)
  const vol={...row(bytes),dim:[8,8,4],native:[8,8,4],strides:[1,8,64],slope:-2,bias:127.25,values:bytes,padding:4}
  for(const invert of [true,false])for(const width of [1,2,90.5,600])for(const k of [0,1,2]){
    const fields={invert,width,center:-8.5}
    const pos=[4,2,0]
    const expected=paintWindow({...vol,strides:null},k,pos,null,0,null,fields)
    const data=new Uint8ClampedArray(expected.length+8).fill(97)
    const out=data.subarray(4,-4)
    assert.deepEqual(paintWindow(vol,k,pos,null,0,out,fields),expected)
    assert.equal(data[0],97);assert.equal(data.at(-1),97)
  }
})
test('Synthetic CT series uses HU after rescaling and MR remains uncalibrated',async()=>{
  const {fixture}=await import('../dicom/fixture.mjs')
  const {readSeries}=await import('../../dist/mri/dicom.js')
  const ct=await readSeries([2,0,1].map(i=>fixture(i,{pixel:(slice,j)=>1024+[0,40,200,400][j%4]})))
  const model=windowModel(ct)
  assert.deepEqual(model.state,{center:40,width:400,invert:false,preset:'file'})
  const output=paintWindow(ct,0,[0,0,1],null,0,null,model.state)
  const observed=[...output].filter((_,i)=>!(i%4)).sort((a,b)=>a-b)
  assert.deepEqual(observed,[102,102,102,128,128,128,230,230,230,255,255,255])
  const mr=windowModel(await readSeries([0,1,2].map(i=>fixture(i,{modality:'MR'}))))
  assert.equal(mr.unit,'a.u.')
  assert.equal(mr.state.preset,'auto')
  assert.equal(mr.options.chest,undefined)
})
