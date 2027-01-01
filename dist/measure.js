import { Raycaster } from 'three/webgpu'

const SVG='http://www.w3.org/2000/svg'
const notCut=(clip,p)=>!clip || p[clip.axis]<=clip.value
const mm=points=>{
 const d=points[0].distanceTo(points[1])*1000
 return d<1 && d>0 ? '<1 mm' : Math.round(d)+' mm'
}

// Rays hit exactly one system (or the isolated mesh). Never use the
// screen-space chord, a neighbour layer, label coordinates or MRI data.
export function createMeasure({engine,stage,toast=()=>{},onStatus=()=>{}}) {
 const ray=new Raycaster()
 ray.layers.enableAll()
 const el=document.createElementNS(SVG,'svg')
 el.setAttribute('class','modelMeasure')
 el.setAttribute('aria-hidden','true')
 el.style.display='none'
 const make=(tag,attrs,parent=el)=>{
  const node=document.createElementNS(SVG,tag)
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value)
  parent.append(node)
  return node
 }
 const segment=make('g',{})
 const shadow=make('path',{stroke:'#03101e','stroke-width':5},segment)
 const edge=make('path',{stroke:'#ffca78','stroke-width':2,'stroke-dasharray':'6 4'},segment)
 const markers=[0,1].map(()=>{
  const group=make('g',{})
  make('circle',{r:9,fill:'#081827',stroke:'#ffcb75','stroke-width':1.6},group)
  make('circle',{r:3.8,fill:'#ffcb75'},group)
  return group
 })
 const badge=make('g',{})
 make('rect',{x:-47,y:-15,width:94,height:30,rx:8,stroke:'#fcb559',fill:'#101b28'},badge)
 const label=make('text',{'text-anchor':'middle',y:5,fill:'#ffdb97'},badge)
 stage.parentElement.insertBefore(el,stage.nextSibling)
 let layer=null,solo=false,points=[],source=null
 const target=()=>solo?engine.highlight:engine.parts[layer]
 function start(key,isolated=false) {
  if(!key){stop();return}
  layer=key;solo=isolated;reset()
 }
 function stop() {
  layer=source=null
  points=[]
  el.style.display='none'
  onStatus('')
 }
 function reset() {
  points=[];source=null
  el.style.display='none'
  if(layer)onStatus('Tap first surface point')
 }
 function pick(x,y) {
  if(!layer)return false
  const mesh=target()
  if(!mesh?.visible || mesh.material.visible===false) {
   toast('Choose a visible system first')
   return false
  }
  if(x<0||x>engine.w||y<0||y>engine.h||!engine.w||!engine.h)return false
  ray.setFromCamera({x:2*x/engine.w-1,y:1-2*y/engine.h},engine.camera)
  mesh.updateWorldMatrix(true,false)
  const hit=ray.intersectObject(mesh,false).find(h=>notCut(engine.clip,h.point))
  if(!hit){
   toast(solo?'Tap the isolated structure':'Tap a surface in the active system')
   return false
  }
  if(points.length===2||source!==mesh||!points.every(p=>notCut(engine.clip,p)))points=[]
  source=mesh
  points.push(hit.point.clone())
  onStatus(points.length===2?mm(points)+' · Tap to restart':'Tap second surface point')
  draw()
  return true
 }
 function draw() {
  if(!layer||!points.length)return
  if(source!==target()||!source.visible||!points.every(p=>notCut(engine.clip,p))){
   reset();return
  }
  const [a,b]=points.map(p=>engine.project(p))
  el.style.display='block'
  markers[0].setAttribute('transform','translate('+a.join(' ')+')')
  markers[1].style.display=segment.style.display=badge.style.display=b?'':'none'
  if(!b)return
  markers[1].setAttribute('transform','translate('+b.join(' ')+')')
  const path='M'+a.join(' ')+'L'+b.join(' ')
  shadow.setAttribute('d',path)
  edge.setAttribute('d',path)
  // Offset perpendicular to the line to keep the endpoints visible on short spans.
  const dx=b[0]-a[0],dy=b[1]-a[1]
  const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2
  const vert=Math.abs(dy)>Math.abs(dx)
  const bx=x+(vert?(x<engine.w/2?64:-64):0)
  const by=y+(vert?0:y>55?-32:32)
  badge.setAttribute('transform','translate('+bx+' '+by+')')
  label.textContent=mm(points)
 }
 return {start,stop,reset,pick,draw,get active(){return layer!==null}}
}
