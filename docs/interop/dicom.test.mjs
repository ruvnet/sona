// Compare the app to an independent ITK/GDCM RAS reference, never to itself.
import {readFile,readdir} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {join} from 'node:path'
import {windowModel,paintWindow} from '../../dist/mri/window.js'
import {readSeries} from '../../dist/mri/dicom.js'
import {locate,pixels,planes} from '../../dist/mri/volume.js'

const root=process.argv[2]||(process.env.SOMA_CT || '/tmp/soma-ct')
const json=JSON.parse(await readFile(join(root,'reference.json')))
const expected=await readFile(join(root,'reference.i16'))
const windowed=await readFile(join(root,'reference.u8'))
assert.equal(windowed.length,json.voxelCount)
const names=(await readdir(join(root,'valid'))).filter(f=>f.endsWith('.dcm')).sort()
assert.equal(names.length,json.slices)
assert.equal(expected.length,json.voxelCount*2)
const blob=async (...parts)=>new Blob([await readFile(join(root,...parts))],{type:'application/dicom'})
const series=await Promise.all(names.map(f=>blob('valid',f)))
const closeTo=(values,targets,what)=>{
  assert.equal(values.length,targets.length)
  targets.forEach((target,i)=>assert(Math.abs(values[i]-target)<1e-5,what+' mismatch at axis '+i))
}
const [nx,ny,nz]=json.shape
const HU=(x,y,z)=>expected.readInt16LE(2*(x+nx*(y+ny*z)))
function compare(vol){
  assert.equal(vol.format,'DICOM')
  assert.equal(vol.modality,'CT')
  assert.equal(vol.intensityUnit,'HU')
  assert.equal(vol.unit,'mm')
  assert.equal(vol.transform,'DICOM')
  closeTo(vol.dim,json.shape,'RAS dimensions')
  closeTo(vol.step,json.spacing,'voxel spacing')
  closeTo(vol.offset,json.offset,'offset')
  const [lo,hi]=json.values
  let min=Infinity,max=-Infinity
  for(let z=0;z<nz;z++) for(let y=0;y<ny;y++) for(let x=0;x<nx;x++){
    const n=locate(vol,x,y,z)
    const observed=vol.values[n]*vol.slope+vol.bias
    const target=HU(x,y,z)
    if(observed!==target)assert.fail('HU mismatch at '+[x,y,z]+': '+observed+' vs '+target)
    min=Math.min(min,observed);max=Math.max(max,observed)
  }
  assert.equal(min,lo)
  assert.equal(max,hi)
  assert.equal(locate(vol,-1,0,0),-1)
  assert.equal(locate(vol,nx,ny-1,nz-1),-1)
  console.log('Matched GDCM RAS volume including shape, spacing, origin, and '+json.voxelCount+' HU values')
}

const vol=await readSeries(series)
compare(vol)
compare(await readSeries([...series].reverse()))
const pos=[56,64,10]
const visual={...vol,low:-1024,high:2976}
const expectedPlanes=[
  [nx,ny,'LRAP',(x,y)=>HU(x,ny-1-y,pos[2])],
  [nx,nz,'LRSI',(x,y)=>HU(x,pos[1],nz-1-y)],
  [ny,nz,'PASI',(x,y)=>HU(pos[0],x,nz-1-y)]
]
for(const [k,[w,h,sides,reference]] of expectedPlanes.entries()){
  assert.equal(planes[k].sides,sides)
  const rgba=pixels(visual,k,pos,0,1,null,0)
  assert.equal(rgba.length,4*w*h)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=4*(x+y*w)
    const target=(reference(x,y)+1024)*255/4000
    if(!(Math.abs(rgba[i]-target)<=.501 && rgba[i]===rgba[i+1] && rgba[i]===rgba[i+2] && rgba[i+3]===255)) {
      assert.fail('Plane mismatch at '+[k,x,y])
    }
  }
  console.log(planes[k].name+' matched '+w*h+' rendered samples, sides '+sides)
}
const axial=pixels(visual,0,pos,0,1,null,0)
const at=(x,y)=>axial[4*(x+y*nx)]
assert.equal(at(31,52),255,'Bright sphere must appear on the left')
assert(at(80,52)<35,'Dark sphere must appear on the right')
assert(at(56,35)>at(56,87),'Bar must be above square')
const {state}=windowModel(vol)
assert.equal(state.preset,'file')
assert.equal(state.center,160)
assert.equal(state.width,1800)
let compared=0
for(let z=0;z<nz;z++){
  const rgba=paintWindow(vol,0,[0,0,z],null,0,null,state)
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const i=4*(x+y*nx)
    const target=windowed[x+nx*((ny-1-y)+ny*z)]
    if(rgba[i]!==target||rgba[i+1]!==target||rgba[i+2]!==target||rgba[i+3]!==255){
      assert.fail('File window mismatch at '+[x,y,z]+': '+rgba[i]+' vs '+target)
    }
    compared++
  }
}
assert.equal(compared,json.voxelCount)
console.log('Matched pydicom file window for '+compared+' display pixels')
for(const file of (await readdir(join(root,'invalid'))).filter(f=>f.endsWith('.dcm')).sort()){
  const altered=series.slice()
  altered[names.indexOf(json.substitute)]=await blob('invalid',file)
  await assert.rejects(readSeries(altered),err=>{
    assert(!(err instanceof TypeError || err instanceof RangeError || err instanceof ReferenceError))
    console.log('Rejected',file,err.message)
    return true
  },'Unexpectedly accepted '+file)
}
