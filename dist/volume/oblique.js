import {layout,basis,bounds,orientation,raster,pick,intersection} from './plane.js'
import {planes} from '../mri/volume.js'
import {spacing} from '../mri/motion.js'
import {windowModel} from '../mri/window.js'
const pretty=n=>Number(n.toPrecision(5))
const range=(id,name,lo,hi,step=1)=>`<label>${name}<output id="${id}Val"></output><input id="${id}" type="range" min="${lo}" max="${hi}" step="${step}" aria-label="${name}"></label>`
export function showPlane(dialog,vol,title,pos,initialWindow,jump,signal){
 const known=vol.transform!=='storage',names=planes.map((p,i)=>known?p.name:['K plane','J plane','I plane'][i])
 const scale=spacing(vol),mm=scale&&scale[0]/vol.step[0]
 const n=matchMedia('(max-width:700px)').matches?385:513
 const $=id=>dialog.querySelector('#'+id),preset=windowModel(vol).options
 dialog.innerHTML=`<div class="vhdr"><div><small>OBLIQUE MPR · RESEARCH ONLY</small><h2 id="planeTitle"></h2></div><button id="exitPlane">Back to scan</button></div>
 <div class="vgrid">
 <div class="vleft">
 <div class="screen" id="planeScreen">
 <canvas id="obliqueCanvas" tabindex="0" aria-label="Oblique slice. Drag to tilt, scroll to step, tap to sample or press Enter to select the center."></canvas>
 <span id="pLeft"></span><span id="pRight"></span><span id="pUp"></span><span id="pDown"></span><span id="vdot" hidden></span>
 <span id="pPose"></span><span id="pMode"></span></div>
 <div class="vread"><div id="vread" role="status"></div><button id="vjump" disabled>Open slice</button></div>
 <div id="references">${names.map((name,i)=>`<button data-ref="${i}" title="Align with ${name}"><canvas width="145" height="145"></canvas><span>${name}</span></button>`).join('')}</div>
 </div>
 <fieldset>
 <div class="vrow"><button id="stepBack" aria-label="Previous parallel slice">‹</button><button id="cinePlane" aria-pressed="false">Play sweep</button><button id="stepForward" aria-label="Next parallel slice">›</button></div>
 ${range('travel','Offset',-100,100,.01)}
 <div class="planeAngles">${range('tilt','Tilt',-90,90)}${range('turn','Turn',-90,90)}</div>
 ${range('planeZoom','Zoom',60,300)}
 <div class="planeAngles"><label>Sampling<select id="sampling"><option>Trilinear</option><option>Nearest</option></select></label>
 <label>Step<select id="stepSize"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="5">5×</option></select></label></div>
 <label>Window<select id="planeWindow"><option value="current">Viewer settings</option></select></label>
 <div class="vrow"><button id="pLabels" aria-pressed="false">Labels</button><button id="pPivot" disabled>Set pivot</button><button id="pReset">Reset</button></div>
 <p id="pInfo"></p><p>Reference lines show where the plane crosses the three pivot views. Tap a reference to align. Opening a slice selects the nearest viewer grid point. Check it against the original scan.</p>
 </fieldset></div>`
 $('planeTitle').textContent=title
 for(const [key,opt] of Object.entries(preset))$('planeWindow').add(new Option(opt.name,key))
 const canvas=$('obliqueCanvas'),refs=[...dialog.querySelectorAll('[data-ref]')]
 const s={axis:0,tilt:22,turn:-14,zoom:1,offset:0}
 const initial=pos.slice()
 let anchor=pos.slice(),plane,hit,drag,timer,raf,loop,dir=1,overlay=false,cache=[]
 const step=()=>Math.min(...vol.step)*+$('stepSize').value
 const linear=()=>$('sampling').selectedIndex===0
 const windowing=()=>({...initialWindow,...preset[$('planeWindow').value]})
 const toUnit=f=>mm?Number((mm*f).toFixed(2))+' mm':Number(f.toPrecision(4))+' units'
 const stop=()=>{clearInterval(loop);loop=0;$('cinePlane').textContent='Play sweep';$('cinePlane').setAttribute('aria-pressed','false')}
 function cleanup(){
  stop();clearTimeout(timer);cancelAnimationFrame(raf);cache=[]
  signal.removeEventListener('abort',cleanup);document.removeEventListener('visibilitychange',visibility)
  dialog.onclose=null;dialog.replaceChildren()
 }
 function visibility(){if(document.hidden){stop();draw()}}
 document.addEventListener('visibilitychange',visibility)
 signal.addEventListener('abort',cleanup,{once:true})
 dialog.onclose=cleanup
 $('exitPlane').onclick=()=>dialog.close()
 $('pLabels').hidden=!vol.segments
 function image(p){return new ImageData(raster(vol,p,windowing(),linear(),overlay),p.n,p.n)}
 function guides(){
  refs.forEach((btn,i)=>{
   const ctx=btn.querySelector('canvas').getContext('2d')
   if(!cache[i]){
    const ref=layout(vol,anchor,{axis:i,turn:0,tilt:0,offset:0,zoom:1},145)
    cache[i]={ref,pixels:image(ref)}
   }
   const {ref,pixels}=cache[i];ctx.putImageData(pixels,0,0)
   const path=intersection(ref,plane,vol.step)
   btn.setAttribute('aria-pressed',path==='same')
   if(Array.isArray(path)){
    ctx.beginPath();ctx.moveTo(...path[0]);ctx.lineTo(...path[1])
    ctx.lineWidth=3;ctx.strokeStyle='#04121a99';ctx.stroke()
    ctx.lineWidth=1.5;ctx.strokeStyle='#7ff5ff';ctx.stroke()
   }
   ctx.strokeStyle='#ffca74';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(72.5,72.5,3,0,Math.PI*2);ctx.stroke()
  })
 }
 function draw(quick=false){
  clearTimeout(timer);cancelAnimationFrame(raf)
  const [min,max]=bounds(vol,anchor,basis(s.axis,s.tilt,s.turn).normal)
  s.offset=Math.max(min,Math.min(max,s.offset))
  const steps=$('travel')
  steps.min=min;steps.max=max;steps.step='any';steps.value=s.offset
  $('stepBack').disabled=s.offset<=min;$('stepForward').disabled=s.offset>=max
  $('travelVal').textContent=toUnit(s.offset)
  for(const key of ['tilt','turn']){$(key).value=s[key];$(key+'Val').textContent=s[key]+'°'}
  $('planeZoom').value=Math.round(s.zoom*100);$('planeZoomVal').textContent=$('planeZoom').value+'%'
  const res=quick?177:n
  plane=layout(vol,anchor,s,res)
  if(canvas.width!==res)canvas.width=canvas.height=res
  canvas.getContext('2d').putImageData(image(plane),0,0)
  guides()
  const {right,up}=plane
  for(const [id,v] of [['Left',right.map(x=>-x)],['Right',right],['Up',up],['Down',up.map(x=>-x)]])$('p'+id).textContent=orientation(v,known)
  $('pPose').textContent=(s.tilt||s.turn?'Oblique':names[s.axis])+' · '+toUnit(s.offset)
  $('pMode').textContent=overlay?'Labels':$('sampling').value
  $('pInfo').textContent=(known?'RAS':'Unknown orientation · Storage order')+' · Step '+toUnit(step())+' · Pivot '+anchor.map(x=>x+1).join(' / ')+(vol.demo&&!vol.brain?' · Synthetic CT labels may contain errors.':'')
  hit=null;$('vdot').hidden=$('vjump').disabled=$('pPivot').disabled=true
  $('vread').textContent=loop?'Sweeping parallel slices':'Drag to tilt. Tap to inspect.'
 }
 function request(){
  stop();cancelAnimationFrame(raf)
  raf=requestAnimationFrame(()=>{draw(true);timer=setTimeout(()=>draw(),140)})
 }
 function move(sign,auto=false){
  if(!auto)stop()
  const value=s.offset+sign*step()
  if(value>=+$('travel').max)dir=-1
  if(value<=+$('travel').min)dir=1
  s.offset=value;draw(auto)
 }
 function select(x,y){
  stop();draw()
  const i=Math.floor(x*n),j=Math.floor(y*n)
  hit=pick(vol,plane,i,j,linear())
  if(!hit){$('vread').textContent='Outside sampled data.';return}
  $('vdot').hidden=$('vjump').disabled=$('pPivot').disabled=false
  $('vdot').style.left=(i+.5)*100/n+'%';$('vdot').style.top=(j+.5)*100/n+'%'
  const unit=vol.intensityUnit==='HU'?' HU':''
  $('vread').textContent='View '+pretty(hit.value)+unit+' · '+names[0]+' '+(hit.point[2]+1)+' · Source '+pretty(hit.source)+unit
 }
 $('vjump').onclick=()=>{if(hit){dialog.close();jump(hit.point)}}
 $('pPivot').onclick=()=>{if(hit){anchor=hit.point.slice();s.offset=0;cache=[];draw()}}
 $('pReset').onclick=()=>{
  stop();anchor=initial.slice();Object.assign(s,{axis:0,turn:0,tilt:0,zoom:1,offset:0})
  $('planeWindow').value='current';$('sampling').selectedIndex=0;$('stepSize').value='1'
  overlay=false;$('pLabels').setAttribute('aria-pressed','false');cache=[];draw()
 }
 refs.forEach((btn,axis)=>btn.onclick=()=>{stop();Object.assign(s,{axis,turn:0,tilt:0,offset:0});draw()})
 for(const key of ['tilt','turn','travel','planeZoom']){
  $(key).oninput=()=>{if(key==='planeZoom')s.zoom=+$(key).value/100;else s[key==='travel'?'offset':key]=+$(key).value;request()}
  $(key).onchange=()=>{stop();draw()}
 }
 for(const key of ['planeWindow','sampling','stepSize'])$(key).onchange=()=>{stop();cache=[];draw()}
 $('pLabels').onclick=()=>{stop();overlay=!overlay;$('pLabels').setAttribute('aria-pressed',overlay);cache=[];draw()}
 $('stepBack').onclick=()=>move(-1);$('stepForward').onclick=()=>move(1)
 $('cinePlane').onclick=()=>{
  if(loop){stop();draw();return}
  if(s.offset>=+$('travel').max)dir=-1
  if(s.offset<=+$('travel').min)dir=1
  clearTimeout(timer);cancelAnimationFrame(raf)
  loop=setInterval(()=>move(dir,true),130);$('cinePlane').textContent='Pause';$('cinePlane').setAttribute('aria-pressed','true');draw(true)
 }
 canvas.onwheel=e=>{e.preventDefault();move(Math.sign(e.deltaY))}
 canvas.onkeydown=e=>{
  if(e.key==='Enter'){select(.5,.5);return}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();move(e.key==='ArrowUp'?1:-1)}
 }
 canvas.onpointerdown=e=>{if(drag)return;stop();canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,tilt:s.tilt,turn:s.turn,id:e.pointerId}}
 canvas.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved&&Math.hypot(dx,dy)<4)return
  const limit=v=>Math.max(-90,Math.min(90,Math.round(v)))
  drag.moved=true;s.tilt=limit(drag.tilt+dy*.44);s.turn=limit(drag.turn+dx*.44);request()
 }
 canvas.onpointerup=e=>{
  if(drag?.id!==e.pointerId)return
  const moved=drag.moved;drag=null
  if(moved)return draw()
  const r=canvas.getBoundingClientRect();select((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)
 }
 canvas.onpointercancel=()=>{drag=null;draw()}
 dialog.showModal();draw()
}
