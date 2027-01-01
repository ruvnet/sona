// A bounded display sample of voxel centres adjacent to other labels.
// Preserve the affine. Viewer right = Left, up = Superior, depth = Anterior.
export function previewCloud(vol,active=0,budget=96000){
 const {native:[w,h,d],segments:{rows,values},matrix:m,origin:o}=vol
 const slice=w*h,selected=rows.filter(r=>!active||r.id===active)
 if(!selected.length)throw Error('Select a nonempty segmentation.')
 const total=selected.reduce((n,r)=>n+Math.sqrt(r.count),0)
 const sets=[]
 for(const r of selected){
  const n=Math.floor(budget*(.08/selected.length+.92*Math.sqrt(r.count)/total))
  sets[r.id]={n:0,items:new Uint32Array(Math.min(r.count,n))}
 }
 let seed=47
 for(let k=0;k<values.length;k++){
  const label=values[k],slot=sets[label]
  if(!slot)continue
  const x=k%w,y=Math.floor(k/w)%h
  if(x&&x!==w-1&&y&&y!==h-1&&k>=slice&&k<values.length-slice&&
   values[k-1]===label&&values[k+1]===label&&values[k-w]===label&&values[k+w]===label&&values[k-slice]===label&&values[k+slice]===label)continue
  let j=slot.n++
  if(j>=slot.items.length){
   // Deterministic reservoir sample, independent of image intensity.
   seed=(Math.imul(1664525,seed)+1013904223)>>>0
   j=Math.floor(seed/4294967296*slot.n)
  }
  if(j<slot.items.length)slot.items[j]=k
 }
 const groups=selected.map(r=>{
  const {items,n}=sets[r.id]
  const points=Array.from(items.subarray(0,n),k=>{
   const x=k%w,y=Math.floor(k/w)%h,z=Math.floor(k/slice)
   const v=i=>(o[i]+m[i][0]*x+m[i][1]*y+m[i][2]*z)*.001
   return [-v(0),v(2),v(1)]
  })
  return {name:r.name,points}
 })
 return {schema:'soma.cloud.v1',source:'Scan labels',groups,
   description:vol.brain?'MNI average · Model':vol.demo?(vol.predicted?'Synthetic CT · Model':'Synthetic CT · Shapes'):'Local labels'}
}
