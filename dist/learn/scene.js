// Extract from the meshes already in the atlas, in their original metre space.
// No new asset fetches and no changes to the atlas geometry or material state.
import {Mesh,BufferGeometry,BufferAttribute} from 'three/webgpu'
import {material} from '../engine.js'

function extract(source,ranges,selected){
 const g=new BufferGeometry()
 const contiguous=ranges.every((r,i)=>!i||r.first===ranges[i-1].first+ranges[i-1].count)
 const vertices=ranges.reduce((n,r)=>n+r.count,0)
 const elements=ranges.reduce((n,r)=>n+r.end-r.start,0)
 const index=new (vertices>65535?Uint32Array:Uint16Array)(elements)
 for(const attr of ['position','normal','cavity']){
  const {array,itemSize}=source.attributes[attr]
  let out
  if(!selected&&contiguous){
   // Use a new GPU attribute with a read-only window into the source array.
   // Disposing it cannot invalidate the atlas renderer’s attribute cache.
   const start=ranges[0].first*itemSize
   out=array.subarray(start,start+vertices*itemSize)
  }else{
   out=new Float32Array(vertices*itemSize)
   let offset=0
   for(const r of ranges){
    out.set(array.subarray(itemSize*r.first,itemSize*(r.first+r.count)),offset)
    offset+=itemSize*r.count
   }
  }
  g.setAttribute(attr,new BufferAttribute(out,itemSize))
 }
 const spans=[]
 if(!selected)g.userData.ranges=spans
 let j=0,v=0
 for(const {first,count,start,end,id} of ranges){
  const begin=j
  for(let k=start;k<end;k++)index[j++]=source.index.array[k]-first+v
  spans.push({start:begin,end:j,first:v,count,id})
  v+=count
 }
 g.setIndex(new BufferAttribute(index,1))
 g.computeBoundingSphere()
 return g
}

function batches(engine,entries){
 const groups=new Map()
 const sources=new Map()
 for(const {part,color='#78d9e7',rim='#cff4ff',opacity=1,order=1,selected=false} of entries){
  if(!(opacity>0))continue
  const src=engine.parts[part.layer]?.geometry
  if(!src)continue
  if(!sources.has(src))sources.set(src,new Map(src.userData.ranges.map(r=>[r.id,r])))
  const lookup=sources.get(src)
  const paint=JSON.stringify([color,rim,opacity,!!selected])
  // The active mesh is always separate so that normal/vertex animation
  // never leaks into neighbouring structures with the same colour.
  const key=JSON.stringify([src.uuid,order,paint,selected?part.id:null])
  if(!groups.has(key))groups.set(key,{key,src,order,paint,selected,color,rim,opacity,layer:part.layer,ranges:[]})
  const group=groups.get(key)
  for(const id of part.ids||[part.id]){
   const r=lookup.get(id)
   if(r)group.ranges.push({...r,id:part.id})
  }
 }
 return groups
}

export function learningScene(engine){
 let active=null,live=new Map(),materials=new Map()
 const previous=new Map()
 function hide(){
  for(const m of [...Object.values(engine.parts),engine.highlight]){
   if(!m)continue
   if(!previous.has(m))previous.set(m,m.visible)
   m.visible=false
  }
 }
 function remove(m){
  engine.scene.remove(m)
  m.geometry.dispose()
 }
 function show(entries){
  const groups=batches(engine,entries),next=new Map(),used=new Map()
  active=null
  hide()
  for(const group of groups.values()){
   const {src,ranges,key,paint,selected,color,rim,opacity,layer,order}=group
   if(!ranges.length)continue
   const token=key+JSON.stringify(ranges.map(r=>[r.id,r.start]))
   let mat=used.get(paint)||materials.get(paint)
   if(!mat){
    mat=material('other',engine.materials.other.userData)
    const d=mat.userData
    d.body.value.set(color)
    d.aura.value.set(rim)
    d.paint.base=color
    d.paint.rim=rim
   }
   mat.userData.a.value=mat.userData.paint.alpha=mat.userData.rawAlpha=Math.min(1,opacity)
   used.set(paint,mat)
   let mesh=selected?null:live.get(token)
   if(!mesh){
    const g=extract(src,ranges,selected)
    g.userData.layer=layer
    mesh=new Mesh(g,mat)
    mesh.name=selected?ranges[0].id:'context'
    mesh.layers.set(order);mesh.renderOrder=order
    if(selected){
     mesh.frustumCulled=false
     active=mesh
    }
    engine.scene.add(mesh)
   }
   next.set(token,mesh)
  }
  for(const [id,m] of live)if(next.get(id)!==m)remove(m)
  for(const [key,m] of materials)if(!used.has(key))m.dispose()
  live=next;materials=used
 }
 function pick(x,y){
  const {ray,w,h,camera,clip}=engine
  if(!(x>=0&&x<w&&y>=0&&y<h))return
  ray.setFromCamera({x:2*x/w-1,y:1-2*y/h},camera)
  ray.layers.enableAll()
  if(active)active.geometry.computeBoundingSphere()
  const hits=ray.intersectObjects([...live.values()].filter(m=>m.visible&&m.material.userData.paint.alpha>0),false)
  let best
  // Raycaster orders hits by distance. Each new render order cleared depth.
  for(const hit of hits){
   if(clip&&hit.point[clip.axis]>clip.value)continue
   if(!best||hit.object.renderOrder>best.object.renderOrder)best=hit
  }
  if(!best)return
  if(best.object===active)return active.name
  return best.object.geometry.userData.ranges.find(r=>best.faceIndex*3<r.end)?.id
 }
 function clear(){
  for(const m of live.values())remove(m)
  for(const m of materials.values())m.dispose()
  for(const [m,visible] of previous)if(m.parent===engine.scene)m.visible=visible
  previous.clear();live.clear();materials.clear();active=null
 }
 return {show,pick,solo:()=>active,clear,dispose:clear}
}
