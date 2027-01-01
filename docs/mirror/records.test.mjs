import {readPair} from '../../dist/mri/segments.js'
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {checkRecord,loadRecord} from '../../dist/mirror/records.js'
import {previewCloud} from '../../dist/mri/point-cloud.js'
import {decode} from '../../dist/mri/decode.js'
const read=name=>readFileSync(new URL('../../dist/'+name,import.meta.url))
const example=JSON.parse(read('mirror/instant/example.json'))
const pair=await decode('pair',['segment-study','segment-model'].map(n=>new Blob([read('mri/'+n+'.bin')])))
test('Model, point and grouped mesh imports keep evidence types separate',async()=>{
 const r=checkRecord(example)
 assert.equal(r.total,18439)
 assert.equal(r.fit.fallbacks.length,0)
 const data=await loadRecord(new File([read('mirror/depth/example.json')],'demo.json'))
 assert.equal(data.total,57344);assert.equal(data.body.groups.length,21)
 assert.ok(!data.fit&&data.cloud)
 const m=checkRecord({schema:'soma.anatomy.v1',source:'FASCIA',groups:[{name:'Test surface',vertices:[[0,0,0],[0,0,1],[0,1,0]],faces:[[0,1,2]]}]})
 assert.ok(!m.fit&&!m.cloud)
})
test('Viewer rejects malformed geometry, unexpected model type and unusable scale',async()=>{
 for(const bad of [{source:'other'},{names:['X']},{faces:[[1,2,18439]]},{faces:[[0,.1,41]]},{joints:[]},{vertices:Array(4).fill([0,0,0]),faces:[]},{vertices:[[NaN,0,0],[0,1,0],[1,0,0]],faces:[]}]){
  assert.throws(()=>checkRecord({...example,...bad}))
 }
 await assert.rejects(()=>loadRecord(new File(['{}'],'tiny.json')))
 await assert.rejects(()=>loadRecord({size:49*1024*1024}))
})
test('Local XYZ in mm and JSON in metres produce identical extents',async()=>{
 const a=await loadRecord(new File(['0 0 0\n0 0 1000\n0 500 0\n'],'shape.xyz'),'mm')
 const b=await loadRecord(new File([JSON.stringify(a.body)],'shape.json'))
 assert.deepEqual(a.extent,[0,.5,1]);assert.deepEqual(a.extent,b.extent)
})
test('Actual synthetic CT output previews all groups and exports no intensity or filename',()=>{
 const r=checkRecord(previewCloud(pair))
 assert.equal(r.total,70477);assert.equal(r.body.groups.length,43)
 assert.equal(r.body.source,'Scan labels')
 assert.ok(!('values' in r.body))
 const tiny=previewCloud(pair,0,6000)
 assert.ok(checkRecord(tiny).total<=6000)
 assert.deepEqual(tiny,previewCloud(pair,0,6000))
})
test('World coordinates are transformed from scan RAS to viewer left superior anterior in metres',()=>{
 const a={native:[3,3,3],segments:{rows:[{id:1,name:'A',count:27}],values:new Uint8Array(27).fill(1)},origin:[-1,8,3],matrix:[[2,0,0],[0,3,0],[0,0,5]]}
 const c=previewCloud(a)
 assert.equal(c.groups[0].points.length,26)
 assert.deepEqual(c.groups[0].points[0],[.001,.003,.008])
 assert.deepEqual(c.groups[0].points.at(-1).map(n=>+n.toFixed(6)),[-.003,.013,.014])
 assert.throws(()=>previewCloud(a,2))
})
test('The paired MNI example preserves a single bounded brain surface',async()=>{
 const vol=await readPair(['t1','segment-mr'].map(n=>new Blob([read('mri/'+n+'.bin')])),true)
 const r=checkRecord(previewCloud(vol))
 assert.equal(r.body.groups[0].name,'brain')
 assert.ok(r.total>20000&&r.total<=96000)
})
