import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {checkRecord} from '../../dist/mirror/records.js'
import {atlasLandmarks as atlas,bindAtlas,fitPose,fitAtlas,fasciaInput} from '../../dist/mirror/fit.js'
const data=(input=atlas)=>({names:Object.keys(input),joints:Object.values(input)})
const close=(a,b)=>{assert.equal(a.length,b.length);for(let i=0;i<a.length;i++)assert.ok(Math.abs(a[i]-b[i])<2e-6,'Mismatch at '+i+': '+a[i]+' vs '+b[i])}
const poseKeys=['nose','left_eye','right_eye','left_ear','right_ear','left_shoulder','right_shoulder',
 'left_elbow','right_elbow','left_wrist','right_wrist','left_hip','right_hip','left_knee','right_knee','left_ankle','right_ankle']
const normalized=()=>poseKeys.map(k=>atlas[k]?[.5+atlas[k][0]*.75,.91-atlas[k][1]*.5,.9]:[0,0,0])

test('Neutral fit leaves the atlas unchanged, including both hands and feet',()=>{
 const f=fitAtlas(data())
 assert.deepEqual(f.fallbacks,[])
 const ref=new Float32Array(data().joints.flat())
 const copy=ref.slice(),buf=bindAtlas(ref),out=new Float32Array(ref.length)
 assert.equal(f.matrices.length,15*16)
 assert.equal(f.applyTo(buf,out),out)
 close(out,copy);assert.deepEqual(ref,copy)
 assert.throws(()=>f.applyTo(buf,ref),/separate/)
 for(let i=0;i<buf.weights.length;i+=2){
  assert.ok(buf.indices[i]<15&&buf.indices[i+1]<15)
  close([buf.weights[i]+buf.weights[i+1]],[1])
 }
})
test('All segments follow common rotation, translation and scale in 3D',()=>{
 const motion=([x,y,z])=>[z*1.2+.5,y*1.2-.3,-x*1.2+.8]
 const body=data();body.joints=body.joints.map(motion)
 const f=fitAtlas(body)
 for(const p of [...data().joints,[.041,1.22,.032],[.14,1.381,-.05],[-.01,1.502,.001]])close(f(...p),motion(p))
})
test('Joint flexion maps 3D endpoints and preserves agreement between point and batched paths',()=>{
 const joints={...atlas,left_wrist:[.21,1.12,.22],left_middle_tip:[.25,1.18,.36],right_knee:[-.192,.565,-.13]}
 const f=fitAtlas(data(joints)),batch=f.applyTo(bindAtlas(new Float32Array(data().joints.flat())))
 for(const [i,[name,p]] of Object.entries(atlas).entries()){
  close(f(...p),joints[name]);close(batch.slice(3*i,3*i+3),joints[name])
 }
})
test('COCO landmark projection matches original pixels including a lifted arm',()=>{
 const points=normalized();points[9]=[.78,.28,.99];points[7]=[.779,.42,.86]
 const f=fitPose(points,400,600)
 for(const [i,k] of poseKeys.entries())if(atlas[k]){
  const p=f(...atlas[k])
  close(p.slice(0,2),[points[i][0]*2/3,1-points[i][1]])
 }
 assert.deepEqual(f.fallbacks,[])
 points[9][2]=0
 assert.ok(fitPose(points,400,600).fallbacks.includes('left_wrist'))
 points[5][2]=0
 assert.throws(()=>fitPose(points,400,600),/shoulders/)
})
test('Degenerate or corrupt geometry fails cleanly',()=>{
 assert.throws(()=>bindAtlas([0,1]),/packed/)
 assert.throws(()=>bindAtlas([NaN,1,0]),/Invalid/)
 assert.throws(()=>fitAtlas(data({...atlas,left_shoulder:atlas.right_shoulder})),/Face/)
 assert.throws(()=>fitAtlas(data({...atlas,nose:[0,Infinity,1]})),/named/)
 assert.throws(()=>fitPose(normalized(),400,0),/normalized/)
})
test('Synthetic local OBJ round trip preserves native mesh units, topology and provenance only',()=>{
 const dir=mkdtempSync(join(tmpdir(),'soma-surfaces-'))
 const cli=fileURLToPath(new URL('../../scripts/fascia/export_surfaces.py',import.meta.url))
 const obj=join(dir,'private-identifier.obj'),out=join(dir,'model.json')
 const params=['--units','mm','--surface','Example='+obj,'--output',out,'--checkpoint-sha256','b'.repeat(64)]
 const run=()=>spawnSync('python3',[cli,...params],{encoding:'utf8'})
 const vertices='# private-identifier\nv 0 0 0\nv 500 0 0\nv 0 1000 0\n'
 try{
  writeFileSync(obj,vertices+'f 0 1 2');assert.equal(run().status,1)
  writeFileSync(obj,vertices+'f 1 1 2');assert.equal(run().status,1)
  writeFileSync(obj,vertices+'f -3 -2 -1');const ok=run();assert.equal(ok.status,0,ok.stderr)
  const output=readFileSync(out,'utf8')
  assert.ok(!output.includes('private-identifier'))
  const json=JSON.parse(output)
  assert.equal(json.schema,'soma.anatomy.v1')
  assert.equal(checkRecord(json).total,3)
  assert.equal(json.provenance.checkpointSha256,'b'.repeat(64))
  assert.match(json.provenance.assertion,/unverified/)
  assert.deepEqual(json.groups,[{name:'Example',vertices:[[0,0,0],[.5,0,0],[0,1,0]],faces:[[0,1,2]]}])
  assert.equal(run().status,1);assert.equal(readFileSync(out,'utf8'),output)
 }finally{rmSync(dir,{recursive:true,force:true})}
})

test('Bundled InstantHMR example maps all 17 fitted landmarks without defaulting a segment',()=>{
 const record=checkRecord(JSON.parse(readFileSync(new URL('../../dist/mirror/instant/example.json',import.meta.url))))
 assert.deepEqual(record.fit.fallbacks,[])
 for(const [key,p] of Object.entries(atlas)){
  const i=record.body.names.indexOf(key)
  assert.ok(i>=0)
  close(record.fit(...p),record.body.joints[i])
 }
})
test('Research handoff includes exactly 20 shape coefficients and 16 nonhand MHR scalings',()=>{
 const demo=JSON.parse(readFileSync(new URL('../../dist/mirror/instant/example.json',import.meta.url)))
 const input=fasciaInput(demo)
 assert.equal(input.z.length,36)
 assert.deepEqual(input.z,[...demo.shape.slice(0,20),...demo.mhr.slice(136,144),...demo.mhr.slice(146,154)])
 assert.equal(input.scaleNames[7],'scale_lowarms')
 assert.equal(input.scaleNames[8],'scale_hip_width')
 assert.ok(!input.vertices&&!input.groups&&!input.points&&!input.filename)
 assert.equal(fasciaInput({...demo,source:'SAM 3D Body'}).source,'SAM 3D Body')
 assert.throws(()=>fasciaInput({...demo,shape:[NaN,...demo.shape.slice(1)]}),/complete/)
 assert.throws(()=>fasciaInput({...demo,mhr:demo.mhr.slice(0,203)}),/complete/)
})
