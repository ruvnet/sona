import test from 'node:test'
import assert from 'node:assert/strict'
import {MotionBudget,QueueProbe} from '../../dist/render-budget.js'
import {surface} from '../../dist/surface.js'

test('Drop only on sustained pressure, bound the floor and recover gradually',()=>{
 const b=new MotionBudget()
 const run=(n,ms)=>{for(let i=0;i<n;i++)b.sample(ms)}
 run(2,28);run(1,18);run(2,35);assert.equal(b.scale,1)
 run(1,35);assert.equal(b.scale,.85)
 run(9,40);assert.equal(b.scale,.7)
 run(9,10);assert.equal(b.scale,.7)
 run(1,10);assert.equal(b.scale,.85)
 run(10,10);assert.equal(b.scale,1)
 run(8,NaN);run(8,11000);assert.equal(b.scale,1)
 run(2,800);assert.equal(b.scale,.85)
})
test('WebGPU waits are sparse and stale callbacks cannot resize a new gesture',async()=>{
 const p=new QueueProbe()
 let finish,calls=0
 const device={queue:{onSubmittedWorkDone(){calls++;return new Promise(r=>{finish=r})}}}
 for(let i=0;i<40;i++)p.afterFrame({device})
 assert.equal(calls,1)
 p.stop();finish();await Promise.resolve()
 assert.equal(p.budget.fast,0);assert.equal(p.budget.slow,0)
 assert.equal(p.budget.scale,1)
})
test('WebGL fences never block and are reclaimed on exit',()=>{
 const p=new QueueProbe()
 let created=0,deleted=0,done=false
 const gl={TIMEOUT_EXPIRED:1,WAIT_FAILED:2,fenceSync:()=>++created,
  clientWaitSync(s,f,t){assert.equal(t,0);return done?3:1},
  deleteSync(){deleted++}}
 for(let i=0;i<12;i++)p.afterFrame({gl})
 assert.equal(created,1);assert.equal(deleted,0)
 done=true
 for(let i=0;i<4;i++)p.afterFrame({gl})
 assert.equal(deleted,1);assert.equal(created,2)
 p.stop();assert.equal(deleted,2)
})
test('Xray, selection and learning colors use the original response',()=>{
 for(const key of ['organs','muscles','skeleton','veins','arteries','nerves']){
  assert.deepEqual(surface(key,'xray'),surface(key,'atlas',false))
  assert.notDeepEqual(surface(key,'natural'),surface(key,'natural',false))
 }
 for(const key of ['skin','select','other'])assert.deepEqual(surface(key,'atlas'),surface(key,'atlas',false))
 assert.ok(surface('skeleton','atlas')[2]<surface('organs','atlas')[2])
})
