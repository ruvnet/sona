import {openMirror} from '../mirror/embed.js'
import glyphs from '../icons.js'
import {decodePhoto} from './decode.js'
import {drawLayer,projectLayerPoint} from './warp.js'
import {markers} from './labels.js'
import {adjustFit,neutral,example,template,bound,pinch,middle,dist} from './controls.js'

const custom={
 camera:'<path d="M4 6h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
 photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.75"/><path d="m21 15-5-5L5 21"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 download:'<path d="M3 16v3q0 2 2 2h14q2 0 2-2v-3M12 3v12m-5-5 5 5 5-5"/>'
}
const icon=k=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${custom[k]||glyphs[k]}</svg>`
const systems=[['atlas','Atlas','chest'],['skeleton','Bones','skeleton'],['organs','Organs','organs'],['muscles','Muscles','muscles'],['vessels','Vessels','arteries'],['brain','Brain','head']]
const baseURL=file=>new URL(file,import.meta.url).href
const fitOptions=[['size','Size',20,800,100,'%'],['width','Width',48,180,100,'%'],['turn','Tilt',-55,55,1,'°']]
const inputTypes='image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
const tool=(id,label,svg,word='')=>`<button id="${id}" title="${label}" aria-label="${label}">${icon(svg)}${word}</button>`
function layout(){return `
 <div class="phHead">
   ${tool('photoClose','Return to anatomy','X')}
   <h1>Photo overlay</h1>
   ${tool('photoExport','Save overlay as PNG','download','Save')}
 </div>
 <div class="phLayout">
  <div id="phFrame" tabindex="0" aria-label="Photo and illustrated anatomy. Pinch to zoom. In Adjust fit, drag to move the anatomy.">
   <div id="phView"><div id="phBase"></div><canvas id="phOverlay"></canvas></div>
   <div id="phPins"></div>
   <div id="phBadge">Example</div>
   <div class="phLens">
    ${tool('phCompare','Show original photo','Eye')}
    <button id="phLabels" title="Show 3D links" aria-label="Show 3D links" aria-pressed="false">3D</button>
    ${tool('phIn','Zoom in','Plus')}
    ${tool('phOut','Zoom out','Minus')}
    ${tool('phCenter','Reset zoom','Focus')}
   </div>
   <div id="phHint" role="status" hidden></div>
   <div id="phDrop" hidden>Drop a photo here</div>
  </div>
  <div class="phPanel">
   <div id="phNormal">
    <h2>See anatomy on a person</h2>
    <p class="phAbout">Choose a front view of one person standing upright, with both feet visible. Use a photo you have permission to edit.</p>
    <div class="phPick">
     ${tool('phUpload','Choose a photo from this device','photo','Choose photo')}
     ${tool('phCamera','Take a photo','camera','Camera')}
     ${tool('phRemove','Remove photo from this viewer','Trash2')}
    </div>
    <input id="phFiles" type="file" accept="${inputTypes}" hidden>
    <input id="phCapture" type="file" accept="image/*" capture="environment" hidden>
    <div class="phSmall">${icon('lock')}<span id="phLocal">Photos stay on this device</span> · Illustration only ${tool('phHelp','Photo tips and privacy','Info')}</div>
    <div class="phRowLabel">Anatomy layer</div>
    <div id="phSystems" role="group" aria-label="Anatomy layer">
    ${systems.map(([id,label,img])=>`<button data-layer="${id}"><img src="thumb/${img}.png" alt="">${label}</button>`).join('')}
    </div>
    <div class="phLine"><label for="phAlpha">Opacity</label><input id="phAlpha" type="range" min="0" max="100" value="80"><output for="phAlpha" id="phPercent">80%</output></div>
    <div class="phActions">${tool('phEdit','Adjust fit','SlidersHorizontal','Adjust fit')}${tool('phFit','Fit anatomy to photo','ScanFace','Auto fit')}</div>
    <button id="toMirror" class="toMirror">Build 3D from this photo</button>
    <p class="phAbout phNote">The overlay uses a reference body. A photo cannot reveal a person’s organs or medical condition.</p>
   </div>
   <div id="phAdjust" hidden>
    <div class="phHeading"><button id="phCancel">Cancel</button><strong>Adjust fit</strong><button id="phDone">Done</button></div>
    <div id="phPresets" role="group" aria-label="Photo framing">
     <button data-fit="body">Full body</button><button data-fit="torso">Upper body</button><button data-fit="head">Head</button>
    </div>
    <p class="phAdvice">Drag to move the overlay. Pinch to resize and tilt.</p>
    ${fitOptions.map(([id,label,min,max])=>`<div class="phLine"><label for="ph_${id}">${label}</label><input id="ph_${id}" type="range" min="${min}" max="${max}" step="1"><output id="phVal_${id}" for="ph_${id}"></output></div>`).join('')}
    <div class="phActions">${tool('phReset','Reset adjustments','RotateCcw','Reset fit')}${tool('phFlip','Mirror the photo','FlipHorizontal','Mirror photo')}</div>
   </div>
  </div>
 </div>
 <dialog id="phNotes"><div class="topline"><h2>Photo tips</h2>${tool('phDismiss','Close photo tips','X')}</div>
 <p>Use a clear, upright photo of one person facing the camera. Leave space between the arms and torso. Include the head and shoes. Use Adjust fit for a portrait or an upper body crop.</p>
 <p>Tap 3D for links to the reference atlas. Zoom in if labels overlap. Selecting a label opens another tab with the reference structure. No photo data is included.</p>
 <p>Use photos with permission. JPEG, PNG and WebP work up to 25 MB. HEIC depends on your browser. The camera may also save an original to your device.</p>
 <p>The local pose model estimates placement from visible landmarks. Shapes come from a reference body. Neither the fit nor the illustrations show what is inside the person.</p>
 <p>SOMA keeps the image in this tab. Remove, replace or close it to clear the current photo. Save creates a new PNG including the visible person and overlay. That copy is yours to manage.</p>
 <p>Example photo generated with AI. Anatomy adapted from BodyParts3D, © The Database Center for Life Science, CC BY 4.0. <a href="models/CREDITS.txt" target="_blank" rel="noreferrer">Credits</a></p></dialog>`}

export function mountPhoto(root,exit){
 root.innerHTML=layout()
 const $=id=>root.querySelector('#'+id),on=(id,fn)=>$(id).onclick=fn
 const frame=$('phFrame'),view=$('phView'),layer=$('phOverlay'),context=layer.getContext('2d'),msg=$('phHint')
 const abort=new AbortController(),options={signal:abort.signal}
 let alive=true,generation=0,layerToken=0,chosen='atlas',activeImage=null,base=null,photo=null,poseModule
 let custom=false,mirrored=false,mode='body',fit=neutral(),adjusting=false,snapshot,hidden=false
 let showPins=false
 function pins(){
  const holder=$('phPins')
  if(!holder)return
  holder.hidden=!photo||!showPins||adjusting||hidden||fitting||!+$('phAlpha').value
  if(holder.hidden){holder.replaceChildren();return}
  const p=adjustFit(base,fit),w=frame.clientWidth,h=frame.clientHeight,scale=factor*zoom
  const used=[]
  const links=markers(chosen).flatMap(({label,name,point,left,href})=>{
   const xy=projectLayerPoint(point,p)
   if(!xy)return []
   const x=w/2+dx+(xy[0]-photo.width/2)*scale,y=h/2+dy+(xy[1]-photo.height/2)*scale
   if(x<2||x>w-2||y<4||y>h-4)return []
   const width=Math.max(66,label.length*7.8+22)
   let tx=left?x-width-48:x+48
   const end=w-width-(y<280?61:10)
   tx=bound(tx,9,end)
   if(Math.min(Math.abs(x-tx),Math.abs(x-tx-width))<8||x>tx&&x<tx+width){
    if(x>=width+18)tx=9
    else if(end>x+8)tx=end
    else return []
   }
   let ty=bound(y-21,tx<116?48:3,h-46)
   while(used.some(([a,b])=>Math.abs(a-tx)<width+8&&Math.abs(b-ty)<44))ty+=44
   if(ty>h-43||ty-y>68)return []
   used.push([tx,ty])
   const edge=tx+(tx<x?width:0),d=Math.hypot(edge-x,ty+21-y)
   return ['<span class="phLeader" style="left:'+x+'px;top:'+y+'px;width:'+d+'px;transform:rotate('+Math.atan2(ty+21-y,edge-x)+'rad)"></span><a target="_blank" rel="noopener noreferrer" style="left:'+tx+'px;top:'+ty+'px;width:'+width+'px" href="'+href+'" aria-label="Open '+name+' in 3D in a new tab">'+label+'</a>']
  })
  holder.innerHTML=links.join('')
 }
 let factor=1,zoom=1,dx=0,dy=0,drag=null,idle,paint=0,processing=false,fitting=false
 const points=new Map()
 function announce(text='',ms=3600){
  if(!alive)return
  clearTimeout(idle);msg.hidden=!text;msg.textContent=text
  if(text&&ms)idle=setTimeout(()=>{msg.hidden=true},ms)
 }
 function stop(){
  generation++;poseModule?.stopSuggest();fitting=false;processing=false
  $('phUpload').disabled=$('phCamera').disabled=$('phFit').disabled=false
 }
 function release(){
  $('phPins').replaceChildren()
  $('phFiles').value='';$('phCapture').value=''
  if(photo)photo.width=photo.height=0
  photo=base=null;layer.width=layer.height=0;activeFitClear()
  $('phBase').replaceChildren()
 }
 function activeFitClear(){snapshot=null;points.clear();drag=null;fit=neutral();mirrored=false;adjusting=false}
 function center(){
  if(!photo)return
  const w=frame.clientWidth,h=frame.clientHeight
  factor=Math.min(w/photo.width,h/photo.height)
  const iw=photo.width*factor*zoom,ih=photo.height*factor*zoom
  dx=bound(dx,-Math.max(0,(iw-w)/2),Math.max(0,(iw-w)/2))
  dy=bound(dy,-Math.max(0,(ih-h)/2),Math.max(0,(ih-h)/2))
  view.style.width=photo.width+'px';view.style.height=photo.height+'px'
  view.style.transform='translate('+(w/2+dx-iw/2)+'px,'+(h/2+dy-ih/2)+'px) scale('+(factor*zoom)+')'
  $('phCenter').disabled=$('phOut').disabled=zoom<=1
  $('phIn').disabled=zoom>=6; pins()
 }
 const resetZoom=()=>{zoom=1;dx=dy=0;center()}
 function draw(){
  paint=0
  if(!photo||!activeImage||!base)return
  context.clearRect(0,0,layer.width,layer.height)
  context.save();context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high'
  drawLayer(context,activeImage,adjustFit(base,fit));context.restore()
 }
 function progress(el){
  el.style.setProperty('--p',((+el.value-el.min)/(el.max-el.min)*100)+'%')
 }
 function redraw(){
  if(!paint)paint=requestAnimationFrame(draw)
  if(adjusting)for(const [id,,, ,scale,unit] of fitOptions){
   const val=Math.round(fit[id]*scale);$('ph_'+id).value=val;progress($('ph_'+id));$('phVal_'+id).textContent=val+unit
  }
 }
 function compare(hide=false){
  hidden=hide
  layer.style.opacity=hidden||fitting?'0':String(+$('phAlpha').value/100)
  pins()
  $('phCompare').setAttribute('aria-pressed',hidden)
  $('phCompare').setAttribute('aria-label',hidden?'Show overlay':'Show original photo')
  $('phCompare').innerHTML=icon(hidden?'EyeOff':'Eye')
  progress($('phAlpha'));$('phPercent').textContent=$('phAlpha').value+'%'
  $('photoExport').disabled=hidden||!activeImage||!photo||!+$('phAlpha').value||fitting||processing
 }
 function buttons(){
  root.classList.toggle('ownPhoto',custom);root.classList.toggle('adjustPhoto',adjusting)
  $('phRemove').hidden=!custom
  $('phNormal').hidden=adjusting;$('phAdjust').hidden=!adjusting
  $('phUpload').innerHTML=icon('photo')+(custom?'Replace photo':'Choose photo')
  const kind=base?.shoulders?'Pose fit':'Your photo'
  $('phBadge').textContent=fitting?'Fitting…':adjusting?'Adjusting':custom?(fit.x||fit.y||fit.size!==1||fit.width!==1||fit.turn||mode!=='body'?'Manual':kind):'Example'
  $('phLabels').disabled=adjusting||fitting||!photo
  $('toMirror').disabled=!photo||fitting||processing
  $('phEdit').disabled=!photo||fitting||processing
  $('phFit').disabled=!photo||fitting||processing
  for(const b of root.querySelectorAll('[data-fit]'))b.setAttribute('aria-pressed',b.dataset.fit===mode)
  for(const b of root.querySelectorAll('[data-layer]'))b.setAttribute('aria-pressed',b.dataset.layer===chosen)
  compare(hidden)
 }
 async function select(name){
  const ticket=++layerToken
  const img=new Image()
  img.src=baseURL('layers/'+name+'.webp')
  $('photoExport').disabled=true
  try{
   await img.decode()
   if(!alive||ticket!==layerToken)return
   activeImage=img;chosen=name;buttons();compare(false);redraw()
  }catch{if(alive&&ticket===layerToken){buttons();announce('Layer unavailable. Try selecting it again.')}}
 }
 function install(canvas,own){
  release();photo=canvas;custom=own
  $('phBase').replaceChildren(photo)
  hidden=false;layer.width=canvas.width;layer.height=canvas.height
  mode='body';base=own?template(canvas.width,canvas.height):example
  resetZoom();buttons();compare(false);redraw()
 }
 async function demo(){
  stop();release();custom=false;buttons();announce('Opening example…',0)
  const ticket=generation
  try{
   const img=new Image();img.src=baseURL('example.webp');await img.decode()
   if(ticket!==generation||!alive)return
   const canvas=document.createElement('canvas')
   canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext('2d').drawImage(img,0,0)
   install(canvas,false);announce()
  }catch{if(ticket===generation)announce('Choose a photo to start.')}
 }
 function manual(){
  if(!photo||processing||fitting)return
  snapshot={fit:{...fit},mode,base,mirrored,chosen}
  adjusting=true;buttons();compare(false);redraw()
 }
 async function auto(){
  if(!photo||processing||fitting)return
  const ticket=++generation
  fitting=true;buttons();$('phFit').disabled=true;announce('Fitting on this device…',0)
  let points
  try{
   const mod=await import('./suggest.js')
   if(!alive||ticket!==generation)return
   poseModule=mod
   points=await mod.suggest(photo)
  }catch{}
  if(!alive||ticket!==generation)return
  fitting=false;$('phFit').disabled=false;buttons()
  if(points){
   base=points;fit=neutral();mode='body';mirrored=false;photo.style.transform=''
   resetZoom();buttons();compare(false);redraw()
   announce(points.shoulders?'Pose fit ready · Check alignment':'Outline fit ready · Check alignment')
  }else{
   manual();announce('No standing pose found. Choose a crop and drag to fit.',5200)
  }
 }
 async function fileReady(file){
  if(!file||processing)return
  stop()
  const ticket=generation;processing=true;buttons()
  $('phUpload').disabled=$('phCamera').disabled=$('phFit').disabled=true
  announce('Opening photo…',0)
  try{
   const {canvas}=await decodePhoto(file)
   if(!alive||generation!==ticket){canvas.width=canvas.height=0;return}
   processing=false;install(canvas,true)
   $('phUpload').disabled=$('phCamera').disabled=$('phFit').disabled=false
   auto()
  }catch(e){
   if(generation===ticket&&alive){stop();buttons();announce(e.message||'Try a different photo.',6500)}
  }
 }
 function moveZoom(newZoom,ox=0,oy=0){
  const z=bound(newZoom,1,6)
  dx=ox+(dx-ox)*z/zoom;dy=oy+(dy-oy)*z/zoom;zoom=z;center()
 }
 function changeMode(to){
  mode=to;fit=neutral();base=template(photo.width,photo.height,to)
  if(to==='head')select('brain')
  else if(chosen==='brain')select('atlas')
  buttons();resetZoom();redraw()
 }
 function flip(){
  mirrored=!mirrored;photo.style.transform=mirrored?'scaleX(-1)':''
  base=template(photo.width,photo.height,mode);fit=neutral();redraw()
 }
 function save(){
  if(!photo||!activeImage||hidden||fitting||processing)return
  if(paint){cancelAnimationFrame(paint);draw()}
  const canvas=document.createElement('canvas'),w=canvas.width=photo.width,h=canvas.height=photo.height
  const ctx=canvas.getContext('2d')
  const font=Math.min(w/57,h/25),ratio=1-font*4.8/h
  ctx.fillStyle='#03111c';ctx.fillRect(0,0,w,h)
  ctx.save();ctx.translate(w*(1-ratio)/2,0);ctx.scale(ratio,ratio)
  ctx.save();if(mirrored){ctx.translate(w,0);ctx.scale(-1,1)}
  ctx.drawImage(photo,0,0);ctx.restore()
  ctx.globalAlpha=+$('phAlpha').value/100;ctx.drawImage(layer,0,0);ctx.restore()
  ctx.fillStyle='#fff';ctx.font='600 '+font+'px sans-serif'
  ctx.fillText('SOMA   /   Illustrated anatomy   ·   Reference only',font,h-font*3.2)
  ctx.font=font*.84+'px sans-serif';ctx.fillStyle='#adddec'
  ctx.fillText('Adapted from BodyParts3D   © The Database Center for Life Science',font,h-font*1.95)
  ctx.fillText('CC BY 4.0   ·   creativecommons.org/licenses/by/4.0/',font,h-font*.7)
  const ticket=generation
  canvas.toBlob(blob=>{
   canvas.width=canvas.height=0
   if(ticket!==generation||!alive)return
   if(!blob){announce('Could not create PNG. Try a smaller photo.');return}
   const url=URL.createObjectURL(blob),a=document.createElement('a')
   a.href=url;a.download='SOMA-'+chosen+'.png';root.append(a);a.click();a.remove()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
  },'image/png')
 }
 on('phUpload',()=>$('phFiles').click());on('phCamera',()=>$('phCapture').click())
 for(const name of ['phFiles','phCapture'])$(name).onchange=e=>{
  const file=e.target.files?.[0];e.target.value='';fileReady(file)
 }
 on('toMirror',()=>openMirror({photo}))
 on('photoExport',save);on('phFit',auto);on('phEdit',manual);on('phRemove',demo)
 on('phHelp',()=>$('phNotes').showModal());on('phDismiss',()=>$('phNotes').close())
 on('phCancel',()=>{
  if(!snapshot)return
  ({fit,mode,base,mirrored}=snapshot);photo.style.transform=mirrored?'scaleX(-1)':''
  select(snapshot.chosen);snapshot=null;adjusting=false;buttons();redraw();announce()
 })
 on('phDone',()=>{adjusting=false;snapshot=null;buttons();announce()})
 on('phReset',()=>{fit=neutral();resetZoom();redraw()});on('phFlip',flip)
 on('phIn',()=>moveZoom(zoom*1.4));on('phOut',()=>moveZoom(zoom/1.4));on('phCenter',resetZoom)
 on('phLabels',()=>{
  showPins=!showPins
  $('phLabels').setAttribute('aria-pressed',showPins)
  $('phLabels').setAttribute('aria-label',showPins?'Hide 3D links':'Show 3D links')
  if(showPins){if(!+$('phAlpha').value)$('phAlpha').value=80;compare(false);announce('Tap a label to open the 3D reference',2500)}
  else{pins();announce()}
 })
 on('phCompare',()=>compare(!hidden))
 $('phAlpha').oninput=()=>compare()
 for(const [k,,,,scale] of fitOptions)$('ph_'+k).oninput=e=>{fit[k]=+e.target.value/scale;compare(false);redraw()}
 for(const b of root.querySelectorAll('[data-fit]'))b.onclick=()=>changeMode(b.dataset.fit)
 for(const b of root.querySelectorAll('[data-layer]'))b.onclick=()=>select(b.dataset.layer)
 function origin(e){
  const r=view.getBoundingClientRect()
  return [(e.clientX-r.x)/(factor*zoom),(e.clientY-r.y)/(factor*zoom)]
 }
 const screen=e=>[e.clientX,e.clientY]
 function startDrag(){
  drag={fit:{...fit},zoom,dx,dy,start:[...points.values()]}
 }
 frame.onpointerdown=e=>{
  if(!photo||e.target.closest('button,a')||e.button!==0||points.size>=2)return
  frame.setPointerCapture(e.pointerId)
  points.set(e.pointerId,adjusting?origin(e):screen(e));startDrag()
 }
 frame.onpointermove=e=>{
  if(!points.has(e.pointerId)||!drag)return
  points.set(e.pointerId,adjusting?origin(e):screen(e))
  const [a,b]=drag.start,[na,nb]=[...points.values()]
  if(adjusting){
   fit=b?pinch(drag.fit,a,b,na,nb,base):{...drag.fit,x:drag.fit.x+na[0]-a[0],y:drag.fit.y+na[1]-a[1]}
   fit.x=bound(fit.x,-photo.width*2,photo.width*2);fit.y=bound(fit.y,-photo.height*2,photo.height*2)
   compare(false);redraw()
  }else if(b){
   const from=middle(a,b),to=middle(na,nb),r=frame.getBoundingClientRect()
   zoom=drag.zoom;dx=drag.dx;dy=drag.dy
   moveZoom(drag.zoom*dist(na,nb)/Math.max(1,dist(a,b)),from[0]-r.x-r.width/2,from[1]-r.y-r.height/2)
   dx+=to[0]-from[0];dy+=to[1]-from[1];center()
  }else{
   dx=drag.dx+na[0]-a[0];dy=drag.dy+na[1]-a[1];center()
  }
 }
 frame.onpointerup=frame.onpointercancel=frame.onlostpointercapture=e=>{
  if(points.delete(e.pointerId))startDrag()
 }
 frame.onwheel=e=>{
  if(!photo)return
  e.preventDefault()
  const r=frame.getBoundingClientRect()
  moveZoom(zoom*Math.exp(-bound(e.deltaY,-150,150)*.002),e.clientX-r.x-r.width/2,e.clientY-r.y-r.height/2)
 }
 frame.onkeydown=e=>{
  if(!photo||e.target!==frame)return
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]
  if(!dir)return
  e.preventDefault();const step=e.shiftKey?12:2
  if(adjusting){fit.x+=dir[0]*step;fit.y+=dir[1]*step;redraw()}
  else{dx+=dir[0]*step*4;dy+=dir[1]*step*4;center()}
 }
 root.ondragover=e=>{e.preventDefault();$('phDrop').hidden=false}
 root.ondragleave=e=>{if(!root.contains(e.relatedTarget))$('phDrop').hidden=true}
 root.ondrop=e=>{e.preventDefault();$('phDrop').hidden=true;fileReady(e.dataTransfer.files[0])}
 const observer=new ResizeObserver(center);observer.observe(frame)
 const dispose=()=>{
  if(!alive)return
  alive=false;stop();abort.abort();observer.disconnect();cancelAnimationFrame(paint);clearTimeout(idle)
  release();activeImage=null;root.ondrop=root.ondragover=root.ondragleave=null;root.replaceChildren();root.hidden=true
 }
 function close(){dispose();exit()}
 on('photoClose',close)
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||$('phNotes').open||document.querySelector('dialog[open]'))return
  if(adjusting)$('phCancel').click();else close()
 },options)
 window.addEventListener('pagehide',()=>{if(custom||processing){stop();release();custom=false;buttons()}},options)
 window.addEventListener('pageshow',()=>{if(!photo&&!processing)demo()},options)
 window.addEventListener('hashchange',()=>{if(location.hash!=='#photo')close()},options)
 root.hidden=false;root.querySelector('#photoClose').focus({preventScroll:true})
 select(chosen);demo()
 return dispose
}

