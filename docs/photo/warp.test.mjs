import assert from 'node:assert/strict'
import {test} from 'node:test'
import {reference,projectLayerPoint,drawLayer} from '../../dist/photo/warp.js'
import {adjustFit,example,template} from '../../dist/photo/controls.js'

const layer={width:1080,height:2520}
const limbs=['shoulders','elbows','wrists','hips','knees','ankles']
const project=(m,[x,y])=>[x*m[0]+y*m[2]+m[4],x*m[1]+y*m[3]+m[5]]
const close=(p,q,e=1e-7)=>assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<e,p+' vs '+q)
const recorder=(scale=1)=>{
 const draws=[]
 let saved=0,matrix,clip=[]
 return {
  draws,get saved(){return saved},save(){saved++},restore(){saved--},
  getTransform(){return {a:scale,b:0,c:0,d:scale,e:0,f:0}},
  beginPath(){clip=[]},moveTo(x,y){clip.push([x,y])},lineTo(x,y){clip.push([x,y])},
  closePath(){},clip(){},transform(...m){matrix=m},
  drawImage(image,...args){draws.push({args,matrix,clip})}
 }
}
test('four point fit is a single affine draw at any zoom and orientation',()=>{
 for(const view of ['body','torso','head'])for(const turn of [0,38,-48]){
  const anchors=adjustFit(template(389,823,view),{size:1.15,width:.8,x:-70,y:20,turn})
  const ctx=recorder()
  assert.equal(drawLayer(ctx,layer,anchors),true)
  assert.equal(ctx.saved,0)
  assert.equal(ctx.draws.length,1)
  const {matrix}=ctx.draws[0]
  for(const k of ['crown','feet','left','right']){
   close(project(matrix,reference[k]),projectLayerPoint(reference[k],anchors))
   if(k==='crown'||k==='feet')close(project(matrix,reference[k]),anchors[k])
   else{
    // The UI template rounds shoulder height to 19.2 percent. The mesh uses
    // its actual cross section, 0.33 m below the top in the 1.72 m frame.
    const t=.33/1.72-.192
    close(project(matrix,reference[k]),anchors[k].map((v,i)=>v+t*(anchors.feet[i]-anchors.crown[i])))
   }
  }
 }
})
test('demo alignment preserves crown, floor and all twelve joint targets',()=>{
 for(const anchors of [example,adjustFit(example,{turn:13,size:.71,x:8,y:42})]){
  for(const k of limbs)for(let i=0;i<2;i++)close(projectLayerPoint(reference[k][i],anchors),anchors[k][i])
  for(const k of ['crown','feet'])close(projectLayerPoint(reference[k],anchors),anchors[k])
 }
})
test('inverse projection of each pose draw is bounded and source crops are small',()=>{
 const ctx=recorder()
 drawLayer(ctx,layer,example)
 assert.equal(ctx.draws.length,144)
 assert.equal(ctx.saved,0)
 let area=0
 for(const {matrix:m,args,clip} of ctx.draws){
  assert.ok(m.every(Number.isFinite))
  assert.ok(m[0]*m[3]-m[1]*m[2]>0)
  const [x,y,w,h]=args
  assert.ok(x>=0&&y>=0&&w>0&&h>0&&x+w<=layer.width&&y+h<=layer.height)
  assert.deepEqual(args.slice(4),args.slice(0,4))
  assert.equal(clip.length,3)
  area+=w*h
 }
 assert.ok(area<4*layer.width*layer.height)
})
function inside([x,y],clip){
 return clip.every(([x1,y1],i)=>{
  const [x2,y2]=clip[(i+1)%3]
  return (x2-x1)*(y-y1)-(y2-y1)*(x-x1)>-1e-5
 })
}
test('shared edges stay covered across low and high display scales',()=>{
 // At each projected landmark all four corners of its one pixel footprint
 // must fall in one clip, even on the meeting point of four mesh cells.
 for(const scale of [.24,1,2.5]){
  const ctx=recorder(scale)
  drawLayer(ctx,layer,example)
  for(const k of limbs)for(let i=0;i<2;i++){
   const [x,y]=example[k][i],r=.5/scale
   const footprint=[[x-r,y-r],[x-r,y+r],[x+r,y-r],[x+r,y+r]]
   assert.ok(ctx.draws.some(({clip})=>footprint.every(p=>inside(p,clip))),k+' '+i)
   assert.ok(ctx.draws.some(({matrix,clip})=>inside([x,y],clip)&&
    Math.hypot(...project(matrix,reference[k][i]).map((v,j)=>v-example[k][i][j]))<1e-7))
  }
 }
})
test('offscreen culling drops work without changing coordinates',()=>{
 const ctx=recorder()
 ctx.canvas={width:1024,height:280}
 drawLayer(ctx,layer,example)
 assert.ok(ctx.draws.length>0&&ctx.draws.length<60)
 const away=recorder()
 away.canvas=ctx.canvas
 drawLayer(away,layer,adjustFit(example,{x:3000,y:0}))
 assert.equal(away.draws.length,0)
})
test('partial or crossed poses use the safe affine fallback',()=>{
 const {crown,feet,left,right}=example
 for(const elbows of [[],[[10,20]],[[920,550],[472,539]],[[56,20],[917,66]],[[NaN,28],[1,1]]]){
  const ctx=recorder()
  drawLayer(ctx,layer,{crown,feet,left,right,elbows})
  assert.equal(ctx.draws.length,1)
 }
 for(const anchors of [{...example,crown:feet},{...example,left:right},null,{}]){
  const ctx=recorder()
  assert.equal(drawLayer(ctx,layer,anchors),false)
  assert.equal(ctx.draws.length,0)
 }
})
test('unusual joint configurations never create a folded triangle',()=>{
 let n=61
 const rand=()=>{n=(Math.imul(1664525,n)+1013904223)>>>0;return n/4294967296}
 for(let sample=0;sample<36;sample++){
  const a=structuredClone(example)
  for(const k of limbs)for(const p of a[k]){
   p[0]+=170*(rand()-.5)
   p[1]+=220*(rand()-.5)
  }
  const ctx=recorder()
  drawLayer(ctx,layer,a)
  for(const {matrix:m} of ctx.draws)assert.ok(m[0]*m[3]-m[1]*m[2]>.038)
 }
})
