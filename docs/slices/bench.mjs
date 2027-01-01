import {v3} from './v3.mjs'
import * as current from '../../dist/mri/window.js'
import {readBlob,geometry,planes} from '../../dist/mri/volume.js'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const bundled=async key=>readBlob(new Blob([await readFile(new URL('../../dist/mri/'+key+'.bin',import.meta.url))]))
const atlas=await bundled('t1'),tissue={key:'gm',values:(await bundled('gm')).values}
function synthetic(native,matrix,T,mask,shift,slope,bias){
  const values=new T(native.reduce((a,b)=>a*b))
  for(let i=0;i<values.length;i++) values[i]=((i*83+(i>>>7)*619)&mask)-shift
  return {native,values,slope,bias,low:0,high:mask,...geometry(native,matrix,[11,-24,87])}
}
const ct=synthetic([512,512,96],[[-.75,0,0],[0,-.75,0],[0,0,2.5]],Int16Array,4095,2048,1,-20)
const mr=synthetic([256,256,160],[[0,.875,0],[-.875,0,0],[0,0,1.25]],Uint16Array,65535,0,1,0)
const tilt=synthetic([192,192,96],[[-.6,.66,-.94],[-.45,-.88,1.26],[0,.825,2.1]],Uint16Array,65535,0,1,0)
const times=(samples)=>{
 const a=samples.slice().sort((a,b)=>a-b)
 return {ms:(a[a.length/2-1]+a[a.length/2])/2,p95:a[Math.ceil(a.length*.95)-1]}
}
function profile(name,draw,n=60){
 const results=[[],[]],entries=[v3,current]
 for(let i=-15;i<n;i++)for(const id of (i%2?[1,0]:[0,1])){
   const t=performance.now()
   draw(entries[id],i+15,id)
   if(i>=0)results[id].push(performance.now()-t)
 }
 const [a,b]=results.map(times)
 console.log(name,...[a.ms,b.ms,a.p95,b.p95,a.ms/b.ms].map(n=>n.toFixed(3)))
}
function raster(name,vol,settings,map=null,drag=false){
 const buffers=[0,1].map(()=>planes.map(({axes:[u,v]})=>new Uint8ClampedArray(vol.dim[u]*vol.dim[v]*4)))
 const pos=[0,0,0]
 profile(name,(m,i,id)=>{
   for(let k=0;k<3;k++)pos[k]=Math.floor((.1+.8*((i*17)%101)/101)*vol.dim[k])
   const s=drag?{...settings,center:settings.center+i-45}:settings
   for(let k=0;k<3;k++)m.paintWindow(vol,k,pos,map,.65,buffers[id][k],s)
 })
 for(let k=0;k<3;k++)assert.deepEqual(buffers[0][k],buffers[1][k])
}
console.log(process.version,'three planes, ms. v3 median, new median, v3 p95, new p95, speedup')
const ctWindow={center:40,width:400,invert:false}
const mrWindow={center:26000,width:39525,invert:true}
const atlasWindow=current.windowModel(atlas).state
raster('CT',ct,ctWindow)
raster('CTDrag',ct,ctWindow,null,true)
raster('MR',mr,mrWindow)
raster('MNI',atlas,atlasWindow)
raster('MNIMap',atlas,atlasWindow,tissue)
raster('ObliqueMR',tilt,mrWindow)
profile('CTWindowModel',m=>m.windowModel(ct),30)
