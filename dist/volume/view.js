import {prepare} from './model.js'
import {wasm} from '../lab/core.js'
const slider=(id,title,min,max)=>`<label>${title}<output id="${id}Text"></output><input type="range" id="${id}" min="${min}" max="${max}" aria-label="${title}"></label>`
export async function showVolume(dialog,vol,name,active,jump,parent,openPlane){
 const controller=new AbortController(),signal=controller.signal
 const known=vol.transform!=='storage'
 dialog.innerHTML=`
 <div class="vhdr"><div><small>VOLUME  /  RESEARCH ONLY</small><h2 id="vtitle"></h2></div><button id="vexit">Back to scan</button></div>
 <div class="vgrid"><div class="vleft">
 <div class="screen">
 <canvas id="volCanvas" width="360" height="360" aria-label="Volume preview. Drag to rotate or tap to select a voxel." tabindex="0"></canvas>
 <span id="vpose"></span><span id="vres"></span><span id="vdot" hidden></span><span id="vprogress" role="status">Preparing volume…</span>
 </div>
 <div class="vread"><div id="vread" role="status">Drag to rotate. Tap to select a point.</div><button id="vjump" disabled>Open slice</button></div>
 </div>
 <fieldset disabled>
 <div class="vrow" id="vmodes"><button>Surface</button><button>Maximum</button><button>Labels</button></div>
 <button id="openPlaneFrom3D">Oblique slices</button>
 <label id="vselect">Isolate structure<select id="vlist"><option value="0">All labels</option></select></label>
 ${slider('vlevel','Threshold',2,255)}
 ${slider('vclip',known?'Anterior cut':'Y cut',0,95)}
 ${slider('vzoom','Zoom',60,250)}
 <div class="vrow"><button id="vfront">${known?'Front':'View 1'}</button><button id="vside">${known?'Side':'View 2'}</button><button id="vtop">${known?'Top':'View 3'}</button></div>
 <div class="vrow"><button id="vplay" aria-pressed="false">Orbit</button><button id="vreset">Reset view</button></div>
 <p id="vinfo"></p><p id="vsource"></p>
 <p>Reduced grid and 8 bit intensity. Small structures may disappear. Check the selected point on the original slices.</p>
 </fieldset></div>`
 const $=id=>dialog.querySelector('#'+id),canvas=$('volCanvas'),ctx=canvas.getContext('2d',{alpha:false}),panel=dialog.querySelector('fieldset')
 const modes=[...dialog.querySelectorAll('#vmodes button')]
 let frame,hit,timer,raf,drag,spinning=false
 function stop(){
  spinning=false;cancelAnimationFrame(raf);clearTimeout(timer)
  $('vplay').textContent='Orbit';$('vplay').setAttribute('aria-pressed','false')
 }
 const cleanup=()=>{stop();controller.abort();dialog.replaceChildren();dialog.onclose=null}
 dialog.onclose=cleanup
 parent.addEventListener('abort',cleanup,{once:true,signal})
 $('vtitle').textContent=name;$('vexit').onclick=()=>dialog.close()
 dialog.showModal()
 try{
  const model=await prepare(vol,await wasm('../volume/cast'),signal,n=>$('vprogress').textContent='Building preview · '+n+'%')
  if(signal.aborted)return
  const {labels}=model
  const defaults={yaw:27,pitch:10,mode:labels.length?2:0,level:model.defaultLevel,clip:0,zoom:model.fit(active),label:active||0}
  const s={...defaults}
  modes[2].hidden=!labels.length
  for(const row of labels)$('vlist').add(new Option(row.name,row.id))
  $('vprogress').hidden=true;panel.disabled=false
  if(vol.demo&&!vol.brain&&vol.predicted){
   const warning=document.createElement('p')
   warning.textContent='Synthetic test. Model labels include errors and may span unrelated regions.'
   warning.style.color='#ffcb84';$('vselect').after(warning)
  }
  $('vsource').textContent=(known?'RAS':'Storage order · Unknown orientation')+' · '+model.shape.join(' × ')+(vol.engine?' · '+vol.engine:'')
  const fine=matchMedia('(max-width:660px)').matches?368:448
  const unit=vol.intensityUnit==='HU'?' HU':''
  $('openPlaneFrom3D').onclick=()=>{dialog.close();openPlane(hit?.point)}
  function clear(){
   $('openPlaneFrom3D').textContent='Oblique slices'
   hit=null;$('vdot').hidden=true;$('vjump').disabled=true
   $('vread').textContent='Drag to rotate. Tap to select a point.'
  }
  function paint(fast=false){
   clear();const n=fast?152:fine
   frame=model.view(s,n,fast)
   if(canvas.width!==n)canvas.width=canvas.height=n
   ctx.putImageData(new ImageData(frame.rgba,n,n),0,0)
   $('vprogress').hidden=frame.visible||fast
   if(!frame.visible&&!fast)$('vprogress').textContent='No visible samples. Adjust the cut, threshold or selection.'
   $('vpose').textContent=Math.round((s.yaw%360+360)%360)+'° / '+Math.round(s.pitch)+'°'
   $('vres').textContent=n+'²'
   $('vclipText').textContent=s.clip+'%'
   $('vlevelText').textContent=+model.toValue(s.level).toPrecision(4)+unit
   $('vzoomText').textContent=Math.round(s.zoom*100)+'%'
  }
  function change(){
   stop()
   modes.forEach((b,i)=>b.setAttribute('aria-pressed',s.mode===i))
   $('vlevel').parentElement.hidden=s.mode===2;$('vselect').hidden=s.mode!==2
   $('vlist').value=s.label
   $('vlevel').value=s.level;$('vclip').value=s.clip;$('vzoom').value=Math.round(s.zoom*100)
   $('vinfo').textContent=['First sampled point at or above the threshold. The cut face shows intensity.','Brightest sampled point above the threshold. Ties use the closest point.','First visible label. Colors follow the segmentation supplied with the scan.'][s.mode]
   paint()
  }
  function update(){
   stop();raf=requestAnimationFrame(()=>paint(true))
   timer=setTimeout(()=>{cancelAnimationFrame(raf);paint()},140)
  }
  modes.forEach((b,i)=>b.onclick=()=>{if(s.label&&s.mode!==i)s.zoom=i===2?model.fit(s.label):1;s.mode=i;change()})
  $('vlist').onchange=()=>{s.label=+$('vlist').value;s.zoom=model.fit(s.label);s.clip=0;change()}
  for(const k of ['level','clip','zoom']){
   const el=$('v'+k)
   el.oninput=()=>{s[k]=+el.value/(k==='zoom'?100:1);update()}
   el.onchange=change
  }
  canvas.onpointerdown=e=>{
   if(drag)return
   stop();canvas.setPointerCapture(e.pointerId)
   drag={x:e.clientX,y:e.clientY,yaw:s.yaw,pitch:s.pitch,id:e.pointerId}
  }
  canvas.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return
   const x=e.clientX-drag.x,y=e.clientY-drag.y
   if(!drag.moved&&Math.hypot(x,y)<4)return
   drag.moved=true;s.yaw=drag.yaw+x*.7;s.pitch=Math.max(-90,Math.min(90,drag.pitch+y*.6));update()
  }
  function select(x,y){
   const i=Math.floor(x*frame.n),j=Math.floor(y*frame.n)
   hit=frame.pick(i,j)
   if(!hit){clear();$('vread').textContent='No visible sample. Tap a brighter point.';return}
   $('vdot').hidden=false;$('vdot').style.left=100*x+'%';$('vdot').style.top=100*y+'%'
   const row=labels.find(r=>r.id===hit.label)
   $('vread').textContent=(row?row.name+' · ':'')+(known?'Axial ':'K ')+(hit.point[2]+1)+' · '+(+hit.value.toPrecision(5))+unit
   $('openPlaneFrom3D').textContent='Tilt through this point'
   $('vjump').disabled=false
  }
  canvas.onpointerup=e=>{
   if(!drag||drag.id!==e.pointerId)return
   const moved=drag.moved;drag=null;stop();paint()
   if(!moved){const r=canvas.getBoundingClientRect();select((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}
  }
  canvas.onpointercancel=()=>{drag=null;change()}
  canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter'].includes(e.key))return
   e.preventDefault();stop()
   s.yaw+=e.key==='ArrowLeft'?-5:e.key==='ArrowRight'?5:0
   s.pitch=Math.max(-90,Math.min(90,s.pitch+(e.key==='ArrowUp'?5:e.key==='ArrowDown'?-5:0)))
   paint();if(e.key==='Enter')select(.5,.5)
  }
  $('vjump').onclick=()=>{if(hit){dialog.close();jump(hit.point)}}
  $('vreset').onclick=()=>{Object.assign(s,defaults);change()}
  for(const [id,yaw,pitch] of [['vfront',0,0],['vside',90,0],['vtop',0,90]])$(id).onclick=()=>{s.yaw=yaw;s.pitch=pitch;change()}
  $('vplay').onclick=()=>{
   if(spinning)return change()
   stop();spinning=true;$('vplay').textContent='Pause';$('vplay').setAttribute('aria-pressed','true')
   let last=performance.now()
   function tick(t){
    if(!spinning)return
    if(t-last>=32){s.yaw+=Math.min(100,t-last)*.025;last=t;paint(true)}
    raf=requestAnimationFrame(tick)
   }
   raf=requestAnimationFrame(tick)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&spinning)change()},{signal})
  change()
 }catch(err){
  if(!signal.aborted)$('vprogress').textContent='Could not build the 3D preview. Return to the source slices.'
 }
}
