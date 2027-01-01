import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decode} from '../../dist/mri/decode.js'
import {readBlob,locate,planes} from '../../dist/mri/volume.js'
import {taskFromHeader,blendSegments,checkPair,labelStats,readPair,overlap} from '../../dist/mri/segments.js'
import {classes} from '../../dist/mri/classes.js'

const load=name=>readFileSync(new URL('../../dist/mri/'+name+'.bin',import.meta.url))
const file=name=>new Blob([load(name)])
const scan=file('segment-study'),model=file('segment-model')
const ref=await readPair([scan,file('segment-labels')])
const pred=await decode('pair',[scan,model])
const expected=await readBlob(file('segment-labels'))

test('TotalSegmentator CPU output matches original synthetic input grid and pinned class map',()=>{
 assert.equal(classes.total.length,118)
 assert.equal(classes.total_mr.length,51)
 assert.equal(pred.segments.task,'total')
 assert.equal(pred.segments.rows.length,43)
 assert.equal(ref.segments.rows.length,30)
 assert.equal(ref.segments.rows.find(r=>r.id===51).ml,254.44)
 assert.equal(pred.segments.rows.find(r=>r.id===51).count,28308)
 assert.equal(pred.segments.rows.find(r=>r.id===5).edge,true)
 for(const item of pred.segments.rows)assert.equal(pred.segments.values[locate(pred,...item.target)],item.id)
})

test('Only bundled MNI reference supplies missing mm units, MR class verified against official CPU output',async()=>{
 const files=[file('t1'),file('segment-mr')]
 await assert.rejects(readPair(files),/millimetres/)
 const vol=await readPair(files,true)
 assert.equal(vol.segments.task,'total_mr')
 assert.equal(vol.segments.rows.length,1)
 assert.equal(vol.segments.rows[0].name,'brain')
 assert.equal(vol.segments.rows[0].count,1439513)
})
test('NIfTI affine rejects flipped, scaled, translated, missing or incompatible geometry',()=>{
 for(const change of [
  {origin:[0,0,0]}, {unit:'m'}, {native:[160,120,173]}, {spaceCode:4},
  {transform:'storage'}, {matrix:[[-2,0,0],[0,2,0],[0,0,2]]},
  {matrix:[[2,0,.0001],[0,2,0],[0,0,2]]}
 ])assert.throws(()=>checkPair(ref,{...expected,...change}))
})
test('Summaries reject scaled masks, invalid labels and background only maps',()=>{
 for(const change of [{slope:2},{bias:3},{values:new Float32Array(10)}])assert.throws(()=>checkPair(ref,{...expected,...change}))
 const values=new Uint8Array(expected.values.length)
 assert.throws(()=>labelStats(ref,{...expected,values},'total'),/foreground/)
 values[10]=118
 assert.throws(()=>labelStats(ref,{...expected,values},'total'),/outside/)
})
test('Raw and gzip multilabel files agree, absent and altered label dictionaries rejected',async()=>{
 const file=gunzipSync(load('segment-model'))
 const original=await readPair([scan,new Blob([file])])
 assert.deepEqual(original.segments.rows,pred.segments.rows)
 const offset=file.indexOf('kidney_left')
 assert.ok(offset>352);file[offset]=65
 await assert.rejects(readPair([scan,new Blob([file])]),/table/)
 await assert.rejects(readPair([scan,scan]),/table/)
 assert.throws(()=>taskFromHeader(new Uint8Array(352),true),/table/)
 await assert.rejects(readPair([scan]),/original/)
})
test('Synthetic comparison records matches and unmatched labels in both directions',()=>{
 const {onlyModel,missed}=overlap(pred,ref.segments)
 assert.equal(onlyModel-missed,13)
 assert.ok(onlyModel>=13)
 for(const r of pred.segments.rows)assert.ok(r.dice>=0&&r.dice<=1)
 const heart=pred.segments.rows.find(r=>r.id===51)
 assert.ok(heart.dice>0&&heart.dice<1)
 assert.equal(heart.dice,ref.segments.rows.find(r=>r.id===51).dice)
})
test('Blend maps the same selected label onto all three panes and preserves source intensities',()=>{
 const colors=Object.fromEntries(pred.segments.rows.map(row=>[row.id,row]))
 const pos=colors[51].target
 const backup=pred.values.slice()
 for(const [i,{axes:[x,y]}] of planes.entries()){
  const w=pred.dim[x],h=pred.dim[y],out=new Uint8ClampedArray(w*h*4)
  blendSegments(pred,i,pos,out,51,0,colors)
  assert.equal(out.some(Boolean),false)
  blendSegments(pred,i,pos,out,51,1,colors)
  const p=4*(pos[x]+(h-1-pos[y])*w)
  assert.deepEqual([...out.subarray(p,p+3)],colors[51].rgb)
  const second=new Uint8ClampedArray(out.length)
  blendSegments({...pred,strides:null,resampled:true},i,pos,second,51,1,colors)
  assert.deepEqual(second,out)
 }
 assert.deepEqual(pred.values,backup)
})
test('Bundled CT and MR studies follow the same worker decoder and transfer labels',async t=>{
 t.mock.method(globalThis,'fetch',async url=>new Response(readFileSync(url)))
 const vol=await decode('segments',[])
 assert.equal(vol.demo,true)
 assert.equal(vol.alternate.rows.length,30)
 assert.equal(vol.segments.rows.length,43)
 assert.ok(vol.comparison.onlyModel>=13)
 const brain=await decode('segmentMR',[])
 assert.equal(brain.brain,true)
 assert.equal(brain.segments.rows[0].id,50)
})
