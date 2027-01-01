// Display settings only. Never change geometry, camera units or picking.
export class MotionBudget {
 constructor(){this.reset()}
 reset(){this.level=0;this.slow=0;this.fast=0}
 get scale(){return [1,.85,.7][this.level]}
 sample(ms){
  if(!Number.isFinite(ms)||ms<0||ms>10000){this.slow=this.fast=0;return}
  this.slow=ms>24?this.slow+1:0
  this.fast=ms<12?this.fast+1:0
  if(this.slow>=3||(ms>80&&this.slow>=2)||this.fast>=10){
   this.level=Math.max(0,Math.min(2,this.level+(this.slow?1:-1)))
   this.slow=this.fast=0
  }
 }
}
// Completion latency includes queued work and scheduling. It is not GPU execution time.
// One outstanding sample maximum. Ignore samples that outlive the gesture.
export class QueueProbe {
 constructor(){this.budget=new MotionBudget();this.frames=0}
 stop(){
  if(this.pending?.sync)this.pending.gl.deleteSync(this.pending.sync)
  this.pending=null;this.frames=0;this.budget.reset()
 }
 afterFrame(backend){
  const now=performance.now()
  const previous=this.pending
  if(previous?.sync){
   const {gl,sync}=previous
   const status=gl.clientWaitSync(sync,0,0)
   if(status===gl.TIMEOUT_EXPIRED){this.frames++;return}
   gl.deleteSync(sync);this.pending=null
   // Polling is quantized to the next frame. Count an immediate completion
   // as headroom, even on displays refreshing at 30 Hz.
   if(status!==gl.WAIT_FAILED)this.budget.sample(this.frames===previous.frame?0:now-previous.start)
  }
  if(++this.frames%8||this.pending)return
  const queue=backend?.device?.queue,gl=backend?.gl
  if(queue?.onSubmittedWorkDone){
   const ticket=this.pending={}
   queue.onSubmittedWorkDone().then(()=>{
    if(this.pending===ticket){this.pending=null;this.budget.sample(performance.now()-now)}
   },()=>{if(this.pending===ticket)this.pending=null})
  }else if(gl?.fenceSync){
   const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
   if(sync)this.pending={gl,sync,start:now,frame:this.frames}
  }
 }
}
