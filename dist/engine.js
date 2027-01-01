import {QueueProbe} from './render-budget.js'
import {surface} from './surface.js'
import * as T from 'three/webgpu'
import {attribute,positionView,positionWorld,normalView,vec3,dot,uniform,max,pow,abs,float} from 'three/tsl'
import {GLTFLoader} from './vendor/gltf.js'
import {MeshoptDecoder} from './vendor/meshopt_decoder.module.js'
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
export const palette={
 organs:['#24629a','#67d6ff',1],nerves:['#9772df','#cbdcff',2],
 skeleton:['#73bee4','#89f9ff',3],veins:['#047cfd','#68eeff',4],
 arteries:['#ff463c','#ffb36f',5],muscles:['#c95b46','#ffb888',6],
 skin:['#0b5680','#55f9ff',7],select:['#fc2b24','#ffb265',8],other:['#10dbfc','#e5ffff',8]
}
// Each lookup is [body color, edge color, opacity gain]. System order is independent.
const looks={
 atlas:palette,
 xray:{
  organs:['#127098','#7dfffd',.48],nerves:['#1c90bc','#a9fffd',.8],
  skeleton:['#7fd4ee','#b9ffff',.96],veins:['#126ec0','#4cddff',.48],
  arteries:['#00bedd','#8effff',.5],muscles:['#04496a','#82faff',.46],
  skin:['#003655','#4dfbff',.9],select:['#5dfcff','#ffffff',1],other:['#5dfcff','#ffffff',1]
 },
 natural:{
  organs:['#af5749','#ffc495',1],nerves:['#df9873','#ffda98',1],
  skeleton:['#ebd8b4','#ffe4c9',1],veins:['#24528c','#628bca',1],
  arteries:['#c72724','#fb7453',1],muscles:['#ad3b36','#efab88',1],
  skin:['#536d84','#a4d7fa',.72],select:['#ef3625','#ffa674',1],other:['#ffb447','#ffedd4',1]
 }
}
export const V=(...a)=>new T.Vector3(...a)
const turn=Math.PI/180
// After simplification the nearest source normal can point across a thin
// surface (particularly the inner wall of the skull). Correct these outliers
// against the area weighted neighborhood before shading either renderer.
function harmonize(pos,nor,index){
 const total=new Float32Array(nor.length)
 function add(i,x,y,z){total[i]+=x;total[i+1]+=y;total[i+2]+=z}
 for(let k=0;k<index.length;k+=3){
  const i=index[k]*3,j=index[k+1]*3,m=index[k+2]*3
  const ax=pos[j]-pos[i],ay=pos[j+1]-pos[i+1],az=pos[j+2]-pos[i+2]
  const bx=pos[m]-pos[i],by=pos[m+1]-pos[i+1],bz=pos[m+2]-pos[i+2]
  const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx
  add(i,x,y,z);add(j,x,y,z);add(m,x,y,z)
 }
 for(let i=0;i<nor.length;i+=3){
  const x=total[i],y=total[i+1],z=total[i+2],mag=Math.sqrt(x*x+y*y+z*z)
  if(mag===0)continue
  const d=(x*nor[i]+y*nor[i+1]+z*nor[i+2])/mag
  if(d>.9)continue
  const t=Math.max(0,(d-.55)/.35)
  const a=x/mag*(1-t)+nor[i]*t,b=y/mag*(1-t)+nor[i+1]*t,c=z/mag*(1-t)+nor[i+2]*t
  const len=Math.sqrt(a*a+b*b+c*c)
  nor[i]=a/len;nor[i+1]=b/len;nor[i+2]=c/len
 }
}
// Bake a local cavity factor from adjacent surface normals. Each triangle
// contributes its vertex displacement along the mean normal of its edges.
// This is strictly local shading. It cannot cast shadows across organ systems.
function cavity(pos,nor,index){
 const count=pos.length/3, sums=new Float32Array(count), weights=new Uint16Array(count)
 function edge(a,b){
  const i=3*a,j=3*b
  const x=pos[i]-pos[j],y=pos[i+1]-pos[j+1],z=pos[i+2]-pos[j+2]
  const d=((nor[i]-nor[j])*x+(nor[i+1]-nor[j+1])*y+(nor[i+2]-nor[j+2])*z)
         /Math.sqrt(x*x+y*y+z*z+1e-9)
  sums[a]+=d;sums[b]+=d;weights[a]++;weights[b]++
 }
 for(let k=0;k<index.length;k+=3){
  const a=index[k],b=index[k+1],c=index[k+2]
  edge(a,b);edge(b,c);edge(c,a)
 }
 for(let i=0;i<count;i++)sums[i]=Math.max(.36,Math.min(1.05,1+sums[i]*2.1/(weights[i]||1)))
 return new T.BufferAttribute(sums,1)
}
export function joinMeshes(meshes){
 // Each BodyParts node is uniformly scaled. Bake into metres before batching.
 let count=0,len=0
 for(let m of meshes){count+=m.geometry.attributes.position.count;len+=m.geometry.index.count}
 const pos=new Float32Array(count*3),nor=new Float32Array(count*3),idx=new (count>65535?Uint32Array:Uint16Array)(len), ranges=[]
 let start=0,v=0
 const tmp=V(),norm=new T.Matrix3()
 for(let m of meshes){
  const {position:p,normal:n}=m.geometry.attributes, ix=m.geometry.index
  norm.getNormalMatrix(m.matrixWorld)
  for(let i=0;i<p.count;i++){
   tmp.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld).toArray(pos,3*(i+v))
   tmp.fromBufferAttribute(n,i).applyNormalMatrix(norm).toArray(nor,3*(i+v))
  }
  for(let i=0;i<ix.count;i++)idx[start+i]=ix.getX(i)+v
  ranges.push({id:m.name,start,end:start+ix.count,first:v,count:p.count})
  start+=ix.count;v+=p.count
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(pos,3))
 g.setAttribute('normal',new T.BufferAttribute(nor,3))
 g.setIndex(new T.BufferAttribute(idx,1))
 harmonize(pos,nor,idx)
 g.setAttribute("cavity",cavity(pos,nor,idx))
 g.computeBoundingSphere()
 g.userData.ranges=ranges
 return g
}
export function material(key,clipUniforms){
 const [base,rim]=palette[key]
 const m=new T.MeshBasicNodeMaterial()
 m.transparent=true;m.depthWrite=true
 const a=uniform(1), n=normalView, z=abs(n.z).min(1)
 const body=uniform(new T.Color(base)), aura=uniform(new T.Color(rim))
 const halo=uniform(1),specularity=uniform(1)
 // A cool high key and a second soft strip on the opposite edge make
 // shallow surfaces readable while orbiting, without a lighting cubemap.
 const keyLight=max(dot(n,vec3(-.53,.72,.55).normalize()),0)
 const strip=max(dot(n,vec3(.88,.22,-.14).normalize()),0)
 const soft=max(dot(n,vec3(-.25,.38,.91).normalize()),0)
 const [fill,broad,tight,edge]=surface(key,'atlas').map(x=>uniform(x))
 const bounce=max(dot(n,vec3(.58,-.68,.45).normalize()),0).mul(fill)
 const light=keyLight.mul(.98).add(z.mul(.055)).add(.052).add(bounce)
 const reflections=pow(soft,22).mul(broad).add(pow(soft,105).mul(tight)).mul(specularity)
 const rimLight=pow(float(1).sub(z),2.6).mul(1.16).add(pow(strip,3).mul(.33)).mul(halo).mul(edge)
 const depth=positionView.z.add(4).mul(2.9).add(.91).clamp(.46,1.13)
 const cavity=attribute('cavity','float')
 m.colorNode=body.mul(light).add(aura.mul(rimLight.add(reflections))).mul(depth).mul(cavity)
 m.opacityNode=key==='skin'?a.mul(float(1).sub(z).pow(2.2).mul(3.9).add(.14)).min(.92):a
 const axis=clipUniforms?.axis??uniform(V()),limit=clipUniforms?.limit??uniform(1)
 m.maskNode=dot(positionWorld,axis).lessThanEqual(limit)
 m.userData={a,body,aura,halo,specularity,axis,limit,lobes:[fill,broad,tight,edge],paint:{profile:key,base,rim,alpha:1,look:'atlas'},rawAlpha:1}
 return m
}
export class Engine {
 constructor(el){
  this.el=el;this.scene=new T.Scene();this.camera=new T.OrthographicCamera(-1,1,1,-1,.001,12)
  this.ray=new T.Raycaster();this.parts={};this.jobs={};this.mode='auto'
  this.look='atlas';this.studio=true;this.adaptive=true;this.probe=new QueueProbe()
  this.materials=Object.fromEntries(Object.keys(palette).map(k=>[k,material(k)]))
 }
 setLook(look){
  if(!Object.hasOwn(looks,look))throw new RangeError('Unknown rendering style')
  this.look=look
  for(const [key,m] of Object.entries(this.materials)){
   const d=m.userData
   const [base,rim,gain]=looks[look][key]
   d.paint.profile=this.studio?key:null
   surface(key,look,this.studio).forEach((v,i)=>d.lobes[i].value=v)
   d.body.value.set(base);d.aura.value.set(rim)
   d.halo.value=look==='natural'?.29:look==='xray'?1.52:1
   d.specularity.value=look==='natural'?.35:look==='xray'?.72:1
   d.paint.look=look;d.paint.base=base;d.paint.rim=rim
   d.gain=look==='atlas'?1:gain
   d.a.value=d.paint.alpha=d.rawAlpha*d.gain
  }
 }
 async init(force=''){
  let canvas=document.createElement('canvas')
  try{
   if(force==='cpu'||(!navigator.gpu&&!document.createElement('canvas').getContext('webgl2'))) throw Error('Software mode')
   const r=new T.WebGPURenderer({canvas,alpha:true,antialias:true,forceWebGL:force==='gl',powerPreference:'high-performance'})
   await r.init()
   r.autoClear=false
   r.setClearColor(0,0)
   this.renderer=r;this.backend=r.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
  }catch(err){
   const {SoftwareRenderer}=await import('./cpu.js')
   canvas=document.createElement('canvas')
   this.renderer=new SoftwareRenderer({canvas});this.backend='CPU';this.cpu=true
  }
  this.el.replaceChildren(canvas);this.resize()
 }
 resize(){
  this.w=this.el.clientWidth;this.h=this.el.clientHeight
  if(!this.renderer)return
  const dpr=Math.min(Math.max(devicePixelRatio||1,this.mode==="lite"?1:1.6),this.mode==='high'?3:this.mode==='lite'?1.25:2,Math.sqrt(6000000/(this.w*this.h)))
  this.probe.stop()
  this.fullWidth=Math.max(1,Math.round(this.w*dpr))
  this.fullHeight=Math.max(1,Math.round(this.h*dpr))
  this.setResolution(1)
 }
 setResolution(scale){
  const w=Math.max(1,Math.round(this.fullWidth*scale)),h=Math.max(1,Math.round(this.fullHeight*scale))
  if(w===this.bufferW&&h===this.bufferH)return
  this.bufferW=w;this.bufferH=h
  this.renderer.setSize(w,h,false)
 }
 lite(){return this.mode==='auto'?this.cpu||matchMedia('(max-width: 760px)').matches||navigator.deviceMemory<4:this.mode==='lite'}
 async load(key,compact=this.lite()){
  const tag=key+(key!=='skin'&&compact?'-lite':'')
  if(this.parts[key]?.tag===tag)return
  if(this.jobs[key]?.tag===tag)return this.jobs[key].promise
  const job={tag};this.jobs[key]=job
  job.promise=(async()=>{
   let file=await loader.loadAsync('./models/'+tag+'.glb')
   if(this.jobs[key]!==job)return
   file.scene.updateMatrixWorld(true)
   let nodes=[]
   file.scene.traverse(m=>{if(m.isMesh)nodes.push(m)})
   let geom=joinMeshes(nodes)
   let mesh=new T.Mesh(geom,this.materials[key]);mesh.tag=tag;mesh.name=key
   mesh.renderOrder=palette[key][2];mesh.layers.set(mesh.renderOrder)
   if(this.parts[key]){this.scene.remove(this.parts[key]);this.parts[key].geometry.dispose()}
   this.parts[key]=mesh;this.scene.add(mesh)
   if(this.highlight?.geometry.userData.layer===key)this.highlightId=null
  })()
  try{return await job.promise}finally{if(this.jobs[key]===job)delete this.jobs[key]}
 }
 sync(layers,selected,isolate){
  const setAlpha=(m,a)=>{
   m.visible=a>0
   const d=m.material.userData
   d.rawAlpha=a;d.a.value=d.paint.alpha=a*(d.gain??1)
  }
  for(let [key,m] of Object.entries(this.parts)){
   const l=layers[key]
   setAlpha(m,!isolate&&l.on?l.alpha/100:0)
  }
  const part=this.parts[selected?.layer]
  const active=selected&&part&&(isolate||part.visible)
  const id=active?selected.id:''
  if(id!==this.highlightId){
   this.highlightId=id
   if(this.highlight){this.scene.remove(this.highlight);this.highlight.geometry.dispose();this.highlight=null}
   if(id){
    const src=part.geometry
    const ranges=src.userData.ranges.filter(r=>(selected.ids||[id]).includes(r.id))
    if(!ranges.length)return
    const g=new T.BufferGeometry()
    const indexes=src.index.array
    // The batched vertex range of each component is contiguous. Copy it
    // directly to avoid transient arrays and per-vertex maps on selection.
    const vertices=ranges.reduce((sum,r)=>sum+r.count,0)
    const count=ranges.reduce((sum,r)=>sum+r.end-r.start,0)
    const ids=new (vertices>65535?Uint32Array:Uint16Array)(count)
    for(const key of ['position','normal','cavity']){
     const {array,itemSize:n}=src.attributes[key]
     const out=new Float32Array(vertices*n)
     let p=0
     for(const r of ranges){
      out.set(array.subarray(n*r.first,n*(r.first+r.count)),p)
      p+=n*r.count
     }
     g.setAttribute(key,new T.BufferAttribute(out,n))
    }
    let p=0,base=0
    for(const r of ranges){
     for(let i=r.start;i<r.end;i++)ids[p++]=base+indexes[i]-r.first
     base+=r.count
    }
    g.setIndex(new T.BufferAttribute(ids,1))
    g.computeBoundingSphere()
    let type=selected.name==='Heart'||selected.layer==='arteries'?'select':'other'
    g.userData.layer=selected.layer
    const mesh=this.highlight=new T.Mesh(g,this.materials[type])
    mesh.layers.set(8);mesh.renderOrder=8;this.scene.add(mesh)
   }
  }
  if(this.highlight)setAlpha(this.highlight,isolate?1:layers[selected.layer].alpha/100)
 }
 orient(s){
  const c=this.camera,h=this.h,w=this.w
  this.scale=s.scale
  c.left=(-w/2-s.panX)/s.scale;c.right=c.left+w/s.scale
  c.top=(h/2+s.panY)/s.scale;c.bottom=c.top-h/s.scale
  c.position.setFromSphericalCoords(4,(90-s.pitch)*turn,s.yaw*turn).add(s.target)
  c.lookAt(s.target);c.updateMatrixWorld();c.updateProjectionMatrix();c.layers.enableAll()
 }
 project(v){
  const p=v.clone().project(this.camera)
  return [(p.x+1)*this.w/2,(1-p.y)*this.h/2]
 }
 section(axis,value=1){
  this.clip=axis?{axis,value}:null
  for(const m of Object.values(this.materials)){
   m.userData.axis.value.set(0,0,0)
   if(axis)m.userData.axis.value[axis]=1
   m.userData.limit.value=value
  }
 }
 draw(interactive){
  const r=this.renderer,c=this.camera
  if(this.cpu){
   r.clip=this.clip
   r.beforeComposite=interactive?null:relief
   r.pixelsPerMeter=this.scale*r.fullW/this.w
   r.render(this.scene,c,interactive,this.w,this.h)
   return
  }
  const adapt=interactive&&this.adaptive&&this.mode==='auto'
  if(!adapt&&this.probe.frames)this.probe.stop()
  if(this.fullWidth)this.setResolution(adapt?this.probe.budget.scale:1)
  r.clear()
  // One render call draws every visible mesh on a camera layer. Materials
  // with the same order must share depth, including learning scene batches.
  let order=null
  for(let m of this.scene.children.slice().sort((a,b)=>a.renderOrder-b.renderOrder)){
   if(!m.visible||m.renderOrder===order)continue
   if(order!==null)r.clearDepth()
   order=m.renderOrder;c.layers.set(order);r.render(this.scene,c)
  }
  c.layers.enableAll()
  if(adapt)this.probe.afterFrame(r.backend)
 }
 pick(x,y,layer){
  this.ray.setFromCamera({x:2*x/this.w-1,y:1-2*y/this.h},this.camera)
  this.ray.layers.enableAll()
  const meshes=Object.values(this.parts).filter(m=>m.visible)
  let hits=this.ray.intersectObjects(meshes,false)
  if(this.clip)hits=hits.filter(h=>h.point[this.clip.axis]<=this.clip.value)
  if(!hits.length)return
  const hit=hits.find(h=>h.object.name===layer&&layer!=='skin')||hits.find(h=>h.object.name!=='skin')||hits[0]
  return hit.object.geometry.userData.ranges.find(r=>hit.faceIndex*3<r.end)?.id
 }
}

// Short range depth cues, evaluated only on a settled software frame.
function relief({covered,count,depth,front,width,height,pixelsPerMeter}){
 const offsets=[],weights=[]
 const r=Math.max(2,Math.min(15,Math.round(height*.0055)))
 for(const d of [r,3*r]){
  for(let i=0;i<4;i++){
   const a=(i+(d===r?.5:0))*Math.PI/2
   offsets.push(Math.round(d*Math.cos(a))+width*Math.round(d*Math.sin(a)))
   weights.push(pixelsPerMeter/d)
  }
 }
 for(let j=0;j<count;j++){
  const k=covered[j],x=k%width
  if(x<3*r||x>=width-3*r)continue
  let shade=0
  for(let t=0;t<8;t++){
   const dz=(depth[k+offsets[t]]-depth[k])*weights[t]
   if(dz>.16)shade+=Math.min(1,dz-.16)
  }
  const c=front[k],v=1.025-.092*shade
  front[k]=(c&0xff000000)|Math.min(255,(c&255)*v)|(Math.min(255,((c>>>8)&255)*v)<<8)|(Math.min(255,((c>>>16)&255)*v)<<16)
 }
}
