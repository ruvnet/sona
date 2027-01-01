import icons from '../icons.js'
import {suggest,stopSuggest} from '../photo/suggest.js'
import {decodePhoto} from '../photo/decode.js'
import {fitPose,fasciaInput} from './fit.js'
import {makeStage} from './stage.js'
import {checkRecord,saveData,loadRecord,runInstant} from './records.js'
import {createTracker} from './tracker/index.js'
const $=id=>document.getElementById(id), on=(id,f)=>$(id).onclick=f
const icon=name=>'<svg viewBox="0 0 24 24" stroke-width="1.75" stroke="currentColor" fill="none" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">'+icons[name]+'</svg>'
document.querySelectorAll('i[data-ic]').forEach(i=>i.outerHTML=icon(i.dataset.ic))
const popup=$('popup'), feed=$('feed')
let stage,current,origin='Example',source='',layer='composite',timer,alive=0,tracker,clipURL,media,stream,face='environment',paused=false
let activeJob=null,pic=null,seq=0,overlay=false,latency=0
const btn=(id,word,glyph='',active=false)=>'<button id="'+id+'" class="'+(active?'primary':'')+'">'+(glyph?icon(glyph):'')+word+'</button>'
function note(message='',delay=0){
 clearTimeout(timer);$('notice').hidden=!message;$('notice').textContent=message
 if(delay)timer=setTimeout(()=>note(),delay)
}
function problem(message,e){note(message,6500);if(e)console.warn('Mirror display issue',e.name)}
function clearDialog(){
 activeJob?.abort();activeJob=null;stopSuggest()
 if(pic){pic.width=pic.height=0;pic=null}
 $('contents').replaceChildren()
}
function dismiss(stay=false){
 popup.close();clearDialog()
 if(stay!==true&&embedded&&origin==='Example · 3D fit')window.frameElement.exitView()
}
function modal(title,html){
 if(popup.open)clearDialog()
 $('title').textContent=title
 $('contents').innerHTML=html
 if(!popup.open)popup.showModal()
 popup.scrollTop=0
}
on('dismiss',dismiss)
popup.oncancel=e=>{e.preventDefault();dismiss()}
popup.onclick=e=>{if(e.target===popup){const b=popup.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()}}
function uiStats(s){
 $('backend').textContent=s.live?'MoveNet · local':s.backend
 $('bearing').textContent=s.live?'':(Math.round(s.zoom*100)+'%   '+(Math.round(s.yaw)%360+360)%360+'°')
 $('orbit').setAttribute('aria-pressed',String(s.spin))
}
const choices=[['composite','Atlas','chest'],['skeleton','Bones','skeleton'],['organs','Organs','organs'],['muscles','Muscles','muscles'],['neural','Nerves','nerves'],['vessels','Vessels','arteries'],['skin','Surface','skin']]
$('presets').innerHTML=choices.map(([key,name,src])=>'<button data-key="'+key+'"><img src="./thumb/'+src+'.png" alt="">'+name+'</button>').join('')
function markLayers(){
 for(const b of $('presets').children){
  b.hidden=!!(b.dataset.key==='skin'&&source)
  b.classList.toggle('on',layer===b.dataset.key)
  b.setAttribute('aria-pressed',String(layer===b.dataset.key))
 }
}
async function switchLayer(key){
 layer=key;markLayers()
 await stage?.setLayer(key).catch(()=>problem('Could not load this layer. Select it again to retry.'))
}
$('presets').onclick=e=>{const b=e.target.closest('button');if(b)switchLayer(b.dataset.key)}
function resetSliders(){
 $('blend').value=source?78:92;$('cut').value=100
 $('blend').oninput();$('cut').oninput()
}
$('blend').oninput=()=>{let v=+$('blend').value;$('blend').nextElementSibling.textContent=v+'%';stage?.fade(v/100)}
$('cut').oninput=()=>{let v=+$('cut').value;$('cut').nextElementSibling.textContent=v===100?'Full':v+'%';stage?.slice(v)}
$('part').onchange=()=>stage?.select(+$('part').value)
on('plus',()=>stage?.zoomBy(1.28));on('minus',()=>stage?.zoomBy(1/1.28))
on('center',()=>{stage?.home();$('cut').value=100;$('cut').oninput()})
on('orbit',()=>stage?.toggleSpin())
on('joints',()=>{
 overlay=!overlay;$('joints').setAttribute('aria-pressed',String(overlay));stage?.joints(overlay)
})
function describe(){
 updateVisibility()
 const live=!!source
 document.body.classList.toggle('live',live)
 $('camera')?.classList.toggle('on',live);$('model')?.classList.toggle('on',!live)
 $('build').innerHTML=live?icon('ScanFace')+'Freeze to 3D':icon('ScanFace')+'Photo to 3D'
 $('open').innerHTML=live?icon('CircleStop')+'End':icon('Layers')+'Import'
 $('liveTools').hidden=!live;$('viewTools').hidden=live;$('cutrow').hidden=live
 $('flip').hidden=source!=='Camera';$('freeze').hidden=source==='Live demo'
 const ref=live||!!current?.fit
 $('presets').hidden=!ref;$('groups').hidden=ref;$('joints').hidden=!ref
 $('sourceName').textContent=live?source:origin
 if(live){
  $('headline').textContent='Live mirror'
  $('details').textContent='Face the camera with shoulders and hips visible. The layer fades out if tracking is lost.'
  $('provenance').textContent='Pose estimate · Illustrated anatomy only'
  $('metric').textContent='Waiting for pose'
  if(layer==='skin')layer='skeleton'
 }else if(current){
  const {body,cloud,total}=current
  $('headline').textContent=ref?'Anatomy layers':cloud?'Point cloud':'Anatomy meshes'
  $('details').textContent=ref?'Drag to rotate the body. Choose a layer and move the section slider to see inside.':'Drag to orbit. Select a structure to isolate it or use Section to cut through the model.'
  $('metric').textContent=total.toLocaleString('en')+(cloud?' points':' vertices')
  $('provenance').textContent=ref?body.source+' · Estimated shape, reference anatomy':body.source==='BodyParts3D'?'BodyParts3D · Reference points only':body.source==='Surface'?'Surface only · No internal estimate':body.source+' · Imported estimate, unverified'
  if(!ref){
   $('part').replaceChildren(new Option('All structures ('+body.groups.length+')','-1'))
   body.groups.forEach((g,i)=>$('part').add(new Option(g.name,String(i))))
  }
 }
 markLayers()
}
function releaseStream(){
 alive++;tracker?.stop();tracker=null
 if(stream)stream.getTracks().forEach(track=>track.stop())
 stream=null
 if(media?.tagName==='VIDEO'){media.pause();media.srcObject=null;media.removeAttribute('src');media.load()}
 if(clipURL)URL.revokeObjectURL(clipURL)
 clipURL=null;media=null;feed.replaceChildren();source='';paused=false
 $('scene').classList.remove('reflected')
}
async function install(result,label){
 if(!stage)return
 releaseStream();current=result;origin=label
 describe();resetSliders();note()
 await stage.show(current).catch(e=>problem('Could not load all layers. Tap a layer to retry.',e))
}
async function demo(depth=false){
 const n=++seq
 note('Loading '+(depth?'reference points':'example body')+'…')
 try{
  const res=await fetch('./mirror/'+(depth?'depth':'instant')+'/example.json')
  if(!res.ok)throw Error()
  const r=checkRecord(await res.json())
  if(n===seq)await install(r,depth?'Atlas points':'Example · 3D fit')
 }catch(e){if(n===seq)problem('Could not load the example. Check your connection and retry.',e)}
}
function endLive(){
 seq++;releaseStream();note()
 if(current)install(current,origin)
 else demo()
}
function chooseCamera(){
 modal('Live mirror',`<p>Track one person facing the camera. Step back until the head and feet fit. Use the camera with permission. Processing stays in this tab.</p>
 <p class="small">MoveNet tracks visible joints. All internal anatomy is illustrative. Avoid relying on the fit when limbs cross or leave the frame.</p>
 ${btn('rear','Start camera','ScanFace',true)}
 <div class="row">${btn('selfie','Selfie camera','FlipHorizontal')}${btn('videoFile','Use video','Film')}</div>
 ${btn('testLive','Try the example','CirclePlay')}`)
 on('rear',()=>{face='environment';startLive('Camera')})
 on('selfie',()=>{face='user';startLive('Camera')})
 on('videoFile',()=>$('inputMovie').click())
 on('testLive',()=>startLive('Live demo'))
}
async function sample(){
 const img=new Image();img.src='./photo/example.webp';await img.decode()
 const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight
 canvas.getContext('2d').drawImage(img,0,0);return canvas
}
async function startLive(kind,file){
 if(!stage)return
 dismiss();seq++;releaseStream()
 const ticket=alive;source=kind
 const stale=()=>ticket!==alive
 note('Opening local mirror…');describe();resetSliders()
 $('geometry').style.visibility='hidden';$('ink').hidden=true
 $('freeze').innerHTML=icon('Pause');$('freeze').setAttribute('aria-label','Pause tracking')
 $('build').disabled=true
 const fail=err=>{
  if(stale())return
  endLive()
  problem(err?.name==='NotAllowedError'?'Camera permission was declined. Try a saved video.':kind==='Camera'?'Camera unavailable. Try a video or the example.':'Unable to track this source. Try the example or another video.')
 }
 try{
  if(kind==='Live demo'){
   const img=await sample();if(stale())return
   media=img;feed.replaceChildren(media)
  }else{
   const video=document.createElement('video')
   video.playsInline=true;video.muted=true;video.loop=true
   media=video;feed.replaceChildren(video)
   if(file){clipURL=URL.createObjectURL(file);video.src=clipURL}
   else{
    const feedStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:face},width:{ideal:1280},height:{ideal:720}},audio:false})
    if(stale()){feedStream.getTracks().forEach(t=>t.stop());return}
    stream=feedStream;video.srcObject=stream
    for(const t of stream.getTracks())t.onended=()=>fail()
    $('scene').classList.toggle('reflected',(stream.getVideoTracks()[0]?.getSettings?.().facingMode||face)==='user')
   }
   await video.play();if(stale())return
  }
  note('Finding pose…')
  await stage.liveSource((media.videoWidth||media.width)/(media.videoHeight||media.height))
  if(stale())return
  $('geometry').style.visibility=''
  let was=null,last=0
  const worker=await createTracker(media,{onError:fail,fps:kind==='Live demo'?5:25,onPose:p=>{
   if(stale()||paused)return
   let f=null
   try{if(p.anchors)f=fitPose(p.filtered,p.width,p.height)}catch{}
   stage.applyPose(f,p.width/p.height)
   $('build').disabled=!f||p.partial
   if(!!f!==was){was=!!f;note(f?'':'Face the camera with shoulders and hips in view.')}
   if(performance.now()-last>300){
    last=performance.now();latency=Math.round(p.ms)
    $('metric').textContent=f?p.visible+' of 17 landmarks':'Pose lost'
    $('bearing').textContent=latency+' ms'
    $('provenance').textContent=f?'Reference fit · '+(p.partial?'Partial view':Math.round(p.score*100)+'% pose score'):'Tracking paused · No fit'
   }
  }})
  if(stale())worker.stop();else tracker=worker
 }catch(e){fail(e)}
}
function snap(){
 if(!media||$('build').disabled)return
 const w=media.videoWidth||media.width,h=media.videoHeight||media.height,scale=Math.min(1,2048/Math.max(w,h))
 const c=document.createElement('canvas');c.width=Math.round(w*scale);c.height=Math.round(h*scale)
 c.getContext('2d').drawImage(media,0,0,c.width,c.height)
 endLive();photoDialog(c)
}
on('freeze',async()=>{
 if(!media?.pause)return
 paused=!paused
 if(paused)media.pause();else try{await media.play()}catch{endLive();return}
 $('freeze').innerHTML=icon(paused?'Play':'Pause')
 $('freeze').setAttribute('aria-label',paused?'Resume tracking':'Pause tracking')
 note(paused?'Paused · Camera stays active':'')
})
on('stop',endLive);on('flip',()=>{face=face==='user'?'environment':'user';startLive('Camera')})
on('camera',chooseCamera);on('model',()=>{if(source)endLive();else if(!current?.fit)demo();else stage.home()})
function photoDialog(canvas){
 modal('Photo to 3D',`<p>Center one standing person in a clear front view, with head and shoes visible. Only use photos you have permission to process.</p>
 <div id="previewPic"></div>
 <div class="row">${btn('pick','Choose photo','ScanFace',!canvas)}${btn('take','Camera','Aperture')}</div>
 ${canvas?btn('run','Build 3D body','Cuboid',true):btn('useSample','Use the example photo','CirclePlay')}
 <p id="result" role="status" hidden></p>
 <p class="small">The photo stays here. InstantHMR estimates the surface. Internal layers use the atlas. The first run downloads about 117 MB of models and runtime. Processing may take longer on a phone.</p>
 <details><summary>Model files and terms</summary>
 <p class="small">InstantHMR medium commercial fit2 and the MHR body graph are subject to the <a href="mirror/instant/SAM.txt" target="_blank" rel="noreferrer">SAM License</a>. By using the models you agree to these terms. Select both ONNX files below to use your own copies of the same weights.</p>
 <input id="localWeights" type="file" accept=".onnx" multiple aria-label="Local ONNX weights"></details>`)
 pic=canvas
 if(canvas)$('previewPic').append(canvas)
 on('pick',()=>$('inputPic').click());on('take',()=>$('takePic').click())
 if(canvas)on('run',build)
 else on('useSample',async()=>{const node=$('useSample');try{const c=await sample();if(node.isConnected)photoDialog(c)}catch{node.textContent='Could not load example'}})
}
function status(s){if($('result')){$('result').hidden=false;$('result').textContent=s}}
async function build(){
 if(!pic||activeJob)return
 const job=activeJob=new AbortController(),started=performance.now(),canvas=pic
 const files=Array.from($('localWeights').files)
 for(const b of $('contents').querySelectorAll('button,input'))b.disabled=true
 try{
  status('Checking the pose on this device…')
  const pose=await suggest(canvas)
  job.signal.throwIfAborted()
  if(!pose?.shoulders)throw Error('Use a clearer front view of one standing person, including head and feet.')
  const result=await runInstant(canvas,s=>{if(!job.signal.aborted)status(s)},job.signal,files)
  job.signal.throwIfAborted()
  dismiss(true);seq++
  await install(result,'Photo · 3D fit')
  note('3D fit ready · '+((performance.now()-started)/1000).toFixed(1)+' s',4500)
 }catch(e){
  if(job.signal.aborted)return
  status(e.message||'Could not build this model. Try a different photo.')
  activeJob=null;for(const b of $('contents').querySelectorAll('button,input'))b.disabled=false
 }
}
function filePick(id,work){
 $(id).onchange=async e=>{
  const file=e.target.files?.[0];e.target.value=''
  if(!file)return
  const token=++seq
  try{await work(file,token)}catch(e){
   if(token===seq){if(popup.open)status(e.message);else problem(e.message)}
  }
 }
}
for(const id of ['inputPic','takePic'])filePick(id,async(file,ticket)=>{
 const {canvas}=await decodePhoto(file)
 if(ticket!==seq||!popup.open){canvas.width=canvas.height=0;return}
 photoDialog(canvas)
})
filePick('inputMovie',file=>startLive('Video',file))
function imports(){
 modal('Import a study',`<p>Open a local SOMA body, an anatomy mesh or a 3D point cloud. Names and predictions come from the file and are unverified.</p>
 ${btn('chooseResult','Choose JSON, XYZ or PLY','Layers',true)}
 <div id="result" role="status" hidden></div>
 <details><summary>Surface coordinate units</summary><p>For XYZ and PLY only. Use a right handed frame, with Y up and Z toward you.</p><select id="unit" aria-label="Coordinate units"><option value="m">Metres</option><option value="mm">Millimetres</option></select></details>
 <div class="row">${btn('depthDemo','Atlas points','Grid3x3')}<a class="button" href="./#segments">CT &amp; MRI</a></div>
 <p class="small">Use the adapters for SAM 3D Body, InstantHMR, external FASCIA meshes, DeformingPointTransformer and TotalSegmentator. Each has separate model requirements.</p>
 <a class="button" href="./SOMA-Adapters.zip" download>Download adapters and instructions</a>`)
 on('chooseResult',()=>$('importData').click())
 on('depthDemo',()=>{dismiss();demo(true)})
}
filePick('importData',async(file,ticket)=>{
 const old=$('unit')
 status('Checking geometry…')
 const r=await loadRecord(file,old?.value)
 if(!old?.isConnected||ticket!==seq)return
 dismiss();await install(r,'Imported · '+(r.cloud?'Points':r.fit?'Body':'Anatomy'))
})
function info(){
 modal('Body Mirror',`<p><strong>Move the model</strong> by dragging. Pinch or scroll to zoom. Use two fingers or Shift and drag to pan. The section control removes the front of the model.</p>
 <p><strong>Live mirror</strong> runs MoveNet in this tab. The score summarizes visible landmark detections. The time covers pose tracking, excluding rendering. Use Freeze to 3D to stop the camera and fit the current frame.</p>
 <p><strong>Photo to 3D</strong> uses InstantHMR to estimate shape and pose. Anatomy layers use a separate BodyParts3D reference fitted to landmarks. Neither reveals the person’s organs or medical condition.</p>
 <p>Files stay local. Exported geometry may identify a person. Reset to the example or close this page to clear your study.</p>
 <details open><summary>Model support</summary><p>InstantHMR runs here. SAM 3D Body requires approved weights and a separate CUDA computer. FASCIA accepts externally generated meshes. DeformingPointTransformer requires separate trained weights and a mean template. TotalSegmentator runs separately and its labels open in Scans.</p></details>
 <p class="small">Example person generated with AI. Anatomy adapted from BodyParts3D © The Database Center for Life Science, CC BY 4.0. <a href="models/CREDITS.txt">Credits</a> · <a href="mirror/instant/SAM.txt">SAM License</a> · <a href="architecture.html">Architecture</a></p>
 <a class="button" href="./SOMA-Adapters.zip" download>Download local adapters</a>
 <a href="?renderer=cpu">Use software rendering</a>`)
}
on('methods',info);on('how',info)
on('open',()=>source?endLive():imports())
on('build',()=>source?snap():photoDialog())
on('more',()=>{
 modal('Workspace',`${btn('clear','Reset to example','RotateCcw')}${btn('points','Explore atlas points','Grid3x3')}
 <a class="button" href="./#photo">Photo overlay</a><a class="button" href="./#segments">Scan and label viewer</a>
 ${!source&&current?btn('save','Save geometry JSON','Save'):''}
 ${!source&&current?.fit?btn('fascia','Export FASCIA research input','FlaskConical'):''}
 <p class="small">A saved model may identify a person. Store and share it with care. Choosing a different study clears the current one.</p>`)
 on('clear',()=>{dismiss();if(source)endLive();switchLayer('composite');demo()})
 on('points',()=>{dismiss();if(source)endLive();demo(true)})
 if($('fascia'))on('fascia',()=>{try{saveData(fasciaInput(current.body),'research-input');dismiss()}catch(e){dismiss();problem(e.message)}})
 if($('save'))on('save',()=>{saveData(current.body,current.cloud?'points':current.fit?'body':'anatomy');dismiss()})
})
function updateVisibility(){
 const live=!!source
 $('ink').hidden=live
 if(!live){$('geometry').style.visibility='';$('build').disabled=false}
}

document.addEventListener('visibilitychange',()=>{if(document.hidden&&source==='Camera')endLive()})
window.addEventListener('pagehide',()=>{
 seq++;releaseStream();clearDialog();current=null;stage?.destroy();stage=null
})
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
const embedded=location.hash==='#view'&&window.frameElement?.readOnce
function setupEmbed(){
 const data=window.frameElement.readOnce()
 const nav=document.querySelector('header')
 nav.innerHTML='<button id="exitEmbedded">'+icon('ChevronLeft')+'Back</button><strong>Body Mirror</strong><div></div>'
 nav.querySelector('strong').style.textAlign='center'
 $('exitEmbedded').style.justifySelf='start'
 on('exitEmbedded',()=>window.frameElement.exitView())
 $('sourceActions').hidden=true;$('methods').hidden=true
 return data
}
async function init(){
 const incoming=embedded?setupEmbed():null
 try{
  stage=await makeStage($('geometry'),$('ink'),uiStats,problem)
  if(incoming?.cloud){
   await install(checkRecord(incoming.cloud),incoming.cloud.description)
   if(incoming.active>=0){$('part').value=incoming.active;$('part').onchange()}
   $('provenance').textContent='Sampled label boundaries · Display only'
   $('headline').textContent='Scan labels'
   $('details').textContent='Front view. Image right corresponds to anatomical left. Return to Scans to verify labels on the original grid.'
   return
  }
  await demo(location.hash==='#points')
  if(incoming?.photo){
   const c=document.createElement('canvas')
   c.width=incoming.photo.width;c.height=incoming.photo.height;c.getContext('2d').drawImage(incoming.photo,0,0)
   photoDialog(c)
   return
  }
  if(location.hash==='#live')chooseCamera()
  if(location.hash==='#build')photoDialog()
  if(location.hash==='#import')imports()
 }catch(e){note(embedded?'Could not open 3D. Tap Back to return.':'Could not start this renderer. Open Info for the software view.');console.warn('Mirror startup',e.name)}
}
init()
