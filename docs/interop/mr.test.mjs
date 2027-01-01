// Generate with generate_mr.py and run node docs/interop/mr.test.mjs /tmp/soma-mr
import {strict as assert} from 'node:assert'
import {readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'
import {readSeries} from '../../dist/mri/dicom.js'
import {locate} from '../../dist/mri/volume.js'
import {describe,review} from '../../dist/mri/review.js'
import {windowModel} from '../../dist/mri/window.js'

const root=process.argv[2]||(process.env.SOMA_MR || '/tmp/soma-mr')
const ref=JSON.parse(await readFile(join(root,'reference.json')))
const raw=await readFile(join(root,'reference.u16'))
const entries=(await readdir(join(root,'valid'))).filter(x=>x.endsWith('.dcm')).sort()
const series=await Promise.all(entries.map(async f=>new Blob([await readFile(join(root,'valid',f))])))
const vol=await readSeries(series)
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,'Expected '+b+' got '+a)
const intensity=i=>vol.values[i]*vol.slope+vol.bias
assert.equal(vol.modality,'MR')
assert.equal(vol.intensityUnit,'')
assert.equal(vol.unit,'mm')
assert.equal(vol.resampled,true)
assert.deepEqual(vol.native,ref.size)
ref.spacing.forEach((s,i)=>close(vol.nativeSpacing[i],s))
close(vol.voxelVolume,ref.spacing.reduce((a,b)=>a*b))
const labels=Object.fromEntries(describe(vol))
assert.match(labels.Sampling,/Resampled.*Nearest voxel/i)
assert.equal(labels.Intensity,'Image values')
const win=windowModel(vol)
assert.equal(win.unit,'a.u.')
assert(!win.options.brain)
const center=vol.dim.map(n=>Math.floor(n/2))
const doc=review(vol,'dicom',center,[],win.state,null,null)
assert.equal(doc.grid.resampled,true)
assert.equal(doc.grid.intensityUnit,'image value')
assert.equal(doc.grid.sampling,'nearest voxel')
assert.equal(doc.modality,'MR')
assert.equal(vol.values.length*2,raw.length)
for(let n=0;n<vol.values.length;n++)assert.equal(intensity(n),raw.readUInt16LE(2*n))
const [nx,ny,nz]=vol.native
for(const [ijk,ras,value] of ref.points){
  const grid=ras.map((v,k)=>(v-vol.offset[k])/vol.step[k])
  for(let k=0;k<3;k++){
    const dot=(row,vec)=>row.slice(0,3).reduce((s,a,j)=>s+a*vec[j],0)
    close(vol.origin[k]+dot(vol.matrix[k],ijk),ras[k])
    close(dot(vol.coord[k],grid)+vol.coord[k][3],ijk[k])
  }
  assert.equal(intensity(locate(vol,...grid)),value)
}
// The orthonormal ITK direction columns map LPS displacements to native axes.
// Check nearest voxel sampling at independently chosen display locations.
let inside=0,outside=0
for(let z=0;z<vol.dim[2];z+=3)for(let y=0;y<vol.dim[1];y+=4)for(let x=0;x<vol.dim[0];x+=5){
  const delta=[x,y,z].map((n,k)=>(vol.offset[k]+n*vol.step[k])*(k===2?1:-1)-ref.origin[k])
  const idx=ref.spacing.map((s,j)=>delta.reduce((sum,v,i)=>sum+v*ref.direction[3*i+j],0)/s)
  if(idx.some(v=>Math.abs(v-Math.floor(v)-.5)<1e-7))continue
  const [i,j,k]=idx.map(Math.round)
  const expected=i<0||j<0||k<0||i>=nx||j>=ny||k>=nz?-1:i+nx*(j+ny*k)
  assert.equal(locate(vol,x,y,z),expected)
  expected<0?outside++:inside++
}
assert(inside>100 && outside>100)
console.log({native:vol.native,spacing:vol.nativeSpacing,view:vol.dim,values:vol.values.length,landmarks:ref.points.length,inside,outside,sampling:labels.Sampling,units:win.unit})
