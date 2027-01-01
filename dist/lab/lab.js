import {readPacket,packet} from './exchange.js'
import {camera,monitor,serial,acceleration,liveField} from './sensors.js'
import {wasm,build,replay,unpack,digest} from './core.js'
import {locked,seal,unseal,compatible,render} from './compare.js'
const template=`
<div class="labHead"><div><small>SOMA  /  RESEARCH ONLY</small><h2>Study lab</h2></div><button id="backScan">Back to scan</button></div>
<nav aria-label="Study lab sections">${['Twin','Search','Timeline','Field','Evidence'].map((s,i)=>'<button data-panel="'+i+'">'+s+'</button>').join('')}</nav>
<div id="labMessage" role="status"></div>
<section>
 <div class="labSplit"><div><div class="film"><img id="currentSlice" alt="Current slice"><span id="sliceMark"></span></div>
 <input type="range" min="1" id="seek" aria-label="Browse study slices">
 <div class="labRow"><button id="jump">Open slice</button><button class="accent" id="capture">Save snapshot</button></div></div>
 <div><button id="openPlane">Oblique slices</button><button id="openVolume">Explore 3D volume</button><h3 id="studyName"></h3><p id="studyFacts"></p><div id="twinLayers"></div>
 <p>Session model combining scan data, measurements and separate sensor context. No anatomical prediction or registration.</p>
 <a href="./mirror.html" target="_blank" rel="noopener">Open independent Body Mirror ↗</a></div></div>
</section>
<section>
 <h3>Find similar slices</h3><p id="indexState"></p>
 <div class="labRow"><label>Matches<select id="matches"><option>3</option><option selected>6</option><option>9</option></select></label>
 <label>Exclude nearby<select id="radius"><option value="0">None</option><option value="2" selected>±2 slices</option><option value="5">±5 slices</option><option value="12">±12 slices</option></select></label></div>
 <button class="accent" id="runIndex">Search this volume</button>
 <div id="hits"></div><p>RVF ranks 8 × 8 intensity patterns from this study. Uniform slices are excluded. Similar appearance does not establish anatomical equivalence.</p>
 <button id="exportIndex" disabled>Download RVF index</button>
</section>
<section>
 <div class="labRow" id="compareHead"><h3>Compare views</h3><button id="pin">Save slice</button></div>

 <button id="pairNow">Compare source and overlay</button>
 <div id="compareTools" hidden>
 <div id="compareModes"><button data-view="pair">Pair</button><button data-view="wipe">Swipe</button><button data-view="blend">Blend</button><button data-view="diff">Difference</button></div>
 <div id="composite" hidden>
 <div id="swipeView"><div id="orientation" hidden><b>L</b><b>R</b></div><canvas id="compositeImage" aria-label="A and B image comparison"></canvas><i id="divider"></i></div>
 <div class="labRow" id="captions"><span id="leftTag"></span><span id="rightTag"></span></div>
 <label id="amountLabel" for="amount"></label><input type="range" id="amount" min="0" max="100" value="50">
 <p id="explain"></p>
 </div></div>
 <div id="pair"></div><div id="guard"></div>
 <details id="privacy"><summary>Session encryption</summary>
 <label for="phrase">Passphrase · 12 to 256 characters</label>
 <input type="password" id="phrase" maxlength="256" autocomplete="off" spellcheck="false">
 <p>Enter a passphrase before importing an encrypted session or saving a protected copy. It cannot be recovered. Raw RVF downloads are separate and unencrypted.</p>
 <button id="lockSave" class="accent">Save encrypted copy</button></details>
 <div class="labRow"><button id="saveBundle" >Export plain JSON</button><button id="readBundle">Import session</button><input type="file" id="sessionFile" accept=".json,.soma" hidden></div>
 <p>Exports contain private previews, measurement summaries and the active RVF index if built. Plain JSON is unencrypted. Choose Session encryption to protect a copy.</p>
 <p>Times refer to saved previews. Different studies may show unrelated anatomy.</p><div id="snapshots"></div><button id="clearLab">Clear session</button>
</section>
<section>
 <div class="labRow"><h3>Signals</h3><strong id="origin" role="status">Disconnected</strong></div>
 <div id="signalBox"><canvas width="900" height="236" aria-label="Signal history"></canvas><div id="fieldValue">No readings</div></div>
 <p id="fieldStats">Choose a device, CSI recording or Helix file.</p>
 <div class="labRow" id="inputs"><button id="motion">Phone motion</button><button id="camera">Camera light</button><button id="heart">Heart monitor</button><button id="usb">USB CSI</button></div>
 <button id="stopSensor" class="accent" hidden>Stop capture</button>
 <p id="fieldHelp"></p>
 <div class="labRow"><button id="importField">Open CSI file</button><button id="discard">Clear signal</button></div>
 <input hidden type="file" id="csiFile" accept=".jsonl,.txt">
 <div id="replayControls" hidden>
 <input type="range" min="0" value="0" id="frame" aria-label="Recording frame">
 <div class="labRow"><button id="playField">Play</button><label>Speed<select id="rate"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label></div>
 </div>
 <div class="labRow"><button id="openHelix">Open Helix file</button><button id="saveHelix" disabled>Save for Helix</button></div>
 <input hidden type="file" id="helixFile" accept=".json,application/json">
 <p><a href="https://ruvnet.github.io/helix/ui/signals.html" target="_blank" rel="noreferrer noopener">Helix signal viewer ↗</a> · Exchange one recording as unencrypted JSON. Contains readings and elapsed seconds only. Imported files are unverified. Keep downloads private.</p>
 <details><summary>CSI settings and device support</summary>
 <div class="labRow"><label>Baseline frames<select id="base"><option>4</option><option selected>16</option><option>32</option></select></label><label>USB baud<select id="baud"><option>115200</option><option>460800</option><option>921600</option></select></label></div>
 <p id="support"></p><p>USB requires a CSI receiver sending RuField JSONL. Use increasing timestamps in seconds and equal length amplitude arrays. Keep the room still during baseline. Up to 4 MB and 12,000 frames. The browser cannot read WiFi CSI directly. Neither device nor file provenance is authenticated.</p>
 </details>
 <p>Camera light measures average green intensity at the center of each frame. No images are saved. Live heart rate comes only from a Bluetooth Heart Rate Service device. Capture stays in this tab and stops after 60 seconds or when you leave Field. Starting a new source clears the previous trace. No link to scan anatomy.</p>
</section>
<section>
 <h3>Evidence inspector</h3><div id="sources"></div>
 <p>Always check the original images, orientation, spacing and acquisition context. Data stays in this tab until you export it. Imports are unverified. Closing Imaging Studio clears this session.</p>
 <a href="./lab/NOTICE.txt" target="_blank" rel="noopener">Engine credits ↗</a>
</section>`
export function createLab(dialog,api){
 dialog.innerHTML=template
 const $=id=>dialog.querySelector('#'+id),msg=s=>$('labMessage').textContent=s
 const buttons=Array.from(dialog.querySelectorAll('nav button')),sections=Array.from(dialog.querySelectorAll('section'))
 let rows=[],v,z=0,idx,session=0,stream,playing=0,source='',which=0,token=0,active=0,comparison=[0,1],originKey=0
 const text=(id,s)=>$(id).textContent=s
 const axis=()=>v.vol.transform==='storage'?'K plane':'Axial'
 const save=(data,name)=>api.download(new Blob([data]),name)
 function row(parent,name,detail){
  const el=document.createElement('div');el.className='entry'
  const title=document.createElement('b');title.textContent=name;el.append(title,document.createElement('br'),detail);parent.append(el)
  return el
 }
 function facts(){
  const a=$('twinLayers'),b=$('sources');a.replaceChildren();b.replaceChildren()
  const kind=v.doc.format,geo=v.doc.grid
  const evidence=[
   ['Scan',v.doc.source+' · '+(kind==='atlas'||kind==='segmentMR'?'Population reference':['segments','shapes','phantom'].includes(kind)?'Synthetic test':'Local input · Unverified')],
   ['Geometry',geo.axes+' · '+geo.spacing.map(x=>+x.toFixed(3)).join(' × ')+' '+(geo.spatialUnit||'unknown units')+(geo.resampled?' · Resampled':'')],
   ['Overlay',v.engine||v.doc.display.tissueOverlay||'No label layer'],
   ['Measurements',v.doc.measurements.length+' manual records · Estimates'],
   ['Signal',source||'No recording selected'],
   ['Index',idx?'RVF · '+idx.n+' slices · 64 values each':'Not built'],
   ['Timeline',rows.length+' snapshots · '+rows.filter(r=>r.imported).length+' imported']
  ]
  evidence.forEach(([k,s],i)=>{row(b,k,s);if([2,3,4,6].includes(i))row(a,k,s)})
  row(b,'Inference limits','No diagnosis, calibrated confidence or patient matching. CSI playback is unsigned.')
  if(v.vol.transform==='storage'||!geo.spatialUnit)row(b,'Warning','Unknown orientation or units. Verify the original study.')
 }
 function preview(j,record=null,clean=false){
  const c=api.image(j,clean),out=document.createElement('canvas'),[dx,dy]=v.vol.step
  const ratio=c.width*dx/(c.height*dy)||1
  out.width=Math.max(1,Math.round(384*Math.min(1,ratio)));out.height=Math.max(1,Math.round(384*Math.min(1,1/ratio)))
  out.getContext('2d').drawImage(c,0,0,out.width,out.height)
  if(record)record.pixels=out.getContext('2d').getImageData(0,0,out.width,out.height)
  const data=out.toDataURL('image/jpeg',.82)
  return data.length<129000?data:out.toDataURL('image/jpeg',.42)
 }
 function showSlice(){
  $('currentSlice').src=preview(z);$('seek').value=z+1
  text('sliceMark',axis()+'   '+(z+1)+' / '+v.vol.dim[2]);text('studyName',v.doc.source)
  text('studyFacts',v.doc.grid.axes+'  ·  '+v.vol.dim.join(' × ')+'  ·  '+v.doc.grid.intensityUnit)
  if(which!==z){$('hits').replaceChildren();which=z}
 }
 function page(i){
  stop();msg('');active=i
  buttons.forEach((b,k)=>{b.setAttribute('aria-pressed',k===i);sections[k].hidden=i!==k})
  dialog.scrollTop=0;facts()
  if(i===0)showSlice()
  if(i===1)text('indexState',axis()+' '+(z+1)+' · '+(idx?idx.n+' slices indexed':'On device · RVF WASM'))
  if(i===2)timeline()
  if(i===3)draw()
 }
 buttons.forEach((b,i)=>b.onclick=()=>page(i))
 $('seek').oninput=()=>{z=+$('seek').value-1;showSlice()}
 $('jump').onclick=()=>{dialog.close();api.jump(z)}
 $('openPlane').onclick=()=>{dialog.close();api.openPlane([...v.doc.cursor.displayIndex.slice(0,2),z])}
 $('openVolume').onclick=()=>{dialog.close();api.openVolume()}
 $('backScan').onclick=()=>dialog.close()
 $('runIndex').onclick=async()=>{
  const id=session,query=z
  $('runIndex').disabled=true
  try{
   const target=v.vol
   if(!idx){
    msg('Building local index…')
    const result=await build(await wasm('rvf'),target,(a,b)=>{if(id===session&&active===1)msg('Indexing '+a+' / '+b)})
    if(id!==session)return
    idx=result
   }
   $('exportIndex').disabled=false
   if(active!==1||query!==z)return
   const hits=idx.search(z,+$('matches').value,+$('radius').value)
   text('indexState',axis()+' '+(z+1)+' · '+idx.n+' indexed · '+idx.bytes.length.toLocaleString()+' bytes')
   $('hits').replaceChildren()
   msg(hits.length?'Tap a match to inspect it.':'No matches. Try another slice or a smaller exclusion range.')
   hits.forEach(j=>{
    const b=document.createElement('button'),im=new Image();im.src=preview(j);im.alt=''
    b.append(im,axis()+' '+(j+1));b.onclick=()=>{z=j;page(0)};$('hits').append(b)
   })
  }catch{msg('Index unavailable. Check for nonuniform slices and available memory.')}
  finally{$('runIndex').disabled=false}
 }
 for(const control of ['matches','radius'])$(control).onchange=()=>{$('hits').replaceChildren();msg('Search again to apply the new settings.')}
 $('exportIndex').onclick=()=>save(idx.bytes,'SOMA-slices.rvf')
 function capture(clean=false,paired=false){
  if(rows.length>=24)return msg('24 snapshots saved. Export or remove one first.')
  const m=v.doc.measurements,win=v.doc.display.window
  const desc=m.slice(-4).map(x=>x.plane+' '+x.slice+' · '+(x.distanceMm!=null?x.distanceMm.toFixed(2)+' mm':x.angleDeg!=null?x.angleDeg.toFixed(1)+'°':'ROI mean '+Number(x.stats?.mean).toPrecision(4))).join('  /  ')
  const shot={at:Date.now(),source:v.doc.source,z,key:originKey,oriented:v.doc.grid.axes==='RAS',tag:clean?'Source':paired?'Overlay':'View',summary:(clean?'Source · ':paired?'Overlay · ':'')+axis()+' '+(z+1)+' · W '+(+win.width.toPrecision(4))+' L '+(+win.center.toPrecision(4))+' · '+m.length+' study measurements. '+desc}
  shot.preview=preview(z,shot,clean);rows.unshift(shot)
  if(clean)return
  comparison=[0,1];page(2)
 }
 $('capture').onclick=$('pin').onclick=()=>capture()
 let view='pair'
 function compareNow(){
  if(rows.length>22)return msg('Remove two snapshots or export and clear the session first.')
  capture(true,true);capture(false,true);setView('wipe')
 }
 $('pairNow').onclick=compareNow
 const modes=[...dialog.querySelectorAll('[data-view]')]
 function paintCompare(){
  const [a,b]=comparison.map(i=>rows[i])
  if(!compatible(a,b)||view==='pair')return
  const c=$('compositeImage'),ctx=c.getContext('2d'),amt=+$('amount').value
  if(c.width!==a.pixels.width||c.height!==a.pixels.height){c.width=a.pixels.width;c.height=a.pixels.height}
  const img=ctx.createImageData(c.width,c.height)
  const count=render(a,b,view,amt,img.data)
  ctx.putImageData(img,0,0)
  $('orientation').hidden=!a.oriented
  $('divider').hidden=view!=='wipe';$('divider').style.left=amt+'%'
  text('leftTag','A · '+a.tag+' '+(a.z+1));text('rightTag','B · '+b.tag+' '+(b.z+1))
  text('amountLabel',view==='diff'?'RGB threshold · '+amt+' / 255':(view==='blend'?'A opacity':'Split position')+' · '+amt+'%')
  text('explain',view==='diff'?(100*count/(c.width*c.height)).toFixed(1)+'% of preview pixels exceed the threshold. Color and window changes count. This does not measure tissue change.':view==='wipe'?'Drag across the image to reveal either view. Both previews share a source slice.':'Adjust the mix of two display settings on this slice.')
 }
 function setView(name){
  view=name
  $('amount').max=name==='diff'?255:100;$('amount').value=name==='diff'?12:50
  modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===name))
  sections[2].classList.toggle('isComparing',name!=='pair')
  $('pair').hidden=name!=='pair';$('composite').hidden=name==='pair'
  paintCompare()
 }
 modes.forEach(b=>b.onclick=()=>setView(b.dataset.view))
 $('amount').oninput=paintCompare
 const area=$('swipeView')
 function move(e){
  if(view!=='wipe')return
  const rect=area.getBoundingClientRect()
  $('amount').value=Math.round(100*(e.clientX-rect.left)/rect.width);paintCompare()
 }
 area.onpointerdown=e=>{if(view==='wipe'){area.setPointerCapture(e.pointerId);move(e)}}
 area.onpointermove=e=>{if(area.hasPointerCapture(e.pointerId))move(e)}

 function timeline(){
  $('compositeImage').width=1
  const pair=$('pair'),list=$('snapshots');pair.replaceChildren();list.replaceChildren()
  if(!rows.length)row(list,'No snapshots yet','Save a slice, then change the view or study and save another.')
  comparison.forEach((n,k)=>{
   const r=rows[n];if(!r)return
   const block=document.createElement('div'),im=new Image()
   im.src=r.preview;im.alt='Saved slice';block.append(im)
   row(block,(k?'B':'A')+(r.imported?' · Imported':'')+' · '+r.source,r.summary);pair.append(block)
  })
  rows.forEach((r,i)=>{
   const el=row(list,new Date(r.at).toLocaleString()+(r.imported?' · Imported':''),r.source+' · '+r.summary)
   const bar=document.createElement('div');bar.className='labRow'
   function btn(t,fn){const b=document.createElement('button');b.textContent=t;b.onclick=fn;bar.append(b);return b}
   ;['A','B'].forEach((name,k)=>btn(name,()=>{if(comparison[1-k]===i)comparison[1-k]=comparison[k];comparison[k]=i;timeline()}).setAttribute('aria-pressed',comparison[k]===i))
   if(r.key===originKey)btn('Locate',()=>{z=r.z;page(0)})
   btn('Remove',()=>{rows.splice(i,1);comparison=[0,1];timeline()})
   el.append(bar)
  })
  $('lockSave').disabled=$('saveBundle').disabled=!rows.length
  const match=compatible(...comparison.map(i=>rows[i]))
  $('compareTools').hidden=!match
  text('guard',rows.length>1&&!match?'Pair view only. Swipe and difference require two local snapshots of the same slice in the same loaded volume.':'')
  setView('pair')
 }
 $('saveBundle').onclick=()=>exportFile(false)
 $('lockSave').onclick=()=>exportFile(true)
 async function exportFile(protect){
  const pass=$('phrase').value
  if(protect&&pass.length<12){$('phrase').setCustomValidity('Use at least 12 characters.');$('phrase').reportValidity();return}
  if(!protect&&pass){msg('A passphrase is set. Use Save encrypted copy or clear the passphrase.');dialog.scrollTop=0;return}
  $('phrase').value=''
  try{
  let index=''
  if(idx){for(let j=0;j<idx.bytes.length;j+=24576)index+=btoa(String.fromCharCode(...idx.bytes.subarray(j,j+24576)))}
  const payload=JSON.stringify({rows:rows.map(({key,pixels,tag,oriented,...x})=>x),index,indexSource:index?v.doc.source:null})
  const sha256=await digest(new TextEncoder().encode(payload))
  const plain=JSON.stringify({schema:'soma.session.1',sha256,payload})
  if(protect)save(await seal(plain,pass),'SOMA-private.soma')
  else save(plain,'SOMA-session.json')
  }catch{msg('Export failed. No fallback file created.');dialog.scrollTop=0}
 }
 $('phrase').oninput=()=>$('phrase').setCustomValidity('')
 $('readBundle').onclick=()=>$('sessionFile').click()
 $('sessionFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return
  try{
   if(f.size>8000100)throw Error()
   const bytes=new Uint8Array(await f.arrayBuffer()),pass=$('phrase').value
   $('phrase').value=''
   if(locked(bytes)&&!pass){$('privacy').open=true;$('phrase').focus();msg('Enter your passphrase and choose the file again.');return}
   const b=await unpack(locked(bytes)?await unseal(bytes,pass):new TextDecoder().decode(bytes))
   dialog.scrollTop=0
   if(rows.length+b.rows.length>24)return msg('Import would exceed 24 snapshots. Export and clear first.')
   rows=[...b.rows,...rows];comparison=[0,1];timeline()
   msg('Checksum matches. Source unverified. '+(b.index?'Saved index kept separate. Rebuild search on the original scan.':''))
  }catch{msg('Check the passphrase and file integrity. The session limit is 8 MB.');dialog.scrollTop=0}
 }
 $('clearLab').onclick=()=>{
  if(!confirm('Clear saved previews, index and replay from this tab? The source scan stays open.'))return
  $('phrase').value='';$('compositeImage').width=1;rows=[];source='';stream=null;token++;resetIndex();text('origin','');text('fieldStats','');text('fieldValue','')
  dialog.querySelector('#signalBox canvas').getContext('2d').clearRect(0,0,900,236);page(2)
 }
 const canvas=dialog.querySelector('#signalBox canvas'),ctx=canvas.getContext('2d')
 const info={
  motion:['Motion','m/s²','Acceleration magnitude without gravity. Move your phone to see a change.'],
  camera:['Camera','green / 255','Change the light in front of the camera. This measures brightness only.'],
  rest:['Resting heart rate','bpm','Resting observations from a file. This graph is not an ECG.'],
  heart:['Heart monitor','bpm','Reported heart rate only. This graph is not an ECG.'],
  usb:['USB CSI','deviation','RuField deviation from baseline. This measures radio variation only.'],
  file:['CSI file','deviation','Imported recording. Origin and contents are unverified.']
 }
 const available={motion:!!window.DeviceMotionEvent,camera:!!navigator.mediaDevices?.getUserMedia&&!!window.HTMLVideoElement?.prototype.requestVideoFrameCallback,heart:!!navigator.bluetooth?.requestDevice,usb:!!navigator.serial?.requestPort}
 const missing=Object.keys(available).filter(k=>!available[k]).map(k=>info[k][0])
 text('support',missing.length?'Browser API unavailable for '+missing.join(', ')+'.':'All capture APIs exposed. Hardware and permissions are still required.')
 let sensorController=null,pending=0
 function controls(){
  $('inputs').hidden=!!sensorController
  $('stopSensor').hidden=!sensorController
  $('discard').disabled=!stream&&!sensorController
  $('saveHelix').disabled=!!sensorController||!stream
  $('openHelix').disabled=$('importField').disabled=!!sensorController
  $('replayControls').hidden=!!sensorController||!stream
  $('base').disabled=$('baud').disabled=!!sensorController
 }
 function stop(){
  token++
  sensorController?.abort();sensorController=null
  if(pending){cancelAnimationFrame(pending);pending=0;draw()}
  cancelAnimationFrame(playing);playing=0;text('playField','Play')
  source=stream?stream.exchange?'Helix · Unverified':info[stream.kind][0]+(stream.kind==='file'?' · Unverified':' · Recorded'):''
  text('origin',source||'Disconnected')
  if(stream)text('fieldStats',stream.t.length+' samples · '+stream.t.at(-1).toFixed(2)+' s · Sample order'+(stream.t.at(-1)>60?' · Replay compressed to 60 s at 1×':''))
  else text('fieldStats','Choose a device, CSI recording or Helix file.')
  controls()
 }
 function clear(){
  stream=null;stop();msg('')
  ctx.clearRect(0,0,900,236);text('fieldValue','No readings');text('fieldHelp','')
  $('frame').value=0
 }
 $('discard').onclick=clear
 $('stopSensor').onclick=()=>{stop();msg('Capture stopped.')}
 function draw(){
  if(!stream)return
  const i=+$('frame').value,a=stream.values,c=ctx,kind=stream.kind,n=Math.max(1,a.length-1)
  const low=kind==='motion'||stream.base?0:Math.min(...a),peak=Math.max(.001,Math.max(...a)-low)
  c.clearRect(0,0,900,236)
  if(stream.base){c.fillStyle='#193749';c.fillRect(0,0,900*stream.base/a.length,236)}
  c.lineWidth=2;c.strokeStyle='#294253'
  for(let y=0;y<236;y+=59)c.strokeRect(0,y,900,59)
  c.beginPath();a.forEach((x,j)=>c.lineTo(900*j/n,224-210*(x-low)/peak))
  c.strokeStyle='#68e5df';c.lineWidth=4;c.stroke()
  c.fillStyle='#ffc879';c.fillRect(897*i/n,0,3,236)
  text('fieldValue',stream.t[i].toFixed(2)+' s   ·   '+a[i].toFixed(kind==='heart'?0:stream.base?4:2)+' '+info[kind][1])
 }
 function show(data,label){
  stream=data;source=label;text('origin',label)
  const [name,,help]=info[data.kind]
  text('fieldHelp',data.exchange?name+' · Imported values only. Source and timing are unverified.':help);canvas.setAttribute('aria-label',name+' by sample order')
  $('frame').max=data.t.length-1;$('frame').value=data.exchange||data.kind==='file'?0:data.t.length-1
  controls();if(data.kind==='usb'&&!data.exchange){if(!pending)pending=requestAnimationFrame(()=>{pending=0;draw()})}else draw()
 }
 async function begin(kind){
  clear()
  if(!available[kind])return msg(info[kind][0]+' is unavailable in this browser. Choose another input.')
  const controller=sensorController=new AbortController(),signal=controller.signal
  controls();text('origin','Waiting');text('fieldHelp',info[kind][2])
  let start,last=-Infinity,timer,limit
  function fail(reason){if(!signal.aborted){stop();msg(reason)}}
  function arm(ms){clearTimeout(timer);timer=setTimeout(()=>fail('No fresh data. Check permissions and the device.'),ms)}
  signal.addEventListener('abort',()=>{clearTimeout(timer);clearTimeout(limit)})
  arm(30000)
  function fresh(){
   if(start===undefined){start=performance.now();limit=setTimeout(()=>fail('Capture complete.'),60000)}
   arm(5000)
  }
  function emit(value,detail=''){
   const now=performance.now()
   if(signal.aborted||!Number.isFinite(value)||now-last<32)return
   fresh();last=now
   const data=stream||{kind,t:[],values:[]}
   data.t.push((now-start)/1000);data.values.push(value)
   show(data,info[kind][0]+' · Live')
   text('fieldStats',data.t.length+' samples · Auto scale · '+(detail||'Sample order'))
  }
  try{
   if(kind==='motion'){
    const api=window.DeviceMotionEvent
    if(api.requestPermission&&await api.requestPermission()!=='granted')throw Error()
    if(signal.aborted)return
    arm(5000)
    window.addEventListener('devicemotion',e=>emit(acceleration(e)),{signal})
   }else if(kind==='heart')await monitor(signal,emit,fail)
   else if(kind==='camera')await camera(signal,emit,fail)
   else{
    const engine=wasm('field').catch(()=>null),k=+$('base').value
    let process,latest
    function update(){
     if(signal.aborted||!latest)return
     const rows=latest
     if(rows.length<=k||!process){text('fieldStats','Baseline · '+rows.length+' frames received · Need '+(k+1));return}
     const data=process(rows)
     if(!data)return
     show(data,'USB CSI · Live')
     text('fieldStats',rows.length+' frames · '+data.width+' channels · First '+k+' baseline')
    }
    const connection=serial(signal,rows=>{
     if(signal.aborted)return
     fresh();latest=rows;update()
    },+$('baud').value)
    await Promise.all([connection,engine.then(x=>{if(!x)throw Error();process=liveField(x,k);update()})])
   }
  }catch{fail('Capture unavailable. Check access, device connection and data format.')}
 }
 for(const kind in available)$(kind).onclick=()=>begin(kind)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal:api.signal})
 window.addEventListener('pagehide',stop,{signal:api.signal})
 api.signal.addEventListener('abort',clear,{once:true})
 async function loadField(file){
  clear();const id=token
  try{
   const k=+$('base').value,data=await file.text(),w=await wasm('field')
   if(id!==token)return
   const r=replay(w,data,k)
   show({...r,base:k,kind:'file'},'CSI file · Unverified')
   text('fieldStats',r.width+' channels · '+r.t.length+' frames · First '+k+' baseline · Sample order')
  }catch{if(id===token)msg('Cannot replay. Check frame count, baseline and CSI format.')}
 }
 $('base').onchange=()=>{if(stream?.base)msg('Baseline applies to the next recording or import.')}
 $('frame').oninput=()=>{stop();draw()}
 $('playField').onclick=()=>{

  if(playing)return stop()
  if(!stream)return
  const a=stream.t;let i=+$('frame').value;if(i===a.length-1)i=0
  const t0=performance.now(),offset=a[i];text('playField','Pause')
  function tick(t){
   const time=offset+(t-t0)*+$('rate').value*Math.max(1,a.at(-1)/60)/1000
   const prev=i
   while(i<a.length-1&&a[i+1]<=time)i++
   if(prev!==i||+$('frame').value!==i){$('frame').value=i;draw()}
   if(i===a.length-1)return stop()
   playing=requestAnimationFrame(tick)
  }
  playing=requestAnimationFrame(tick)
 }
 $('rate').onchange=stop
 $('openHelix').onclick=()=>$('helixFile').click()
 $('helixFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f||sensorController)return
  clear();const id=token
  try{
   const data=await readPacket(f,'helix')
   if(id!==token)return
   show({...data,exchange:true},'Helix · Unverified')
   stop()
  }catch{if(id===token)msg('Choose a Helix signal JSON file up to 1 MB with at most 12,000 samples.')}
 }
 $('saveHelix').onclick=()=>{
  if(!stream||sensorController)return
  try{save(JSON.stringify(packet(stream,'soma')),'soma.signal.json')}
  catch{msg('Cannot save. Check the sample values and duration.')}
 }
 $('importField').onclick=()=>$('csiFile').click()
 $('csiFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return
  if(f.size>4000000){clear();return msg('Choose a CSI recording under 4 MB.')}
  await loadField(f)
 }
 function resetIndex(){session++;idx=null;$('hits').replaceChildren();$('exportIndex').disabled=true}
 dialog.onclose=()=>{stop();$('phrase').setCustomValidity('');$('phrase').value=''}
 return {open(autoCompare=false,signals=false){
  const now=api.current()
  if(now.vol!==v?.vol){resetIndex();originKey++}
  v=now;z=v.doc.cursor.displayIndex[2];$('seek').max=v.vol.dim[2];$('hits').replaceChildren()
  page(signals?3:0);dialog.showModal();if(autoCompare)compareNow()
 },release(){clear();resetIndex();v=null;token++;$('currentSlice').removeAttribute('src')}}
}
