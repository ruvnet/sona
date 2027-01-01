import {readFile} from 'node:fs/promises'
import {readBlob,pixels} from '../../dist/mri/volume.js'
import {windowModel,paintWindow} from '../../dist/mri/window.js'
const vol=await readBlob(new Blob([await readFile(new URL('../../dist/mri/t1.bin',import.meta.url))]))
const pos=[98,116,94]
const out=[0,1,2].map(k=>pixels(vol,k,pos,0,1,null,0))
const model=windowModel(vol)
const times={previous:[],window:[]}
for(let j=0;j<120;j++)for(const key of j%2?['window','previous']:['previous','window']){
  const t=performance.now()
  for(let k=0;k<3;k++){
    pos[k]=j+20
    if(key==='previous')pixels(vol,k,pos,0,1,null,0,out[k])
    else paintWindow(vol,k,pos,null,0,out[k],model.state)
  }
  if(j>=20)times[key].push(performance.now()-t)
}
for(const [key,arr] of Object.entries(times)){
  arr.sort((a,b)=>a-b)
  console.log(key,'three slices ms',JSON.stringify({median:(arr[49]+arr[50])/2,p95:arr[94]}))
}
