import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {decodeSurface,readSurface} from '../../dist/mirror/depth/index.js'
const bytes=s=>new TextEncoder().encode(s)
const pt=[[0,0,0],[1,0,0],[0,1,0]]
const header=format=>['ply','format '+format+' 1.0','comment do not retain','element vertex 3',
 'property uchar blue','property double y','property float x','property short z',
 'element face 1','property list uchar uint vertex_indices','end_header',''].join('\r\n')
test('ASCII XYZ preserves metre axes, supports explicit mm and excludes metadata',async()=>{
 const file=new File(['# device comment\n0 0 0\n1e3 0 0\n0 +1000.0 0\n'],'do not retain.xyz')
 const surface=await readSurface(file,'mm')
 assert.deepEqual(surface,{schema:'soma.cloud.v1',source:'Surface',groups:[{name:'Surface',points:pt}]})
 await assert.rejects(readSurface(file),/metres/)
 await assert.rejects(readSurface({size:12582913,arrayBuffer:()=>assert.fail()}),/12 MB/)
})
test('ASCII PLY property order and ignored face list',()=>{
 const data=bytes(header('ascii')+'2 0 0 0\n4 0 1 0\n4 1 0 0\n3 0 1 2\n')
 assert.deepEqual(decodeSurface(data).groups[0].points,pt)
})
for(const little of [true,false])test('Binary PLY reads scalar fields with '+(little?'little':'big')+' endian order',()=>{
 const text=bytes(header(little?'binary_little_endian':'binary_big_endian'))
 const start=text.length
 const data=new Uint8Array(100+start).subarray(3,3+start+45)
 data.set(text)
 const view=new DataView(data.buffer,data.byteOffset)
 view.setFloat32(start+15+9,1,little)
 view.setFloat64(start+30+1,1,little)
 assert.deepEqual(decodeSurface(data).groups[0].points,pt)
 assert.throws(()=>decodeSurface(data.subarray(0,data.length-1)),/Incomplete/)
 view.setFloat32(start+15+9,NaN,little)
 assert.throws(()=>decodeSurface(data),/metres/)
})
test('Surface fails closed for invalid dimensions, malformed headers or excessive counts',()=>{
 for(const s of ['','0 1 0\n1 0 0','0 0 0\n1 0 0\n1 0 0','0 0 0\n1 inf 0\n0 1 0',
  header('ascii').replace('vertex 3','vertex 120001'),header('ascii').replace('float x','float y'),
  header('ascii').replace('double y','list uchar uint y'),header('ascii')+'2 0 0 0\n',
  header('ascii').replace('double y','constructor y')])assert.throws(()=>decodeSurface(bytes(s)))
})
test('Reference example is a traceable front surface with 16,384 distinct samples and 20 reference structures',async()=>{
 const obj=JSON.parse(await readFile(new URL('../../dist/mirror/depth/example.json',import.meta.url)))
 assert.equal(obj.source,'BodyParts3D')
 assert.equal(obj.schema,'soma.cloud.v1')
 assert.equal(obj.groups.length,21)
 assert.match(obj.note,/BodyParts3D/)
 assert.ok(obj.groups.slice(1).every(g=>g.points.length===2048&&g.points.every(p=>p.every(Number.isFinite))))
 assert.equal(new Set(obj.groups.map(g=>g.name)).size,21)
 const p=obj.groups[0].points
 assert.equal(p.length,16384)
 assert.equal(new Set(p.map(v=>v.slice(0,2).join())).size,p.length)
 assert.ok(p.every(([x,y,z])=>Math.abs(x)<.34&&y>=0&&y<1.72&&Math.abs(z)<.15))
})
