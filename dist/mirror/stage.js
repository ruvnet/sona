import * as T from 'three/webgpu'
import {attribute,uniformArray,uint,vec4,positionGeometry,normalGeometry,transformNormalToView} from 'three/tsl'
import {Engine,V,material} from '../engine.js'
import {bindAtlas} from './fit.js'

const presets={
 composite:{skeleton:.64,organs:1,arteries:.84,skin:.46},
 skeleton:{skeleton:1,skin:.4},muscles:{muscles:1,skin:.22},
 organs:{organs:1,arteries:.38,skin:.3},neural:{nerves:1,skin:.44},
 vessels:{arteries:1,veins:.92,skin:.23},skin:{skin:1}
}
const hues=['#7cd8fa','#ff806c','#65e9bf','#f8c675','#c7a9ff','#e68cba','#2fb5eb','#ffac8d']
const tint={organs:['#bc5649','#ffc289'],skeleton:['#a8cee2','#99ffff'],arteries:['#f62d23','#ff7a4a'],skin:['#1c769a','#64ebff'],nerves:['#ae85f3','#f7c8ff'],muscles:['#b34537','#ffbd83']}
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
function paint(mat,key,alpha,colors){
 const d=mat.userData
 d.paint.alpha=d.a.value=alpha
 const [base,rim]=colors||tint[key]||[d.paint.base,d.paint.rim]
 d.body.value.set(d.paint.base=base);d.aura.value.set(d.paint.rim=rim)
}
function vectors(values){const a=new Float32Array(values.length*3);for(let i=0;i<values.length;i++)a.set(values[i],i*3);return a}
function makeMesh(data,key){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.BufferAttribute(vectors(data.vertices),3))
 const index=new Uint32Array(data.faces.length*3)
 data.faces.forEach((p,i)=>index.set(p,i*3))
 g.setIndex(new T.BufferAttribute(index,1))
 g.setAttribute('cavity',new T.BufferAttribute(new Float32Array(data.vertices.length).fill(1),1))
 g.computeVertexNormals();g.computeBoundingSphere()
 const m=new T.Mesh(g,material(key))
 m.renderOrder=key==='skin'?7:1;m.layers.set(m.renderOrder);m.name=key
 m.material.side=T.DoubleSide;m.material.forceSinglePass=true
 return m
}
export async function makeStage(el,ink,stats,problem){
 const eng=new Engine(el)
 eng.mode='lite'
 await eng.init(new URLSearchParams(location.search).get('renderer'))
 const pens=ink.getContext('2d')
 const state={pitch:0,yaw:0,panX:0,panY:0,scale:1,target:V(0,.86,0)}
 let zoom=1,record=null,extra=[],layer='composite',selected=-1,pending=0,spin=false,last=0,quick=false,clip=100,opacity=1
 let showJoints=false,live=false,streamFit=null,sourceAspect=1,streamShown=false,redrawTimer
 const bones=Array.from({length:15},()=>new T.Matrix4())
 const matrices=uniformArray(bones,'mat4')
 const active=new Map()
 // The GPU reads two weighted transformations per vertex. Only 960 bytes
 // of pose matrices change on a new frame, even for a dense atlas.
 function bind(mesh){
  const g=mesh.geometry,src=g.attributes.position
  if(active.has(mesh))return
  const binding=bindAtlas(src.array)
  active.set(mesh,binding)
  mesh.frustumCulled=false
  if(eng.cpu){
   g.setAttribute('position',new T.BufferAttribute(src.array.slice(),3))
   return
  }
  g.setAttribute('jointPair',new T.BufferAttribute(Float32Array.from(binding.indices),2))
  g.setAttribute('share',new T.BufferAttribute(binding.weights,2))
  const j=attribute('jointPair','vec2'),w=attribute('share','vec2')
  const bone=matrices.element(uint(j.x)).mul(w.x).add(matrices.element(uint(j.y)).mul(w.y))
  mesh.material.positionNode=bone.mul(vec4(positionGeometry,1)).xyz
  mesh.material.normalNode=transformNormalToView(bone.mul(vec4(normalGeometry,0)).xyz.normalize())
  mesh.material.needsUpdate=true
 }
 function move(f){
  if(!f)return
  if(!eng.cpu)bones.forEach((b,i)=>b.fromArray(f.matrices,i*16))
  else for(const [mesh,b] of active){
   if(!mesh.visible)continue
   const g=mesh.geometry
   f.applyTo(b,g.attributes.position.array)
   g.attributes.position.needsUpdate=true
   if(!live)g.computeVertexNormals()
  }
 }
 function clearExtras(){
  for(const mesh of extra){eng.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}
  extra=[]
 }
 function sync(){
  const fitted=live?streamFit:record?.fit,alpha=presets[layer]||{}
  for(const [k,m] of Object.entries(eng.parts)){
   m.visible=Boolean(fitted&&alpha[k]&&(!live||streamShown))
   if(m.visible)paint(m.material,k,alpha[k]*opacity)
  }
  extra.forEach((m,i)=>{
   m.visible=!live&&(record.fit?!!alpha.skin:selected<0||selected===i)
   if(m.visible)paint(m.material,m.name,(record.fit?alpha.skin:1)*opacity,record.fit?null:[hues[i%hues.length],'#d5faff'])
  })
  move(fitted);schedule()
 }
 async function setLayer(key){
  if(!Object.hasOwn(presets,key))return
  layer=key
  if(live&&key==='skin')layer='skeleton'
  sync()
  if(!live&&!record?.fit)return
  await Promise.all(Object.keys(presets[layer]).filter(k=>k!=='skin').map(async k=>{
   await eng.load(k,true);bind(eng.parts[k]);sync()
  }))
 }
 function show(r){
  live=false;streamFit=null;record=r;selected=-1;clearExtras()
  const add=m=>{extra.push(m);eng.scene.add(m)}
  if(r.fit&&r.body.faces.length)add(makeMesh(r.body,'skin'))
  if(!r.fit&&!r.cloud)for(const group of r.body.groups)add(makeMesh(group,'other'))
  home();sync()
  return setLayer(layer)
 }
 function home(){
  zoom=1;state.panX=state.panY=state.pitch=state.yaw=0;spin=false;schedule()
 }
 function liveSource(aspect){
  live=true;sourceAspect=aspect;streamFit=null;streamShown=false;home();sync()
  return setLayer(layer)
 }
 function applyPose(f,aspect){
  if(!live)return
  sourceAspect=aspect;streamFit=f;streamShown=!!f
  sync()
 }
 function metric(){
  if(live){
   state.target.set(sourceAspect/2,.5,0)
   state.scale=Math.min(eng.h,eng.w/sourceAspect)
  }else if(record){
   const [x,y,z]=record.extent
   state.target.set(...record.center)
   state.scale=zoom*Math.min((eng.h*.91)/Math.max(y,.46*x,z*.45,.005),(eng.w*.86)/Math.max(x,z,.005))
  }
  eng.orient(state)
  const z=live?undefined:record?.bounds[2]+record?.extent[2]*clip/100
  eng.section(clip<100&&!live?'z':null,z)
  if(!live)for(const m of extra){const d=m.material.userData;d.axis.value.set(0,0,clip<100?1:0);d.limit.value=clip<100?z:1}
 }
 function plots(){
  const w=eng.w,h=eng.h,ratio=ink.width/w
  pens.setTransform(ratio,0,0,ratio,0,0);pens.clearRect(0,0,w,h)
  if(!record||live)return
  const {body,cloud,bounds,extent}=record
  const mat=new T.Matrix4().multiplyMatrices(eng.camera.projectionMatrix,eng.camera.matrixWorldInverse).elements
  function dot(x,y,z,r,point){
   if(z>bounds[2]+extent[2]*clip/100+.0000001)return
   const px=(1+mat[0]*x+mat[4]*y+mat[8]*z+mat[12])*w*.5,py=(1-mat[1]*x-mat[5]*y-mat[9]*z-mat[13])*h*.5
   if(px<0||py<0||px>=w||py>=h)return
   if(point)pens.fillRect(px-r/2,py-r/2,r,r)
   else{pens.beginPath();pens.arc(px,py,r,0,2*Math.PI);pens.fill();pens.stroke()}
  }
  if(cloud||record.fit&&!body.faces.length){
   const groups=body.groups||[{points:body.vertices}]
   groups.forEach(({points},i)=>{
    if(selected>=0&&selected!==i)return
    const outer=groups.length>1&&i===0&&/surface/i.test(groups[i].name)
    pens.globalAlpha=(outer&&selected===-1?.22:.83)*opacity
    pens.fillStyle=hues[i%hues.length]
    const r=clamp(1.72*Math.sqrt(zoom),1.3,4)
    for(let j=0;j<points.length;j++){
     const p=points[j];dot(p[0],p[1],p[2],r,true)
    }
   })
   pens.globalAlpha=1
  }
  if(record.fit&&showJoints){
   pens.lineWidth=1.35;pens.fillStyle='#ecffff';pens.strokeStyle='#007491'
   for(const p of body.joints)dot(p[0],p[1],p[2],3,false)
  }
 }
 function draw(t){
  pending=0;if(!eng.w||!eng.h||(!record&&!live))return
  if(spin){state.yaw+=Math.min(t-last,65)*.021;last=t}
  try{
   metric();eng.draw(quick||spin||live);plots()
   stats({backend:eng.backend,yaw:state.yaw,zoom,spin,live})
   if(spin)schedule()
  }catch(e){spin=false;problem('Rendering stopped. Try the software view.',e)}
 }
 function schedule(){if(!pending)pending=requestAnimationFrame(draw)}
 function resize(){
  if(!el.clientWidth||!el.clientHeight)return
  eng.resize()
  const ratio=Math.min(devicePixelRatio,2)
  ink.width=Math.ceil(eng.w*ratio);ink.height=Math.ceil(eng.h*ratio);schedule()
 }
 const observer=new ResizeObserver(resize);observer.observe(el);resize()
 const pts=new Map()
 const diff=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 function change(){quick=true;clearTimeout(redrawTimer);redrawTimer=setTimeout(()=>{quick=false;schedule()},160);schedule()}
 el.onpointerdown=e=>{
  if(live||pts.size>=2)return
  el.setPointerCapture(e.pointerId);pts.set(e.pointerId,[e.clientX,e.clientY]);spin=false;schedule()
 }
 el.onpointermove=e=>{
  if(!pts.has(e.pointerId)||live)return
  const prev=pts.get(e.pointerId),now=[e.clientX,e.clientY]
  const dx=now[0]-prev[0],dy=now[1]-prev[1]
  if(pts.size===2){
   const other=[...pts.values()].find(p=>p!==prev)
   zoom=clamp(zoom*diff(now,other)/Math.max(1,diff(prev,other)),.45,8)
   state.panX+=dx/2;state.panY+=dy/2
  }else if(e.shiftKey||e.buttons===2){state.panX+=dx;state.panY+=dy}
  else{state.yaw-=dx*.43;state.pitch=clamp(state.pitch+dy*.37,-88,88)}
  pts.set(e.pointerId,now);change()
 }
 el.oncontextmenu=e=>e.preventDefault()
 el.onpointerup=el.onpointercancel=el.onlostpointercapture=e=>pts.delete(e.pointerId)
 el.onwheel=e=>{if(live)return;e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0012),.45,8);change()}
 el.onkeydown=e=>{
  if(live)return
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();state.yaw+=e.key==='ArrowLeft'?10:e.key==='ArrowRight'?-10:0
   state.pitch=clamp(state.pitch+(e.key==='ArrowUp'?10:e.key==='ArrowDown'?-10:0),-88,88);change()
  }
 }
 return {show,setLayer,liveSource,applyPose,home,
  toggleSpin(){spin=!spin;last=performance.now();schedule()},
  zoomBy(v){zoom=clamp(zoom*v,.45,8);schedule()},
  fade(v){opacity=v;sync()},
  slice(v){clip=v;change()},
  select(i){selected=i;sync()},
  joints(v){showJoints=v;schedule()},
  destroy(){spin=false;cancelAnimationFrame(pending);clearTimeout(redrawTimer);observer.disconnect();clearExtras();eng.renderer.dispose()}
 }
}
