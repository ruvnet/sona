// The Python process reads the independent ITK image. Only SOMA reads the DICOM here.
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {readFile, readdir} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {readSeries} from '../../dist/mri/dicom.js'
import {project, targetAt} from '../../dist/mri/projection.js'

const root=process.argv[2] || (process.env.SOMA_CT || '/tmp/soma-ct')
const path=join(root,'valid')
const files=(await readdir(path)).filter(name=>name.endsWith('.dcm')).sort()
const input=await readSeries(await Promise.all(files.map(async file=>new Blob([await readFile(join(path,file))]))))
const ct=input.modality==='CT'
assert.deepEqual(input.dim,ct?[112,128,21]:[65,59,28])
if(ct){
  assert.equal(input.slope,2)
  assert.equal(input.bias,-24)
}else{
  assert.equal(input.modality,'MR')
  assert.equal(input.resampled,true)
}
const sources={
  whole:input, partial:input, one:input,
  padding:{...input,padding:-500},
  invalid:{...input,values:Float64Array.from(input.values,v=>v===-500?NaN:v===490?Infinity:v)},
  negative:{...input,slope:-2,bias:24}
}
const ref=execFileSync(process.env.PYTHON || 'python3',[
  fileURLToPath(new URL('./reference.py',import.meta.url)),root
],{maxBuffer:8*1024*1024})
let offset=0, count=0, empty=0, maxMeanError=0, targets=0
const cases=new Set()
while(offset<ref.length){
  const eol=ref.indexOf(10,offset)
  assert(eol>offset)
  const [fixture,plane,first,last,mode,width,height]=JSON.parse(ref.toString('ascii',offset,eol))
  const key=[fixture,plane,mode].join('/')
  assert(!cases.has(key))
  cases.add(key)
  offset=eol+1
  const frame=project(sources[fixture],plane,first,last,mode)
  const n=width*height
  assert.deepEqual([frame.width,frame.height,frame.values.length,frame.depth.length],[width,height,n,n],key)
  for(let j=0;j<n;j++){
    const value=ref.readDoubleLE(offset+8*j)
    const depth=ref.readInt16LE(offset+8*n+2*j)
    const observed=frame.values[j]
    const delta=Math.abs(observed-value)
    const match=Number.isNaN(value)?Number.isNaN(observed):mode==='mean'?delta<=1e-10:observed===value
    if(!match || frame.depth[j]!==depth){
      assert.fail(key+' at '+[j%width,Math.floor(j/width)]+': expected '+[value,depth]+' got '+[observed,frame.depth[j]])
    }
    const x=j%width, row=Math.floor(j/width), y=height-1-row
    const actual=targetAt(frame,plane,x,row)
    if(depth===-1)assert.equal(actual,null,key)
    else{
      const xyz=plane===0?[x,y,depth]:plane===1?[x,depth,y]:[depth,x,y]
      assert.deepEqual(actual,xyz,key)
      targets++
    }
    if(Number.isNaN(value))empty++
    else if(mode==='mean')maxMeanError=Math.max(maxMeanError,delta)
  }
  count+=n
  offset+=10*n
}
assert.equal(cases.size,ct?54:27)
assert.equal(count,ct?348768:9*(65*59+65*28+59*28))
assert(empty>0)
assert.equal(offset,ref.length)
console.log({modality:input.modality,frames:cases.size,rayComparisons:count,targets,empty,maxMeanError})
