// Only accept the label dictionary actually embedded by TotalSegmentator v2.
// Never insert file supplied text in the DOM, downloads or logs.
import {classes} from './classes.js'
import {locate,planes,rasterLayout,readBlob} from './volume.js'

const invalid='Expected one complete TotalSegmentator 2.18.0 label table. Use --ml with total or total_mr.'
export function taskFromHeader(bytes,le){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 if(bytes[348]!==1) throw Error(invalid)
 let task
 for(let p=352;p<bytes.length;){
  if(p+8>bytes.length)throw Error(invalid)
  const size=view.getInt32(p,le),code=view.getInt32(p+4,le)
  if(size<16||size%16||p+size>bytes.length)throw Error(invalid)
  if(code===0){
   const xml=new TextDecoder().decode(bytes.subarray(p+8,p+size))
   if(xml.includes('<LabelTable>')){
    if(task)throw Error(invalid)
    const labels=Array.from(xml.matchAll(/<Label Key="([0-9]{1,3})" [^>]{1,256}><!\[CDATA\[([A-Za-z0-9_]{1,120})\]\]><\/Label>/g))
    if(labels.length!==(xml.match(/<Label\s/g)||[]).length)throw Error(invalid)
    task=Object.keys(classes).find(name=>labels.length===classes[name].length-1&&
     labels.every(([,id,key],i)=>+id===i+1&&classes[name][+id]===key))
    if(!task)throw Error(invalid)
   }
  }
  p+=size
 }
 if(!task)throw Error(invalid)
 return task
}

export function checkPair(scan,mask){
 if([scan,mask].some(d=>d.transform==='storage'||d.unit!=='mm'||!(d.spaceCode>=1&&d.spaceCode<=5)))throw Error('Both volumes need a named spatial transform in millimetres.')
 if(scan.spaceCode!==mask.spaceCode||scan.native.some((v,k)=>v!==mask.native[k]))throw Error('The label grid and the scan grid differ. Choose the original pair.')
 // Bound discrepancy throughout the volume, even on large oblique grids.
 for(let j=0;j<3;j++){
  const diff=scan.matrix[j].reduce((s,v,k)=>s+Math.abs(v-mask.matrix[j][k])*(scan.native[k]-1),Math.abs(scan.origin[j]-mask.origin[j]))
  if(!(diff<Math.min(.01,Math.min(...scan.nativeSpacing)*.01)))throw Error('Scan and label transforms disagree. No overlay applied.')
 }
 if(mask.slope!==1||mask.bias!==0||!(mask.values instanceof Uint8Array)||mask.values.length!==scan.values.length)
  throw Error('Use the original unsigned byte label map with unscaled integer IDs.')
}

const palette=['#7ce3c4','#ffa280','#80c6fa','#ef98c0','#ffd374','#b59af6','#83d7ef','#ec8b81','#9fe696','#caabff','#ffc1cc','#49dac3']
export function labelStats(vol,mask,task){
 checkPair(vol,mask)
 if(!Object.hasOwn(classes,task))throw Error(invalid)
 const lut=classes[task],values=mask.values,[w,h,d]=vol.native
 const counts=new Uint32Array(lut.length),edge=new Uint8Array(lut.length)
 let n=0
 for(let z=0;z<d;z++)for(let y=0;y<h;y++){
  const boundary=!z||!y||z===d-1||y===h-1
  for(let x=0;x<w;x++,n++){
   const id=values[n]
   if(!id)continue
   if(id>=counts.length)throw Error('Label ID is outside the embedded table.')
   counts[id]++
   if(boundary||!x||x===w-1)edge[id]=1
  }
 }
 const order=lut.map((_,i)=>i).filter(i=>counts[i]).sort((a,b)=>counts[b]-counts[a])
 if(!order.length)throw Error('No foreground labels found.')
 // Pick a real voxel at the median occupied storage index for each label.
 const remaining=Uint32Array.from(counts,n=>(n>>1)+1),indices=new Uint32Array(counts.length)
 for(let j=0;j<values.length;j++){
  const id=values[j]
  if(id&&remaining[id]&&!--remaining[id])indices[id]=j
 }
 const rows=order.map((id,i)=>{
  const n=indices[id],q=[n%w,Math.floor(n/w)%h,Math.floor(n/(w*h))]
  const target=vol.matrix.map((row,j)=>Math.round((row.reduce((s,v,k)=>s+v*q[k],vol.origin[j])-vol.offset[j])/vol.step[j]))
  const color=palette[(id*7+Math.floor(id/12))%palette.length],rgb=color.slice(1).match(/../g).map(t=>parseInt(t,16))
  return {id,name:lut[id].replaceAll('_',' '),count:counts[id],ml:counts[id]*vol.voxelVolume/1000,edge:!!edge[id],target,color,rgb}
 })
 return {task,rows,values}
}
export async function readPair(files,atlas=false){
 if(files.length!==2)throw Error('Select the original scan and the label map.')
 const scan=await readBlob(files[0])
 if(atlas)scan.unit="mm" // Known unit only for the bundled MNI asset.
 let task
 const mask=await readBlob(files[1],(bytes,le)=>{task=taskFromHeader(bytes,le)})
 scan.segments=labelStats(scan,mask,task)
 return scan
}
export function blendSegments(vol,plane,pos,out,active,alpha,colors){
 if(alpha<=0)return
 const [u,v,w]=planes[plane].axes,[width,height]=[vol.dim[u],vol.dim[v]]
 const stride=rasterLayout(vol),start=stride?(stride[3]??0)+pos[w]*stride[w]:0
 const at=[...pos],values=vol.segments.values
 let offset=0
 for(let y=height-1;y>=0;y--){
  at[v]=y
  let index=stride?start+y*stride[v]:0
  for(let x=0;x<width;x++,offset+=4){
   at[u]=x
   const id=values[stride?index:locate(vol,at[0],at[1],at[2])]
   if(stride)index+=stride[u]
   if(!id||active&&active!==id)continue
   const color=colors[id].rgb
   for(let k=0;k<3;k++)out[offset+k]+=(color[k]-out[offset+k])*alpha
  }
 }
}

// This comparison only characterizes the artificial shapes in the test fixture.
export function overlap(vol,alternate){
 const counts=new Uint32Array(118),a=vol.segments.values,b=alternate.values
 for(let i=0;i<a.length;i++)if(a[i]===b[i]) counts[a[i]]++
 const output=Object.fromEntries(vol.segments.rows.map(x=>[x.id,x]))
 const target=Object.fromEntries(alternate.rows.map(x=>[x.id,x]))
 const both=[...new Set([...vol.segments.rows,...alternate.rows].map(x=>x.id))]
 for(const id of both){
  const o=output[id],t=target[id]
  const dice=2*counts[id]/((o?.count||0)+(t?.count||0))
  if(o)o.dice=dice
  if(t)t.dice=dice
 }
 return {onlyModel:both.filter(id=>!target[id]).length,missed:both.filter(id=>!output[id]).length}
}
