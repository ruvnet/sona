import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeFilter,unpack} from '../../dist/mirror/tracker/filter.js'
import {createTracker} from '../../dist/mirror/tracker/index.js'
import {projectLayerPoint,reference} from '../../dist/photo/warp.js'
import {sample,workerLoop} from './bench.mjs'

const source=sample()
function crop(w,h){
 const rgb=new Uint8Array(source.length),scale=Math.max(w,h)/192
 for(let j=0;j<192;j++)for(let i=0;i<192;i++){
  const sx=Math.floor((i-96)*scale/8+96),sy=Math.floor(((j-96)*scale+h/2)/8)
  if(sx<0||sx>=192||sy<0||sy>=192||Math.abs((j-96)*scale)>=h/2||Math.abs((i-96)*scale)>=w/2)continue
  const a=(sy*192+sx)*3,b=(j*192+i)*3
  for(let k=0;k<3;k++)rgb[b+k]=source[a+k]
 }
 return rgb
}
test('Persistent WASM detects full body and upper body crops, drops blank, restores fit without graph reload',async()=>{
 await workerLoop(async ask=>{
  const {data:ready,calls:assets}=await ask({type:'warm'})
  assert.equal(ready.backend,'wasm')
  assert.equal(assets.length,3)
  assert.ok(assets.some(name=>name.endsWith('.wasm')))
  const filter=makeFilter()
  let i=0
  async function run(rgb,width=1024,height=1536){
   const {data,calls}=await ask({type:'live',rgb},[rgb.buffer])
   assert.equal(rgb.byteLength,0)
   assert.deepEqual(calls,assets)
   assert.equal(data.rgb.length,source.length)
   assert.equal(data.rgb.some(Boolean),false)
   return filter(data.values,width,height,++i*33)
  }
  const pose=await run(new Uint8Array(source))
  assert.equal(pose.visible,17);assert.ok(pose.score>.65);assert.equal(pose.partial,false)
  assert.ok(Math.abs(pose.anchors.left[0]-305)<30)
  assert.ok(Math.abs(pose.anchors.feet[1]-1491)<30)
  assert.ok(projectLayerPoint(reference.shoulders[0],pose.anchors).every(Number.isFinite))
  for(const h of [980,660]){
   const p=await run(crop(940,h),940,h)
   assert.equal(p.partial,true)
   assert.ok(Math.abs(p.anchors.crown[1]-46)<30)
   assert.ok(p.anchors.feet[1]>h)
   assert.equal(p.anchors.ankles,undefined)
  }
  const lost=await run(new Uint8Array(source.length))
  assert.equal(lost.anchors,null)
  const again=await run(new Uint8Array(source))
  assert.deepEqual(again.points,again.filtered)
  assert.ok(again.anchors)
  assert.equal((await ask({type:'live',rgb:new Uint8Array(20)})).data,null)
 })
})

function synthetic(dx=0,score=.9){
 return [[50,11],[52,9],[48,9],[54,11],[46,11],[60,22],[40,22],[63,37],[37,37],[66,51],[34,51],[56,49],[44,49],[56,71],[44,71],[56,90],[44,90]]
 .flatMap(([x,y])=>[y/100,(x+dx)/100,score])
}
test('Removes model letterboxing and rejects pad landmarks, empty dimensions or invalid results',()=>{
 const data=synthetic()
 assert.equal(unpack(null,100,100),null)
 assert.equal(unpack(data,100,0),null)
 assert.equal(unpack(data,NaN,100),null)
 assert.equal(unpack(data.slice(1),100,100),null)
 const p=unpack(data,500,1000)
 assert.ok(Math.abs(p[5][0]-.70)<1e-8)
 assert.ok(Math.abs(p[5][1]-.22)<1e-8)
 assert.equal(unpack(data,1000,500)[0][2],0)
 data[40]=Infinity
 assert.equal(unpack(data,100,100),null)
})
test('Adaptive smoothing tracks fast motion, damps jitter, resets on source resize and dropout',()=>{
 const f=makeFilter(),run=(t,x,s=.9,w=100)=>f(synthetic(x,s),w,w,t)
 assert.ok(run(0,0).anchors)
 const jitter=run(33,.2),fast=run(66,11)
 assert.ok(jitter.filtered[0][0]>.5&&jitter.filtered[0][0]<jitter.points[0][0])
 assert.ok(Math.abs(fast.filtered[0][0]-fast.points[0][0])<.003)
 assert.equal(run(99,0,.1).anchors,null)
 for(const p of [run(132,8),run(165,0,.9,200),run(500,6,.9,200)])assert.deepEqual(p.filtered,p.points)
 assert.equal(f(null,100,100,600),null)
})
test('Bent elbows follow the subject. Crossed hands retain joint identity but cannot fold the atlas',()=>{
 const data=synthetic()
 data[8*3]=.26;data[8*3+1]=.29
 data[10*3]=.16;data[10*3+1]=.25
 const f=makeFilter(),p=f(data,1000,1000,0)
 assert.deepEqual(p.anchors.elbows[0],[290,260])
 assert.deepEqual(p.anchors.wrists[0].map(Math.round),[250,160])
 data[10*3+1]=.69
 const crossed=f(data,1000,1000,300)
 assert.ok(crossed.points[10][0]>crossed.points[9][0])
 assert.equal(crossed.anchors.wrists,undefined)
})
test('Loss of either shoulder or reversal of anatomical sides hides overlay immediately',()=>{
 const f=makeFilter(),v=synthetic()
 assert.ok(f(v,100,100,0).anchors)
 v[5*3+2]=.1
 assert.equal(f(v,100,100,33).anchors,null)
 v[5*3+2]=.9
 for(let i=1;i<v.length;i+=3)v[i]=1-v[i]
 assert.equal(f(v,100,100,66).anchors,null)
})
function mock(t){
 const calls=[],queue=new Map(),cleared=[],posted=[],handlers=new Map(),events=[]
 let id=0,worker
 const ctx={fillRect(){},drawImage(...args){calls.push(args)},getImageData:()=>({data:new Uint8Array(192*192*4)})}
 const canvas={getContext:()=>ctx}
 globalThis.document={createElement:()=>canvas,hidden:false}
 globalThis.window={addEventListener:(type,fn)=>handlers.set(type,fn),removeEventListener:type=>handlers.delete(type)}
 globalThis.requestAnimationFrame=fn=>{queue.set(++id,fn);return id}
 globalThis.cancelAnimationFrame=i=>queue.delete(i)
 globalThis.Worker=class{
  constructor(url){assert.match(url.pathname,/photo\/pose\/worker\.js$/);worker=this}
  postMessage(data,transfer){posted.push(structuredClone(data,{transfer}))}
  terminate(){cleared.push(1)}
 }
 let now=1000
 t.mock.method(performance,'now',()=>now)
 t.after(()=>{for(const key of ['document','window','Worker','requestAnimationFrame','cancelAnimationFrame'])delete globalThis[key]})
 return {calls,queue,cleared,posted,handlers,events,canvas,
  track:source=>createTracker(source,{onPose:p=>events.push(p),onError:e=>events.push(e)}),
  tick(){now+=34;const [i,fn]=queue.entries().next().value;queue.delete(i);fn(now)},
  ready(){worker.onmessage({data:{status:'ready',backend:'wasm'}})},
  receive(values=synthetic()){now+=10;worker.onmessage({data:{values,rgb:posted.at(-1).rgb}})}
 }
}
test('Canvas refreshes continuously without queued frames and stop releases all buffers and pending work',async t=>{
 const m=mock(t),task=await m.track({width:400,height:400})
 t.after(task.stop)
 assert.equal(m.posted.length,1);assert.equal(m.posted[0].type,'warm')
 m.ready()
 for(let i=1;i<=3;i++){
  m.tick()
  assert.equal(m.queue.size,0)
  assert.equal(m.posted.length,i+1)
  assert.equal(m.posted.at(-1).type,'live')
  m.receive()
  assert.equal(m.events.length,i)
  assert.equal(m.events.at(-1).backend,'wasm')
  assert.equal(m.events.at(-1).ms,10)
 }
 task.stop();task.stop()
 assert.equal(m.queue.size,0)
 assert.equal(m.handlers.size,0)
 assert.equal(m.cleared.length,1)
 assert.equal(m.canvas.width,0)
})
test('Video ignores repeated timestamps, hidden documents and stale orientation, then stops on page exit',async t=>{
 const m=mock(t),video={videoWidth:300,videoHeight:600,currentTime:0,readyState:1},task=await m.track(video)
 t.after(task.stop)
 m.ready();m.tick()
 assert.equal(m.calls.length,0)
 video.readyState=4;document.hidden=true;m.tick()
 assert.equal(m.calls.length,0)
 document.hidden=false;m.tick()
 assert.deepEqual(m.calls[0].slice(1),[48,0,96,192])
 video.videoWidth=600;video.videoHeight=300
 m.receive()
 assert.equal(m.events.length,0)
 m.tick()
 assert.equal(m.calls.length,1)
 video.currentTime+=.2;m.tick();m.receive()
 assert.equal(m.events.length,1)
 assert.deepEqual(m.calls[1].slice(1),[0,48,192,96])
 m.handlers.get('pagehide')()
 assert.equal(m.cleared.length,1)
 assert.equal(m.queue.size,0)
})
test('Bad worker responses stop capture and emit a single user facing error',async t=>{
 const m=mock(t),task=await m.track({width:300,height:300})
 t.after(task.stop)
 m.ready();m.tick();m.receive(null)
 assert.equal(m.events.length,1)
 assert.ok(m.events[0] instanceof Error)
 assert.equal(m.cleared.length,1)
 assert.equal(m.queue.size,0)
})
