import {startLearning} from './learn/index.js'
import {portals,motionFor} from './learn/model.js'
import {cycles,createBodyCycle} from './learn/cycles.js'
import {flight,createCycle,tours} from './motion.js'
import {createMeasure} from './measure.js'
import {Engine,V,palette} from './engine.js'
import {defaults,prepare} from './data.js'
import glyphs from './icons.js'
import {createSearch} from './search/index.js'
const $=id=>document.getElementById(id),ic=name=>'<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphs[name]+'</svg>'
document.querySelectorAll('i[data-i]').forEach(i=>i.outerHTML=ic(i.dataset.i))
const bind=(id,fn)=>$(id).onclick=fn, pressed=(id,b)=>{$(id).classList.toggle('on',b);$(id).setAttribute('aria-pressed',b)}
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
const stage=$('stage'), engine=new Engine(stage),modal=$('modal'),detail=$('detail')
const compact=()=>innerWidth<=680, small=()=>innerWidth<=930||innerHeight<=620
const layers={}, keys=Object.keys(defaults)
let active='skeleton',selected,isolate=false,labels=true,spinning=false,tool='orbit',items=[],named={},byId={},catalog,ready=false
let toastId,pending=0,frame=0,dragging=false,tween,loaded=0,prior
let state={target:V(0,1.26,0),yaw:0,pitch:0,zoom:1,panX:0,panY:0}
let drawScale=1,showGrid=true
let tour=null,cycle=null,sweep=0,coast=0,dragTime=0,angularVelocity=0,manual=false
const reduced=matchMedia('(prefers-reduced-motion:reduce)')
const measure=createMeasure({engine,stage,toast,onStatus:t=>$('measureText').textContent=t})
const main=document.querySelector('main')
let study=null,previousAtlas,activated=false
function markStudy(page){
 pressed('atlas',!page)
 for(const mode of portals)pressed(mode+'Tab',mode===page)
 main.classList.toggle('learning',!!page)
 $('app').classList.toggle('studying',!!page)
}
function enterStudy(page,key){
 if(!activated||!portals.includes(page))return
 if(tour)endTour(false)
 resetTransient();mode('orbit');tween=null
 if(study){study.dispose();study=null}
 else previousAtlas=snapshot()
 markStudy(page)
 $('layers').classList.remove('show')
 openView(false)
 study=startLearning({mode:page,key,items,named,byId,engine,V,move,schedule,scaleBase,zoomBy,spin,ic,open:enterStudy,leave:leaveStudy,toast,refresh:sync,angle:()=>state})
 sync()
}
function leaveStudy(){
 if(!study)return
 study.dispose();study=null;markStudy(null)
 history.replaceState(null,'',location.pathname+location.search)
 move(previousAtlas);previousAtlas=null
 for(const k of keys)if(layers[k].on&&!engine.parts[k])ensure(k)
 sync()
}
function navigateReference([page,name]){
 if(page!=='structure'){enterStudy(page,name);return}
 leaveStudy()
 const item=Object.hasOwn(named,name)?named[name]:null
 if(!item){toast('Structure not available');return}
 choose(item,true)
 if(!isolate)$('isolate')?.click()
}
function route(){
 const [mode,key]=location.hash.slice(1).split('/')
 if(!portals.includes(mode)&&mode!=='structure')return null
 try{return [mode,decodeURIComponent(key||'')]}catch{return [mode,'']}
}
for(const page of portals)bind(page+'Tab',()=>enterStudy(page))
window.addEventListener('hashchange',()=>{
 if(!activated||!$('studio').hidden||!$('photoStudio').hidden)return
 if(location.hash==='#segments'){location.reload();return}
 if(location.hash==='#photo'){openPhoto();return}
 const dest=route()
 if(dest)navigateReference(dest)
 else if(!location.hash)leaveStudy()
})
const snapshot=()=>({...state,target:state.target.clone()})
const time=()=>performance.now()
function stopMeasure(){
 if(!measure.active)return
 measure.stop();$('measureBar').hidden=true;pressed('distance',false);stage.style.cursor=tool==='pan'?'move':'grab';schedule()
}
function startMeasure(){
 if(!ready)return
 stopCycle();stopSweep();spin(false)
 if(!isolate&&!layers[active].on)active=keys.find(k=>layers[k].on)||active
 if(!isolate&&!layers[active].on){toast('Show a body system first');return}
 measure.start(active,isolate)
 $('measureBar').hidden=false;pressed('distance',true)
 $('measureTitle').textContent=(isolate?selected.name:layers[active].name)+' · Model distance'
 stage.style.cursor='crosshair';schedule()
}
bind('distance',()=>measure.active?stopMeasure():startMeasure())
bind('endMeasure',stopMeasure);bind('resetMeasure',measure.reset)
function styleScene(look){
 engine.setLook(look);main.dataset.look=look
 for(let b of $('looks').children)b.setAttribute('aria-pressed',b.dataset.look===look)
 schedule()
}
for(let b of $('looks').children)b.onclick=()=>{styleScene(b.dataset.look);$('layers').classList.remove('show')}
function scanGlow(){
 if(reduced.matches)return
 $('sweep').getAnimations().forEach(a=>a.cancel())
 $('sweep').animate([{transform:'translateY(0)',opacity:0},{opacity:.8,offset:.17},{opacity:.5,offset:.7},{transform:'translateY('+engine.h+'px)',opacity:0}],{duration:1360,easing:'cubic-bezier(.28,.25,.35,.9)'})
}

function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastId);toastId=setTimeout(()=>$('toast').hidden=true,2500)}
function presets(){
 keys.forEach(k=>{let [name,on,alpha]=defaults[k];layers[k]={name,on,alpha}})
 active='skeleton'
}
presets()
$('dust').innerHTML=Array.from({length:120},(_,i)=>'<i style="left:'+((i*61.81)%100)+'%;top:'+((i*i*.52+i*37)%100)+'%;animation-delay:-'+(i%16)+'s"></i>').join('')
$('rings').innerHTML='<svg viewBox="0 0 600 600" stroke="#55cafa" fill="none"><g opacity=".37" stroke-width=".7"><circle cx="300" cy="300" r="286" stroke-dasharray="1 6"/><circle cx="300" cy="300" r="270"/><circle cx="300" cy="300" r="204" stroke-dasharray="98 22 3 5"/><circle cx="300" cy="300" r="198" stroke-dasharray="2 9"/></g>'+Array.from({length:120},(_,i)=>'<path transform="rotate('+i*3+' 300 300)" d="M300 30v'+(i%10===0?12:i%5===0?7:3)+'" opacity="'+(i%5===0?.72:.38)+'"/>').join('')+'</svg>'
function rows(){
 $('rows').innerHTML=keys.map(k=>'<div class="row" id="r'+k+'"><button id="a'+k+'"><img src="thumb/'+k+'.png" alt="">'+layers[k].name+'</button><button class="eye" id="e'+k+'"></button></div>').join('')
 for(let k of keys){
  bind('a'+k,()=>{if(!layers[k].on||isolate)toggle(k,true);else{active=k;refreshRows();if(measure.active)startMeasure()}})
  bind('e'+k,()=>toggle(k,!layers[k].on||isolate))
 }
 refreshRows()
}
function refreshRows(){
 for(let [k,l] of Object.entries(layers)){
  let visible=isolate?selected?.layer===k:l.on
  $('r'+k).className='row'+(visible?'':' off')+(active===k?' active':'')
  $('a'+k).setAttribute('aria-pressed',active===k)
  const eye=$('e'+k)
  eye.setAttribute('aria-pressed',visible)
  eye.title=(visible?'Hide ':'Show ')+l.name
  eye.setAttribute('aria-label',eye.title)
  eye.innerHTML=ic(visible?'Eye':'EyeOff')
 }
 const alpha=layers[active].alpha
 $('percent').textContent=alpha+'%';$('alpha').value=alpha;$('alpha').style.setProperty('--p',alpha+'%')
 $('alpha').setAttribute('aria-label',layers[active].name+' opacity')
}
async function ensure(k,detail){
 if(!ready)return
 pending++
 try{await engine.load(k,detail==='high'?false:undefined);loaded++}
 catch(e){console.error(e);layers[k].on=false;toast('Could not load '+layers[k].name+'. Tap its eye to retry.');refreshRows()}
 finally{pending--;sync();if(!pending)$('loader').hidden=true}
}
function sync(){
 if(!ready)return
 if(study){study.hideLoaded();schedule();return}
 engine.sync(layers,selected,isolate)
 updateImage()
 schedule()
}
function toggle(k,on){
 const measuring=measure.active
 if(isolate)back()
 layers[k].on=on;active=k
 if(on&&layers[k].alpha===0)layers[k].alpha=defaults[k][2]
 if(!on&&selected?.layer===k){selected=null;renderDetail()}
 if(on)ensure(k)
 refreshRows();sync()
 if(measuring){if(on)startMeasure();else stopMeasure()}
 if(!keys.some(k=>layers[k].on))toast('Select a system to display it')
}
$('alpha').oninput=e=>{
 if(isolate)back()
 let l=layers[active];l.alpha=+e.target.value
 if(!l.on&&l.alpha){l.on=true;ensure(active)}
 $('percent').value=l.alpha+'%';$('alpha').style.setProperty('--p',l.alpha+'%')
 sync()
}
$('alpha').onchange=()=>{if(!layers[active].alpha)toggle(active,false);refreshRows()}
bind('resetLayers',()=>{stopMeasure();if(isolate)back();presets();refreshRows();keys.filter(k=>layers[k].on).forEach(ensure);sync()})
bind('openLayers',()=>$('layers').classList.toggle('show'))
bind('hideLayers',()=>$('layers').classList.remove('show'))
rows()
function updateImage(){
 const output=detail.querySelector('.hero img'), g=engine.highlight?.geometry
 if(!selected||!g||engine.highlightId!==selected.id||!output||output.dataset.id===selected.id)return
 if(selected.thumb!==selected.layer||['Heart','Brain','Skin'].includes(selected.name))return
 output.dataset.id=selected.id
 const [base,rim]=palette[selected.layer]
 import('./miniature.js').then(({illustrate})=>{if(output.isConnected&&engine.highlight?.geometry===g)illustrate(g,{base,rim},output)})
}
function renderDetail(){
 detail.hidden=!selected
 if(!selected)return
 const s=selected
 detail.classList.remove('expanded')
 let sys=s.name==='Heart'?'Cardiovascular':s.system
 let dot=s.name==='Heart'?'#ff7467':palette[s.layer][0]
 detail.innerHTML='<div class="detailtop"><div class="eyebrow">'+ic('Scan')+'Structure</div><button aria-label="Close selection" id="dismiss">'+ic('X')+'</button></div><div class="hero"><img alt="" src="thumb/'+s.thumb+'.png"><div><h1 class="'+(s.name.length>12?'long':'')+'">'+s.name+'</h1><div class="subtitle" style="--dot:'+dot+'">'+sys+'</div></div></div>'+(s.description?'<p>'+s.description+'</p>':'')+'<div class="actions"><button id="isolate" aria-label="'+(isolate?'Restore systems':'Isolate structure')+'" class="'+(isolate?'on':'')+'">'+ic(isolate?'Layers':'ScanEye')+'<span>'+(isolate?'Restore':'Isolate')+'</span></button><button class="primary" id="focus" aria-label="Focus structure">'+ic('Crosshair')+'<span>Focus</span></button></div>'
 updateImage()
 if(motionFor(s)){
  const motion=document.createElement('button')
  motion.id='animatePart'
  motion.innerHTML=ic('Activity')+'<span>'+(cycle?'End motion':motionFor(s).button)+'</span>'
  motion.setAttribute('aria-label',motion.textContent)
  motion.title=motion.textContent
  motion.onclick=()=>cycle?stopCycle(true):beginCycle()
  detail.querySelector('.actions').append(motion)
 }
 if(['Brain','Skull'].includes(s.name)){
  const btn=document.createElement('button')
  btn.id='brainMRI';btn.innerHTML=ic('ScanLine')+'<span>Brain MRI</span>'
  btn.setAttribute('aria-label','Explore the reference brain MRI')
  btn.onclick=()=>$('mri').click()
  detail.querySelector('.actions').append(btn)
 }
 const action=detail.querySelector('#animatePart')
 if(action){
  const long=action.querySelector('span')
  long.className='fullName'
  action.insertAdjacentHTML('beforeend','<span class="shortName">'+(cycle?'End':'Animate')+'</span>')
 }
 const extra=document.createElement('button')
 extra.id='detailExpand';extra.innerHTML=ic('ChevronUp')
 extra.setAttribute('aria-expanded','false')
 extra.setAttribute('aria-label','Show more about '+s.name)
 const hero=detail.querySelector('.hero')
 if(['nerves','organs'].includes(s.layer)){
  const jump=document.createElement('button')
  jump.id='jumpStudy';jump.innerHTML=ic('BookOpen')+'Explore in '+(s.layer==='nerves'?'Brain':'Organs')
  jump.onclick=()=>enterStudy(s.layer==='nerves'?'brain':'organs',s.name)
  detail.append(jump)
 }
 if(s.description||$('jumpStudy')){
  detail.querySelector('.detailtop').prepend(extra)
  const expand=()=>{
   if(!compact())return
   const up=detail.classList.toggle('expanded')
   extra.setAttribute('aria-expanded',String(up))
   extra.setAttribute('aria-label',(up?'Show less about ':'Show more about ')+s.name)
  }
  extra.onclick=hero.onclick=expand
 }
 bind('dismiss',()=>{stopMeasure();if(isolate)back();selected=null;renderDetail();sync()})
 bind('isolate',()=>{
  stopMeasure()
  if(isolate){back();return}
  prior={...state,target:state.target.clone()}
  isolate=true;active=s.layer;refreshRows();renderDetail();sync();focus(s)
 })
 bind('focus',()=>focus(s))
}
function back(){if(location.hash.startsWith('#structure/')){history.replaceState(null,'',location.pathname+location.search);keys.filter(k=>layers[k].on&&!engine.parts[k]).forEach(ensure)}stopMeasure();stopCycle();if(engine.clip)cutaway(null);isolate=false;renderDetail();refreshRows();sync();if(prior)move(prior);prior=null}
function choose(s,go=false){
 if(!s)return
 if(isolate&&s===selected)return
 stopMeasure()
 if(isolate)back()
 selected=s;active=s.layer
 if(!layers[active].on||!layers[active].alpha)toggle(active,true)
 refreshRows();renderDetail();sync()
 if(go)focus(s)
}
function scaleBase(){
 const {w,h}=engine
 return Math.min(h/(compact()?1.09:.978),w*(small()?1.53:.87))
}
function focus(s){
 if(engine.clip)cutaway(null)
 const dims=s.max.map((v,i)=>v-s.min[i]),span=Math.max(...dims,.016)
 const usable=Math.min(engine.h*(compact()?.48:.62),engine.w*(small()?.68:.40))
 move({target:V(...s.center),panX:0,panY:compact()?-85:-8,zoom:clamp(usable/span/scaleBase(),.38,85)})
}
function move(newState,ms=680){
 spin(false);coast=0
 const start=time(),from=snapshot(),to={...from,...newState}
 const duration=reduced.matches?0:ms
 tween=now=>{
  const f=duration?clamp((now-start)/duration,0,1):1
  state=f>=1?to:flight(from,to,f)
  if(f===1)tween=null
 }
 schedule()
}
function home(){
 if(tour)endTour(false)
 stopMeasure();stopCycle();coast=0
 if(engine.clip)cutaway(null)
 if(isolate)back()
 move({target:V(0,compact()?1.205:1.26,0),yaw:0,pitch:0,zoom:1,panX:0,panY:0})
}
bind('home',home);bind('atlas',()=>{if(study){leaveStudy();return}home();$('layers').classList.remove('show')})
bind('fit',()=>{if(cycle)stopCycle();if(isolate)back();if(engine.clip)cutaway(null);move({target:V(0,.86,0),zoom:Math.min((engine.h-(compact()&&selected?168:98))/1.72,engine.w/.75)/scaleBase(),panX:0,panY:compact()&&selected?-64:-28,yaw:0,pitch:0})})
bind('zoom',()=>move({zoom:1,panX:0,panY:0}))
function zoomBy(factor,x=engine.w/2,y=engine.h/2){
 const z=clamp(state.zoom*factor,.15,study?450:85),r=z/state.zoom
 state.panX+=(x-engine.w/2-state.panX)*(1-r);state.panY+=(y-engine.h/2-state.panY)*(1-r)
 state.zoom=z;tween=null;schedule()
}
bind('more',()=>zoomBy(1.25));bind('less',()=>zoomBy(.8))
function mode(t){tool=t;pressed('orbit',t==='orbit');pressed('pan',t==='pan');stage.style.cursor=t==='pan'?'move':'grab'}
bind('pan',()=>mode('pan'));bind('orbit',()=>mode('orbit'))
bind('labels',()=>{labels=!labels;pressed('labels',labels);schedule()})
function spin(on){if(on)coast=0;spinning=on;pressed('spin',on);schedule()}
bind('spin',()=>{tween=null;spin(!spinning)})
const views={Front:[0,0],Back:[180,0],Left:[90,0],Right:[-90,0],Top:[0,89.99],Bottom:[0,-89.99]}
function openView(on){$('views').hidden=!on;$('view').setAttribute('aria-expanded',on)}
bind('view',()=>openView($('views').hidden))
for(const [label,[yaw,pitch]] of Object.entries(views)){
 let b=document.createElement('button');b.textContent=label
 b.onclick=()=>{move({yaw,pitch,panX:0,panY:0});openView(false)}
 $('views').append(b)
}
document.addEventListener('pointerdown',e=>{manual=true;if(!e.target.closest('#controls'))openView(false);if(!e.target.closest('#layers,#openLayers'))$('layers').classList.remove('show')})
let pointers=new Map(),click,dragStart
function pair(){
 const [a,b]=Array.from(pointers.values())
 return b?[(a[0]+b[0])/2,(a[1]+b[1])/2,Math.hypot(a[0]-b[0],a[1]-b[1])]:a
}
stage.onpointerdown=e=>{
 study?.pause();if(tour)pauseTour(true);coast=0;angularVelocity=0;dragTime=time();tween=null;spin(false);stage.setPointerCapture(e.pointerId)
 pointers.set(e.pointerId,[e.clientX,e.clientY]);dragStart=pair();click=pointers.size===1?dragStart:null
}
stage.onpointermove=e=>{
 if(!pointers.has(e.pointerId))return
 pointers.set(e.pointerId,[e.clientX,e.clientY])
 let now=pair(),dx=now[0]-dragStart[0],dy=now[1]-dragStart[1]
 if(click&&Math.hypot(now[0]-click[0],now[1]-click[1])<4)return
 click=null;dragging=true
 if(pointers.size>1||tool==='pan'||e.shiftKey||e.buttons===2){
  state.panX+=dx;state.panY+=dy
  if(now[2]&&dragStart[2])zoomBy(now[2]/dragStart[2],now[0],now[1]-stage.getBoundingClientRect().top)
 angularVelocity=0
 }else{
  const stamp=time(),dt=Math.max(12,stamp-dragTime)
  angularVelocity=.36*angularVelocity+.64*clamp(-dx*.42/dt,-.36,.36)
  dragTime=stamp
  state.yaw-=dx*.42;state.pitch=clamp(state.pitch+dy*.34,-89.99,89.99)
 }
 dragStart=now;schedule()
}
stage.onpointerup=stage.onpointercancel=e=>{
 pointers.delete(e.pointerId);dragStart=pair();dragging=pointers.size>0
 if(!dragging&&!click&&!tour&&!reduced.matches&&e.type==='pointerup'&&time()-dragTime<90)coast=angularVelocity
 if(e.type==='pointerup'&&click&&ready&&study){
  study.pick(e.clientX,e.clientY-stage.getBoundingClientRect().top)
 }else if(e.type==='pointerup'&&click&&ready&&!tour&&measure.active){
  measure.pick(e.clientX,e.clientY-stage.getBoundingClientRect().top)
 }else if(e.type==='pointerup'&&click&&ready&&!tour&&!isolate){
  let id=engine.pick(e.clientX,e.clientY-stage.getBoundingClientRect().top,active)
  if(id)choose(byId[id])
 }
 click=null;schedule()
}
stage.oncontextmenu=e=>e.preventDefault()
let wheelTimer,wheeling=false
stage.addEventListener('wheel',e=>{e.preventDefault();if(study&&!wheeling)study.pause();if(tour)pauseTour(true);coast=0;manual=true;wheeling=true;clearTimeout(wheelTimer);wheelTimer=setTimeout(()=>{wheeling=false;schedule()},130);zoomBy(Math.exp(-clamp(e.deltaY,-200,200)*.0018),e.clientX,e.clientY-stage.getBoundingClientRect().top)},{passive:false})
const landmarks=[
 ['Brain',1,-.04],['Left clavicle',1,-.055],['Right lung',-1,-.026],['Heart',1,-.012],['Liver',-1,.05],['Left kidney',1,.064],['Pelvis',-1,-.02],['Left femur',1,0],['Right tibia',-1,0]]
const anchors={Brain:[.034,1.652,.03],Heart:[.047,1.296,.065],Liver:[-.078,1.174,.059],Pelvis:[-.11,.97,-.02],'Left clavicle':[.111,1.412,.003],'Right lung':[-.103,1.313,.015]}
let pinHash=''
function pins(){
 const {w,h}=engine,phone=compact()
 const visible=labels&&!tour&&!measure.active&&!cycle&&!coast&&!engine.clip&&!spinning&&!dragging&&!tween
 if(!visible){$('pins').hidden=true;return}
 $('pins').hidden=false
 const list=selected?[[selected.name,selected.center[0]<-.02?-1:1,-.015],...landmarks.filter(a=>a[0]!==selected.name)]:landmarks
 const margin=small()?12:$('layers').offsetWidth+$('layers').offsetLeft+12
 const edge=detail.hidden||phone?null:{left:detail.offsetLeft-10,top:detail.offsetTop-24}
 let hash='',nodes=[],spots=[]
 for(let [name,side,off] of list){
  const obj=selected?.name===name?selected:named[name],is=obj===selected
  if(!obj||!layers[obj.layer].on||!engine.parts[obj.layer]||(!is&&(isolate||phone&&['Left clavicle','Left kidney','Pelvis'].includes(name))))continue
  let [x,y]=engine.project(V(...(anchors[name]||obj.center)))
  if(x<5||x>w-5||y<5||y>h-15)continue
  if(!is&&Math.abs(state.pitch)>65)continue
  if(Math.cos(state.yaw*Math.PI/180)<-.2)side*=-1
  const rawLabel=obj.short[0].toUpperCase()+obj.short.slice(1), label=rawLabel.length<22?rawLabel:rawLabel.slice(0,19)+'…'
  const width=label.length*(phone?7:8)+25
  let rx=w/2+side*Math.min(w*(phone?.278:.193),h*.356)
  if(side>0)rx=Math.min(w-width-(phone?11:small()?40:y>h-285?margin:95),Math.max(x+38,rx))
  else rx=Math.max(width+margin,Math.min(x-38,rx))
  let ry=y+off*drawScale
  if(is&&!landmarks.some(a=>a[0]===name))ry=y-22
  ry=clamp(ry,22,h-24)
  if((rx-x)*side<18||ry>h-(phone&&selected?160:68)||(!is&&spots.some(p=>Math.abs(p.ry-ry)<43&&p.side===side)))continue
  if(phone&&ry<64)ry=76
  if(phone&&side===1&&ry<65)rx=Math.min(rx,w-width-59)
  if(edge&&side>0&&ry>edge.top)rx=Math.min(rx,edge.left-width)
  if((rx-x)*side<14)continue
  spots.push({ry,side})
  const color=is?'#56edff':'#93cfdf',rad=is?5:3
  const d=Math.min(38,Math.abs(rx-x)*.45)
  const html='<svg class="leader '+(is?'selectedMark':'')+'" width="1" height="1"><path fill="none" stroke="'+color+'" opacity="'+(is?1:.76)+'" stroke-width="'+(is?1.7:1)+'" d="M'+x+' '+y+' L'+(x+side*d)+' '+ry+' H'+rx+'"/><circle fill="#0a2a38" stroke="'+color+'" stroke-width="1.3" cx="'+x+'" cy="'+y+'" r="'+(rad+3)+'"/><circle fill="'+color+'" cx="'+x+'" cy="'+y+'" r="'+rad+'"/></svg><button class="pin '+(side<0?'left ':'')+(is?'selected':'')+'" data-id="'+obj.id+'" style="left:'+rx+'px;top:'+ry+'px">'+label+'</button>'
  nodes.push(html)
 }
 hash=nodes.join('')
 if(hash!==pinHash){$('pins').innerHTML=hash;pinHash=hash}
}
$('pins').onclick=e=>{if(e.target.dataset.id)choose(byId[e.target.dataset.id])}
function axis(){
 if(!$('axis').clientWidth)return
 const axes=[[1,0,0,'L','#ff8085'],[0,1,0,'S','#60f5c1'],[0,0,1,'A','#57c9ff']]
 let content='<circle cx="48" cy="48" r="46" fill="#0a172482" stroke="#3d648550" stroke-dasharray="2 4"/>'
 for(let [x,y,z,t,c] of axes){
  let n=V(x,y,z).applyQuaternion(engine.camera.quaternion.clone().invert())
  let a=48+31*n.x,b=48-31*n.y
  content+='<path d="M'+(96-a)+' '+(96-b)+' L'+a+' '+b+'" stroke="'+c+'" opacity=".65"/><circle cx="'+a+'" cy="'+b+'" r="10" fill="#102638" stroke="'+c+'"/><text x="'+a+'" y="'+(b+4)+'" font-family="Mono" font-size="12" fill="'+c+'" text-anchor="middle">'+t+'</text>'
 }
 $('axis').firstElementChild.innerHTML=content
}
function schedule(){if(!frame&&ready)frame=requestAnimationFrame(render)}
let cutAxis='x',range=[-.335,.335],adjusting=false
function stopSweep(){
 sweep=0;$('scan').innerHTML=ic('Play');setAction('scan','Sweep cutaway')
}
bind('scan',()=>{
 if(sweep){stopSweep();schedule();return}
 stopMeasure()
 sweepPosition=+$('slice').value
 sweep=sweepPosition>800?-1:1
 $('scan').innerHTML=ic('Pause');setAction('scan','Pause sweep');schedule()
})
function cutaway(axis){
 stopSweep();if(cycle)stopCycle()
 $('section').hidden=!axis
 pressed('cut',!!axis)
 if(!axis){engine.section(null);adjusting=false;schedule();return}
 cutAxis=axis
 const i='xyz'.indexOf(axis)
 range=isolate?[selected.min[i],selected.max[i]]:[[-.335,.335],[0,1.72],[-.147,.147]][i]
 for(const a of 'xyz')pressed('p'+a,a===axis)
 const value=isolate?selected.center[i]:axis==='y'?clamp(state.target.y,0,1.72):0
 $('slice').value=1000*(value-range[0])/(range[1]-range[0])
 updateSection()
}
function updateSection(){
 let t=+$('slice').value/1000
 $('pos').textContent=Math.round(t*100)+'%'
 $('slice').style.setProperty('--p',100*t+'%')
 engine.section(cutAxis,range[0]+t*(range[1]-range[0]))
 schedule()
}
bind('cut',()=>cutaway(engine.clip?null:cutAxis))
bind('uncut',()=>cutaway(null))
for(const k of 'xyz')bind('p'+k,()=>cutaway(k))
$('slice').oninput=()=>{stopSweep();adjusting=true;updateSection()}
$('slice').onchange=$('slice').onblur=()=>{adjusting=false;schedule()}
let last=0, sweepPosition=0
function motionTick(now){
 const dt=Math.max(0,Math.min(160,now-last))
 if(study?.playing)study.tick(dt)
 if(coast){
  state.yaw+=coast*(1-Math.exp(-dt/165))*165;coast*=Math.exp(-dt/165)
  if(Math.abs(coast)<.005)coast=0
 }
 if(sweep){
  const v=sweepPosition+sweep*dt*.2
  if(v>=1000||v<=0)sweep*=-1
  sweepPosition=clamp(v,0,1000)
  $('slice').value=Math.round(sweepPosition);updateSection()
 }
 if(cycle&&cycle.playing){
  cycle.pos=(cycle.pos+dt*cycle.speed/cycle.period)%1
  pose(cycle.pos)
 }
 if(tour&&tour.playing){
  tour.elapsed+=dt
  const ratio=Math.min(1,tour.elapsed/8500)
  $('chapters').children[tour.index].style.setProperty('--done',ratio*100+'%')
  if(ratio>=1){
   if(tour.index+1<tour.data.steps.length)visit(tour.index+1)
   else{tour.ended=true;pauseTour(true)}
  }else if(!tween&&!reduced.matches)state.yaw+=dt*.003
 }
}

function render(now){
 frame=0
 motionTick(now)
 if(tween)tween(now)
 if(spinning)state.yaw+=Math.min(now-last,100)*.018
 last=now
 drawScale=scaleBase()*state.zoom
 engine.orient({...state,scale:drawScale})
 const animated=study?.playing||spinning||tween||coast||sweep||cycle?.playing||tour?.playing
 const busy=!!(dragging||wheeling||tween||coast||adjusting)
 const slow=study?.playing||spinning||sweep||cycle?.playing||tour?.playing&&!reduced.matches
 engine.draw(busy?true:slow?'motion':false)
 if(measure.active)measure.draw()
 if(study)study.project();else{pins();axis()}
 $('zoom').textContent=Math.round(state.zoom*100)+'%'
 const match=Object.entries(views).find(([k,[yaw,pitch]])=>Math.abs((state.yaw-yaw)%360)<.01&&Math.abs(state.pitch-pitch)<.01)
 $('view').querySelector('b').textContent=match?.[0]||'Free'
 if(animated)schedule()
}
new ResizeObserver(()=>{engine.resize();study?.resize();schedule()}).observe(stage)
function popup(title,html){
 study?.pause()
 if(tour)pauseTour(true);if(cycle)pauseCycle(true);stopSweep();spin(false)
 modal.innerHTML='<div class="topline"><h2>'+title+'</h2><button id="exit" aria-label="Close">'+ic('X')+'</button></div>'+html
 bind('exit',()=>modal.close());if(!modal.open)modal.showModal()
}
modal.onclick=e=>{if(e.target===modal&&(e.clientX<modal.offsetLeft||e.clientX>modal.offsetLeft+modal.offsetWidth||e.clientY<modal.offsetTop||e.clientY>modal.offsetTop+modal.offsetHeight))modal.close()}
function search(){
 if(study){study.focus();return}
 if(tour)endTour(false)
 popup('Search anatomy','<input type="search" id="query" maxlength="96" aria-label="Search structures" placeholder="Try heart, spine or left kidney" autocomplete="off"><div id="results"></div><div class="meta" id="engine"></div>')
 const input=$('query')
 function update(){
  const q=input.value.trim()
  const result=q?(catalog?.search(q,9)||items.filter(m=>m.name.toLowerCase().includes(q.toLowerCase())).slice(0,9)):['Heart','Brain','Skull','Left lung','Liver','Spine','Pelvis'].map(n=>named[n]).filter(Boolean)
  $('results').innerHTML=result.map(s=>'<button data-id="'+s.id+'"><img src="thumb/'+s.thumb+'.png" alt=""><b>'+s.name+'</b><small>'+s.system+'</small></button>').join('')||'<p>No matching structures</p>'
  $('engine').textContent=(catalog?.engine||'Local search')+' · '+items.length.toLocaleString('en')+' entries'
 }
 $('results').onclick=e=>{let b=e.target.closest('button');if(b){modal.close();choose(byId[b.dataset.id],true)}}
 input.oninput=update;input.onkeydown=e=>{if(e.key==='Enter')$('results').querySelector('button')?.click()};update();input.focus()
}
bind('search',search)
function info(){
 popup('About SOMA','<p>An educational anatomy explorer. Models represent a reference body. Some structures are partial, simplified or absent. The neural layer covers the brain and selected cranial nerves. Explore 93 brain parts and 103 organ selections. The 20 guided functions use illustrative colors, timing and motion. Highlighted landmarks do not measure activity. Measurements use the static reference mesh.</p><p>Imaging Studio opens a separate MNI brain atlas, selected CT and MR DICOM series, and NIfTI volumes. Use deidentified research data. Files stay in the browser. No clinical diagnosis or registration to the body.</p><p>BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0 International.</p><p><a href="models/CREDITS.txt" target="_blank">Model credits</a> · <a href="models/sources.json" target="_blank">Source mapping</a> · <a href="mri/credit.txt" target="_blank">MRI credits</a></p><p><a href="architecture.html" target="_blank">Architecture decisions and tests</a> · <a href="research.html" target="_blank">Benchmarks and research</a></p><div class="meta">Three.js · '+engine.backend+' · '+(catalog?.engine||'Local search')+'</div>')
}
bind('about',info)
bind('config',()=>{
 popup('Viewer settings','<label class="option">Geometry quality<select id="quality"><option value="auto">Auto</option><option value="high">High</option><option value="lite">Light</option></select></label><label class="option">Material lighting<input id="lightCheck" type="checkbox"></label>'+(engine.cpu?'':'<label class="option">Adaptive resolution in Auto<input id="adaptCheck" type="checkbox"></label>')+'<label class="option">Reference grid<input id="gridCheck" type="checkbox"></label><label class="option">Structure labels<input id="pinCheck" type="checkbox"></label><button class="option" id="savedMenu">Saved views '+ic('Bookmark')+'</button><button class="option" id="settingsAbout">Atlas info and credits '+ic('Info')+'</button><div class="meta">'+engine.backend+' · '+(catalog?.engine||'Local search')+'</div>')
 $('savedMenu').disabled=!ready
 $('lightCheck').checked=engine.studio
 $('lightCheck').onchange=e=>{engine.studio=e.target.checked;engine.setLook(engine.look);schedule()}
 if(!engine.cpu){
  $('adaptCheck').checked=engine.adaptive
  $('adaptCheck').onchange=e=>{engine.adaptive=e.target.checked;schedule()}
 }
 $('quality').value=engine.mode
 $('quality').onchange=e=>{stopCycle();stopMeasure();engine.mode=e.target.value;engine.resize();keys.filter(k=>layers[k].on).forEach(ensure);toast('Updating geometry')}
 $('gridCheck').checked=showGrid;$('gridCheck').onchange=e=>{$('grid').hidden=$('rings').hidden=!(showGrid=e.target.checked)}
 $('pinCheck').checked=labels;$('pinCheck').onchange=()=>$('labels').click()
 bind('settingsAbout',info);bind('savedMenu',showViews)
})
bind('full',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{toast('Full screen unavailable in this browser')}})
document.onfullscreenchange=()=>{$('full').innerHTML=ic(document.fullscreenElement?'Minimize':'Maximize')}
async function openImaging(initial='atlas'){
 study?.pause()
 if(tour)pauseTour(true);if(cycle)pauseCycle(true);stopSweep();coast=0
 spin(false)
 const {mountMRI}=await import('./mri/index.js')
 if(!$('studio').hidden)return
 $('studio').hidden=false;$('app').inert=true
 mountMRI($('studio'),()=>{$('studio').hidden=true;$('app').inert=false;$('mri').focus()
  if(['#imaging','#phantom'].includes(location.hash))history.replaceState(null,'',location.pathname+location.search)
  schedule()
 },initial)
}
bind('mri',()=>openImaging())
bind('phoneImaging',()=>openImaging())
let photoOpening=false
async function openPhoto(){
 if(photoOpening||!$('photoStudio').hidden||!$('studio').hidden)return
 photoOpening=true
 const old=location.hash==='#photo'?'':location.hash
 if(tour)pauseTour(true)
 if(cycle)pauseCycle(true)
 study?.pause();stopSweep();spin(false);coast=0;manual=true
 try{
  const {mountPhoto}=await import('./photo/index.js')
  if(!$('studio').hidden||modal.open)return
  $('app').inert=true
  history.replaceState(null,'',location.pathname+location.search+'#photo')
  mountPhoto($('photoStudio'),()=>{
   $('app').inert=false
   if(location.hash==='#photo')history.replaceState(null,'',location.pathname+location.search+old)
   $('photoTab').focus();schedule()
  })
 }catch{
  $('app').inert=false;$('photoStudio').hidden=true;toast('Unable to open Photo. Please reload and retry.')
 }finally{photoOpening=false}
}
bind('photoTab',openPhoto)
bind('mirrorTab',()=>location.assign('./mirror.html'))
function mobileActions(title,rows,tools=false){
 popup(title,'<div class="phoneActions">'+rows.map(([id,label,glyph])=>'<button data-do="'+id+'" '+($(id)?.disabled?'disabled':'')+'>'+ic(glyph)+'<span>'+label+'</span>'+($(id)?.classList.contains('on')?ic('Check'):'')+'</button>').join('')+'</div>')
 modal.querySelector('.phoneActions').onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  modal.close()
  const dest=b.dataset.do
  if(dest==='cameraViews'){
   mobileActions('View from',Object.keys(views).map(name=>['angle'+name,name,'Box']))
  }else if(dest.startsWith('angle')){
   const [yaw,pitch]=views[dest.slice(5)];move({yaw,pitch,panX:0,panY:0})
  }else{
   if(study&&['saves','config'].includes(dest))leaveStudy()
   $(dest)?.click()
  }
 }
}
bind('phoneTools',()=>mobileActions('View tools',[
 ['fit','Full body','Maximize2'],['home','Reset view','RotateCcw'],
 ['orbit','Rotate','Orbit'],['pan','Pan','Hand'],['more','Zoom in','Plus'],['less','Zoom out','Minus'],
 ['labels','Labels','Tags'],['cameraViews','View from','Box'],['cut','Cutaway','SquareStack'],['distance','Measure','Ruler'],['spin','Auto rotate','Rotate3D'],['saves','Save view','Bookmark']
]))
bind('phoneMenu',()=>mobileActions('Explore SOMA',[
 ['mirrorTab','Body Mirror','ScanHeart'],['tours','Guided tours','CirclePlay'],['photoTab','Photo overlay','ScanFace'],
 ['mri','CT and MRI','ScanLine'],['about','About SOMA','Info'],
 ...(!study?[['saves','Saved views','Bookmark'],['config','Settings','Settings2']]:[])
]))

document.addEventListener('keydown',e=>{
 if(!$('studio').hidden||!$('photoStudio').hidden||modal.open)return
 manual=true
 if(study){study.keydown(e);return}
 if(tour){
  if(e.key==='Escape')endTour()
  if(e.key==='ArrowLeft')$('prev').click()
  if(e.key==='ArrowRight')$('next').click()
  if(e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();$('playTour').click()}
  return
 }
 if(e.key==='Escape'&&measure.active){stopMeasure();return}
 if(e.key==='Escape'&&cycle){stopCycle(true);return}
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'||e.key==='/'){e.preventDefault();search()}
 if(e.key==='Escape'){if(engine.clip){cutaway(null);return}openView(false);$('layers').classList.remove('show');if(isolate)back();else if(selected)$('dismiss').click()}
 if(e.key==='+'||e.key==='=')zoomBy(1.2)
 if(e.key==='-')zoomBy(1/1.2)
 if(e.key==='0')home()
 if(e.target.tagName!=='INPUT'&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){state.yaw+=e.key==='ArrowLeft'?10:-10;schedule()}
})
document.addEventListener('visibilitychange',()=>{if(document.hidden){engine.probe.stop();study?.pause();spin(false);stopSweep();if(tour)pauseTour(true);if(cycle)pauseCycle(true)}})
mode('orbit');pressed('labels',true);pressed('spin',false);pressed('cut',false)
document.querySelectorAll('button[aria-label]').forEach(b=>b.title=b.getAttribute('aria-label'))
function setAction(id,label){
 const b=$(id)
 b.title=label;b.setAttribute('aria-label',label)
}
async function boot(){
 const [raw]=await Promise.all([fetch('./models/index.json').then(r=>r.json()),engine.init(new URLSearchParams(location.search).get('renderer'))])
 stage.dataset.renderer=engine.cpu?'cpu':'gpu'
 $('backend').textContent=engine.backend
 $('count').textContent=raw.length.toLocaleString('en')+' structures'
 items=prepare(raw);named=Object.fromEntries(items.map(i=>[i.name,i]));byId=Object.fromEntries(items.map(i=>[i.id,i]))
 if(compact())state.target.y=1.205
 selected=named.Heart;renderDetail()
 ready=true
 const target=route()
 const directPart=target?.[0]==='structure'&&Object.hasOwn(named,target[1])?named[target[1]]:null
 const initial=directPart?[directPart.layer]:target&&target[0]!=='structure'?['nerves','organs']:keys.filter(k=>layers[k].on)
 const meter=$('loader').querySelector('progress');meter.max=initial.length;meter.value=0
 $('loader').querySelector('span').textContent='Loading body systems'
 createSearch(items).then(s=>catalog=s)
 await Promise.all(initial.map(async k=>{await ensure(k,route()?.[0]==='brain'&&k==='nerves'&&engine.mode==='auto'&&navigator.deviceMemory!==1&&!navigator.connection?.saveData?'high':null);meter.value=loaded}))
 if(!loaded)throw Error('No anatomy loaded')
 activated=true
 for(const page of portals)$(page+'Tab').disabled=false
 $('tours').disabled=$('saves').disabled=false
 const dest=route()
 if(dest){navigateReference(dest);return}
 keys.filter(k=>layers[k].on&&!engine.parts[k]&&!initial.includes(k)).forEach(ensure)
 if(!manual&&!reduced.matches&&$('studio').hidden){
  const target=snapshot()
  state.yaw=-13;state.pitch=4;state.zoom=.86
  move(target,1240);scanGlow()
 }
}
function startAtlas(){
 boot().catch(e=>{console.error(e);$('loader').hidden=false;$('loader').innerHTML='Unable to load atlas<button onclick="location.reload()">Retry</button>'})
}
startAtlas()

// Keep motion on an isolated copy. Returning to the atlas restores every vertex.
function pose(t){
 cycle.pos=t
 const phases=cycles[cycle.part.name]?.phases
 $('cycleBar').querySelector('small').textContent=phases?phases[Math.min(phases.length-1,Math.floor(t*phases.length))]:'Illustrative motion'
 cycle.model.update(t)
 $('phase').value=Math.round(t*1000)
 $('phase').style.setProperty('--p',t*100+'%')
}
function pauseCycle(pause){
 cycle.playing=!pause
 $('playCycle').innerHTML=ic(pause?'Play':'Pause')
 setAction('playCycle',pause?'Play motion':'Pause motion')
 schedule()
}
function beginCycle(){
 if(!selected||!engine.highlight||engine.highlightId!==selected.id){toast('Wait for this system to load');return}
 stopMeasure();spin(false);coast=0
 if(engine.clip)cutaway(null)
 const wasSolo=isolate
 if(!wasSolo)$('isolate').click()
 const motion=motionFor(selected)
 const model=cycles[selected.name]?createBodyCycle:createCycle
 cycle={model:model(engine.highlight,selected),part:selected,playing:true,pos:0,speed:1,period:motion.period,wasSolo}
 $('cycleBar').hidden=false
 $('cycleName').textContent=motion.name
 $('speed').textContent='1×'
 pauseCycle(false);renderDetail();pose(0)
}
function stopCycle(restore=false){
 if(!cycle)return
 const original=cycle.wasSolo
 cycle.model.restore();cycle=null;$('cycleBar').hidden=true
 if(restore&&!original&&isolate)back()
 else{renderDetail();schedule()}
}
bind('endCycle',()=>stopCycle(true))
bind('playCycle',()=>pauseCycle(cycle.playing))
bind('speed',()=>{cycle.speed=cycle.speed===1?.5:cycle.speed===.5?.25:1;$('speed').textContent=cycle.speed+'×'})
$('phase').oninput=e=>{pauseCycle(true);pose(+e.target.value/1000);schedule()}

// Save only atlas controls and a camera pose, never volume data or file names.
const viewKey='soma.views.2'
function captureView(){
 return {selected:selected?.id||null,active,isolate,labels,look:engine.look,
  camera:{...state,panX:state.panX/engine.w,panY:state.panY/engine.h,target:state.target.toArray()},
  layers:keys.map(k=>[layers[k].on,layers[k].alpha]),
  cut:engine.clip?[cutAxis,+$('slice').value]:null}
}
function valid(v){
 const c=v?.camera
 return !!(c&&Array.isArray(c.target)&&c.target.length===3&&[...c.target,c.zoom,c.yaw,c.pitch,c.panX,c.panY].every(Number.isFinite)&&c.zoom>=.1&&c.zoom<=86&&
  ['atlas','xray','natural'].includes(v.look)&&keys.includes(v.active)&&(!v.selected||Object.hasOwn(byId,v.selected))&&
  (!v.isolate||v.selected)&&Array.isArray(v.layers)&&v.layers.length===keys.length&&v.layers.every(l=>Array.isArray(l)&&typeof l[0]==='boolean'&&Number.isFinite(l[1])&&l[1]>=0&&l[1]<=100)&&
  (!v.cut||Array.isArray(v.cut)&&['x','y','z'].includes(v.cut[0])&&Number.isFinite(v.cut[1])))
}
function resetTransient(){
 stopMeasure();stopCycle();spin(false);coast=0
 if(engine.clip)cutaway(null)
}
function recall(view){
 resetTransient()
 selected=byId[view.selected]||null;isolate=view.isolate;active=view.active
 labels=!!view.labels;pressed('labels',labels)
 prior=isolate?{yaw:0,pitch:0,zoom:1,target:V(0,compact()?1.205:1.26,0),panX:0,panY:0}:null
 keys.forEach((k,i)=>{[layers[k].on,layers[k].alpha]=view.layers[i];if(layers[k].on)ensure(k)})
 const c=view.camera
 styleScene(view.look);refreshRows();renderDetail();sync()
 move({...c,target:V(...c.target),panX:c.panX*engine.w,panY:c.panY*engine.h})
 if(view.cut){cutaway(view.cut[0]);$('slice').value=view.cut[1];updateSection()}
}
let saved=[],sessionOnly=false
function saveList(){
 try{localStorage.setItem(viewKey,JSON.stringify(saved));return true}
 catch{sessionOnly=true;toast('Storage is unavailable. Views will last only for this session.');return false}
}
function showViews(){
 if(tour)endTour(false)
 if(!sessionOnly)try{let data=JSON.parse(localStorage.getItem(viewKey)||'[]');if(Array.isArray(data))saved=data.filter(valid).slice(0,12)}catch{}
 popup('Saved views','<p>Save the camera, visible systems and cutaway in this browser.</p><button id="addView" class="bright">'+ic('BookmarkPlus')+'Save current view</button><div id="library"></div>')
 function build(){
  $('addView').disabled=saved.length>=12
  $('addView').lastChild.textContent=saved.length>=12?'12 views saved. Remove one to add another.':'Save current view'
  $('library').innerHTML=saved.map((v,i)=>{
   const obj=byId[v.selected]
   return '<div class="saved"><button data-open="'+i+'"><img alt="" src="thumb/'+(obj?.thumb||v.active)+'.png"><div><b>'+(obj?.name||defaults[v.active][0])+'</b><small>'+({atlas:'Atlas',natural:'Natural',xray:'X ray'}[v.look])+' · '+Math.round(v.camera.zoom*100)+'%'+(v.cut?' · Cutaway':'')+(v.isolate?' · Isolated':'')+'</small></div></button><button aria-label="Remove view '+(i+1)+'" data-remove="'+i+'">'+ic('Trash2')+'</button></div>'
  }).join('')
 }
 bind('addView',()=>{saved.unshift(captureView());saveList();build()})
 $('library').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  if(btn.dataset.open!==undefined){modal.close();recall(saved[+btn.dataset.open])}
  else{saved.splice(+btn.dataset.remove,1);saveList();build()}
 }
 build()
}
bind('saves',showViews)

function tourMenu(){
 leaveStudy()
 if(tour){endTour();return}
 popup('Guided tours','<p>Choose a route. Pause anytime to rotate the model or explore a structure.</p><div id="routes">'+tours.map((t,i)=>'<button data-route="'+i+'"><img alt="" src="thumb/'+['chest','head','abdomen'][i]+'.png"><div><b>'+t.title+'</b><small>'+t.summary+'</small></div>'+ic('CirclePlay')+'</button>').join('')+'</div>')
 $('routes').onclick=e=>{let b=e.target.closest('button');if(!b)return;modal.close();beginTour(+b.dataset.route)}
}
bind('tours',tourMenu)
function beginTour(index){
 const memory=captureView(),prev=prior
 resetTransient();openView(false)
 isolate=false;prior=null;tween=null
 tour={data:tours[index],index:0,elapsed:0,playing:!reduced.matches,ended:false,memory,prev}
 main.classList.add('touring');$('journey').hidden=false
 $('tourName').textContent=tour.data.title
 $('chapters').innerHTML=tour.data.steps.map((s,i)=>'<button title="'+s[0]+'" data-step="'+i+'" aria-label="Visit '+s[0]+'"><span></span></button>').join('')
 pressed('atlas',false);pressed('tours',true)
 visit(0)
}
function pauseTour(pause){
 tour.playing=!pause
 $('playTour').innerHTML=ic(tour.ended?'RotateCcw':pause?'Play':'Pause')
 setAction('playTour',tour.ended?'Replay tour':pause?'Play tour':'Pause tour')
 schedule()
}
function visit(i){
 if(i<0||i>=tour.data.steps.length)return
 tour.index=i;tour.elapsed=0;tour.ended=false
 const [name,angle,elevation,copy]=tour.data.steps[i]
 selected=named[name];active=selected.layer
 const opacity={skeleton:32,organs:25,veins:14,arteries:16,nerves:22,skin:9,muscles:0}
 for(let k of keys){
  layers[k].alpha=k===active?82:opacity[k];layers[k].on=!!layers[k].alpha
  if(layers[k].on&&!engine.parts[k])ensure(k)
 }
 $('topic').textContent=name
 $('narrative').textContent=copy
 $('tourIndex').textContent=(i+1)+' / '+tour.data.steps.length
 $('prev').disabled=i===0;$('next').disabled=i===tour.data.steps.length-1
 Array.from($('chapters').children).forEach((b,j)=>{b.style.setProperty('--done',j<i?'100%':'0%');b.setAttribute('aria-current',j===i?'step':'false')})
 pauseTour(!tour.playing)
 refreshRows();renderDetail();sync()
 const span=Math.max(.065,...selected.max.map((n,j)=>n-selected.min[j]))
 const standard=Math.min(engine.w*(compact()?.68:.41),engine.h*(compact()?.42:.50))
 const zoom=clamp(standard/span/scaleBase(),.46,7)
 move({target:V(...selected.center),panX:innerHeight<501&&!compact()?-135:0,panY:innerHeight<501&&!compact()?0:compact()?-100:-84,yaw:angle,pitch:elevation,zoom},1300)
}
function endTour(restore=true){
 const {memory,prev}=tour
 tour=null;tween=null;main.classList.remove('touring');$('journey').hidden=true
 pressed('atlas',true);pressed('tours',false)
 if(restore){recall(memory);prior=prev}
 else{
  const here=selected
  keys.forEach((k,i)=>{[layers[k].on,layers[k].alpha]=memory.layers[i]})
  layers[here.layer].on=true
  if(!layers[here.layer].alpha)layers[here.layer].alpha=80
  choose(here,true)
 }
}
bind('endTour',()=>endTour())
bind('inspect',()=>endTour(false))
bind('prev',()=>visit(tour.index-1));bind('next',()=>visit(tour.index+1))
bind('playTour',()=>{if(tour.ended){tour.playing=true;visit(0)}else pauseTour(tour.playing)})
$('chapters').onclick=e=>{const b=e.target.closest('button');if(b)visit(+b.dataset.step)}
