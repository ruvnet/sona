import {learningScene} from './scene.js'
import {paths} from './paths.js'
import {cycles,createBodyCycle} from './cycles.js'
import {createCycle} from '../motion.js'
import {catalog,parentOf,fact,source,family,help,neural,eye,color,surface,motionFor,span,entryList} from './model.js'

const titles={brain:'Brain atlas',organs:'Organ atlas',functions:'Functions'}
const symbols={brain:'Brain',organs:'Heart',functions:'Activity'}
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const num=n=>String(n).padStart(2,'0')
const stepsMs=8700

export function startLearning({mode,key,items,named,byId,engine,V,move,schedule,scaleBase,zoomBy,spin,ic,open,leave,toast,refresh,angle}){
 const root=document.getElementById('learn'),scene=learningScene(engine)
 const el=id=>root.querySelector('#'+id)
 const guide=mode==='functions',brain=mode==='brain'
 const list=catalog(mode,items)
 const group=row=>guide?row.kind==='brain'?'Brain and senses':'Body systems':family(row)
 const title=row=>guide?row.title:row.name
 const action=(op,label,icon,cl='')=>`<button class="${cl}" data-op="${op}" title="${esc(label)}" aria-label="${esc(label)}">${ic(icon)}</button>`
 const button=(op,label,icon,cl='')=>`<button class="${cl}" data-op="${op}">${ic(icon)}${esc(label)}</button>`
 const ref=r=>r?`<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${ic('BookOpen')}${esc(r.label)}${ic('ArrowUpRight')}</a>`:''
 const familyNames=[...new Set(list.map(group))].sort()
 let stageMotion=null
 let record=list.find(m=>guide?m.id===key:m.name===key)||list[0],m,path,index=0,deep=false,isolated=false,elapsed=0,running=false,rotation=false,loop,phase=0,dead=false,request=0,frameBox
 root.hidden=false
 root.innerHTML=`
 <button class="panel" id="browse" aria-expanded="false" aria-controls="studyLibrary" data-op="browse">${ic(symbols[mode])}<b>${titles[mode]}</b><span>${list.length}</span>${ic('ChevronDown')}</button>
 <div id="studyShade" aria-hidden="true"></div>
 <aside class="panel" id="studyLibrary" aria-label="Browse and filter">
  <div class="libheader"><h2>${ic(symbols[mode])}${titles[mode]}</h2>${action('closeList','Close list','X')}</div>
  <div class="subhead">${brain?'93 brain parts · Connected structures':guide?'9 brain and 11 body journeys':'95 parts · 8 whole organs'}</div>
  <label class="filter">${ic('Search')}<input id="lookUp" type="search" placeholder="${brain?'Try memory or thalamus':guide?'Find a function':'Try kidney or blood'}" autocomplete="off" aria-label="Filter ${titles[mode].toLowerCase()}" maxlength="90"></label>
  <label class="filter"><select id="familySelect" aria-label="Category"><option value="">All ${guide?'functions':brain?'regions':'systems'}</option>${familyNames.map(g=>`<option>${esc(g)}</option>`).join('')}</select>${ic('ChevronDown')}</label>
  <div id="libcount" role="status"></div>
  <div id="libitems"></div>
 </aside>
 <div id="learnSpace">
  <div class="learnCap"><i></i><span id="readout"></span></div>
  <div id="beacon"></div>
  <div class="panel" id="learnTools">
   ${action('out','Zoom out','Minus')}${action('in','Zoom in','Plus')}<u></u>${action('reset','Reset view','RotateCcw')}${action('rotate','Auto rotate','Rotate3D')}
   ${brain?'':action('solo','Isolate selection','ScanEye')}
   ${brain?button('deep','Deep view','Layers'):''}
  </div>
 </div>
 <section class="panel" id="explainer" aria-label="Details">
  <button id="studyGrip" data-op="sheet" aria-controls="studyCopy">
   <span id="gripLabel"><span id="studyTopic"></span><b id="studyName"></b></span>
   ${ic('ChevronUp')}
  </button>
  <div id="studyCopy"></div>
 </section>`
 const search=el('lookUp'),select=el('familySelect'),results=el('libitems'),detail=el('studyCopy'),box=el('learnSpace')
 const dock=el('explainer'),grip=el('studyGrip'),browse=el('browse'),bar=el('learnTools')
 const phone=matchMedia('(max-width:690px) and (min-height:481px),(max-width:579px)')
 const compact=matchMedia('(max-width:910px),(max-height:540px)')
 const reduce=matchMedia('(prefers-reduced-motion:reduce)')
 let level=1,drag,skipTap=false,slide=[],resizeJob=0
 // All measurements are relative to the workspace, excluding navigation and safe areas.
 function stops(){
  const h=Math.max(0,root.clientHeight-22)
  const high=Math.max(64,Math.min(h-172,Math.round(.69*h)))
  const preferred=Math.round(h*(guide?0.41:0.37))
  const normal=Math.min(high,Math.max(166,Math.min(300,preferred)))
  return [64,normal,high]
 }
 function setLevel(next){
  level=next
  const small=phone.matches
  root.dataset.level=level
  root.style.setProperty('--study-h',stops()[level]+'px')
  detail.inert=small&&!level
  grip.setAttribute('aria-expanded',String(level>0))
  const label=['Show details','Expand details','Collapse details'][level]
  grip.setAttribute('aria-label',label+' · '+el('studyName').textContent+' · '+el('studyTopic').textContent)
 }
 function stopSlide(){
  for(const a of slide)a.cancel()
  slide=[]
  cancelAnimationFrame(resizeJob)
 }
 function snap(next){
  const old=dock.getBoundingClientRect().height
  stopSlide();setLevel(next)
  const target=dock.getBoundingClientRect().height
  const time=reduce.matches?0:240
  if(time&&Math.abs(old-target)>1&&dock.animate){
   const timing={duration:time,easing:'cubic-bezier(.45,0,.25,1)'}
   slide=[dock.animate([{height:old+'px'},{height:target+'px'}],timing),
          bar.animate([{translate:'0 '+(target-old)+'px'},{translate:'0 0'}],timing)]
  }
  frame(true,time)
 }
 grip.onpointerdown=e=>{
  if(!phone.matches||!e.isPrimary||e.button!==0)return
  stopSlide();skipTap=false
  grip.setPointerCapture(e.pointerId)
  drag={id:e.pointerId,y:e.clientY,h:dock.offsetHeight}
 }
 grip.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return
  const dy=drag.y-e.clientY
  if(!skipTap&&Math.abs(dy)<7)return
  skipTap=true
  const heights=stops()
  root.style.setProperty('--study-h',Math.min(heights[2],Math.max(heights[0],drag.h+dy))+'px')
  cancelAnimationFrame(resizeJob)
  resizeJob=requestAnimationFrame(()=>frame(true,0))
 }
 grip.onpointerup=grip.onpointercancel=e=>{
  if(drag?.id!==e.pointerId)return
  const dy=drag.y-e.clientY
  drag=null
  if(!skipTap)return
  const heights=stops(),h=dock.offsetHeight
  let next=heights.reduce((i,k,j)=>Math.abs(k-h)<Math.abs(heights[i]-h)?j:i,level)
  if(next===level&&Math.abs(dy)>27)next=Math.max(0,Math.min(2,level+Math.sign(dy)))
  snap(e.type==='pointercancel'?level:next)
 }
 function listSize(){
  if(!root.classList.contains('listing'))return
  const viewport=window.visualViewport
  const space=viewport?Math.min(root.clientHeight,viewport.height+viewport.offsetTop-root.getBoundingClientRect().top):root.clientHeight
  root.style.setProperty('--list-h',Math.max(132,Math.floor(space)-16)+'px')
  root.classList.toggle('tightList',space<400)
 }
 function listing(on){
  const was=root.classList.contains('listing')
  if(on)pause()
  root.classList.toggle('listing',on)
  browse.setAttribute('aria-expanded',String(on))
  const blocked=on&&compact.matches
  dock.inert=box.inert=blocked
  if(blocked){
   listSize()
   const active=results.querySelector('[aria-pressed=true]')
   if(active&&(active.offsetTop<results.scrollTop||active.offsetTop+active.offsetHeight>results.scrollTop+results.clientHeight))results.scrollTop=Math.max(0,active.offsetTop-40)
   el('studyLibrary').querySelector('[data-op=closeList]').focus({preventScroll:true})
  }else if(was&&compact.matches)browse.focus({preventScroll:true})
 }
 el('studyShade').onclick=()=>listing(false)
 window.visualViewport?.addEventListener('resize',listSize)
 const searchText=list.map(row=>[title(row),group(row),guide?[row.summary,...row.steps.flat()].join(' '):[fact(row)?.role,fact(row)?.detail,parentOf.get(row.id)].join(' ')].join(' ').toLowerCase())
 function filter(){
  const terms=search.value.toLowerCase().trim().split(/\s+/)
  const ids=list.map((row,i)=>i).filter(i=>(!select.value||group(list[i])===select.value)&&terms.every(t=>searchText[i].includes(t)))
  el('libcount').textContent=ids.length+' '+(guide?'journeys':'selections')
  results.innerHTML=ids.map(i=>{
   const r=list[i],label=title(r)
   return `<button data-row="${i}" aria-pressed="${record===r}">${guide?ic(r.kind==='brain'?'Brain':'Heart'):`<i style="background:${color(r)}"></i>`}<span>${esc(label)}${guide?`<small>${r.steps.length} stages · ${esc(r.summary)}</small>`:''}</span>${guide?ic('CirclePlay'):ic('ChevronRight')}</button>`
  }).join('')||'<p>No matches. Try a shorter term or another category.</p>'
  results.scrollTop=0
 }
 search.oninput=select.onchange=filter
 search.onkeydown=e=>{if(e.key==='Enter')results.querySelector('button')?.click()}
 function syncList(){
  let row=results.querySelector('[data-row="'+list.indexOf(record)+'"]')
  if(!row){search.value=select.value='';filter();row=results.querySelector('[aria-pressed="true"]')}
  results.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false')
  row?.setAttribute('aria-pressed','true')
  if(row&&(row.offsetTop<results.scrollTop||row.offsetTop+row.offsetHeight>results.scrollTop+results.clientHeight))results.scrollTop=Math.max(0,row.offsetTop-55)
  listing(false)
 }
 function links(){
  const direct=paths.filter(p=>p.steps.some(s=>s[0]===m.name))
  const related=paths.filter(p=>!direct.includes(p)&&p.steps.some(s=>parentOf.get(named[s[0]]?.id)===m.name))
  return [...direct,...related].slice(0,4)
 }
 function info(){
  const parent=parentOf.get(m.id),f=fact(m),motion=motionFor(m)
  const children=m.ids?.map(id=>byId[id])||[]
  const journeys=links()
  const picks=journeys.length?journeys:paths.filter(p=>p.kind===(brain?'brain':'body')).slice(0,2)
  return `<div class="topic">${ic('Scan')}${esc(family(m))}</div>
  <h2 aria-live="polite">${esc(m.name)}</h2>
  <div class="learnActions">${button('solo',isolated?'Show context':'Isolate',isolated?'Layers':'ScanEye','on')}${motion?button('motion',loop?'End motion':motion.button,'Activity','motionCtl'):''}</div>
  ${loop?`<div class="loopBox"><div>${action('play','Pause animation','Pause')}<input aria-label="Cycle position" type="range" id="loopTime" min="0" max="1000" value="0"></div><b id="cycleStep"></b><p>${esc(motion.caption)} Illustrative motion.</p></div>`:''}
  <p class="role">${esc(f.role)}</p><p>${esc(f.detail)}</p>
  ${ref(source(m))}
  ${children.length?`<div class="rule">${children.length} parts</div><div class="parts">${children.map(c=>`<button data-part="${c.id}">${esc(c.name)}</button>`).join('')}</div>`:''}
  ${parent?`<button class="backGroup" data-part="${named[parent].id}">${ic('Layers')}Whole ${esc(parent.toLowerCase())}${ic('ChevronRight')}</button>`:''}
  <div class="rule">${journeys.length?'Related functions':'Explore functions'}</div>
  ${picks.map(p=>`<button class="follow" data-path="${p.id}">${ic('CirclePlay')}${esc(p.title)}${ic('ChevronRight')}</button>`).join('')}`
 }
 function chapter(){
  const [_,label,explanation]=path.steps[index],target=neural(m)?'brain':m.layer==='organs'?'organs':''
  return `<div class="topic">${ic('Activity')}Stage ${index+1} of ${path.steps.length}</div>
   <h2>${esc(path.title)}</h2>
   <div id="chapterButtons">${path.steps.map((s,i)=>`<button data-step="${i}" class="${i===index?'now':i<index?'past':''}" aria-label="Stage ${i+1} · ${esc(s[1])}" title="${esc(s[1])}"></button>`).join('')}</div>
   <div class="transport">${action('prev','Previous stage','ChevronLeft')}${button('play',running?'Pause':index===path.steps.length-1&&elapsed>=stepsMs?'Replay':'Play',running?'Pause':'Play','on')}${action('next','Next stage','ChevronRight')}</div>
   <div class="chapterText" aria-live="polite"><h3>${esc(label)}</h3><b>${esc(m.name)}</b><p>${esc(explanation)}</p></div>
   ${target?button('inspect','Explore structure','Focus','backGroup'):''}
   ${ref(help(path))}
   <div class="rule">Jump to a stage</div>
   <div class="stops">${path.steps.map(([n,s],i)=>`<button data-step="${i}" aria-pressed="${index===i}"><small>${num(i+1)}</small>${esc(s)}</button>`).join('')}</div>
   <small class="disclosure">Highlights show selected landmarks. Timing and colors are illustrative.</small>`
 }
 function panel(){
  detail.innerHTML=guide?chapter():info()
  detail.scrollTop=dock.scrollTop=0
  el('studyTopic').textContent=guide?'Stage '+(index+1)+' of '+path.steps.length+' · '+m.name:family(m)
  el('studyName').textContent=guide?path.title:m.name
  setLevel(level)
  if(guide)grip.style.setProperty('--read',100*index/path.steps.length+'%')
  if(guide){
   detail.querySelector('[data-op=prev]').disabled=index===0
   detail.querySelector('[data-op=next]').disabled=index===path.steps.length-1
  }
  if(loop){
   el('loopTime').oninput=e=>{pause();pose(+e.target.value/1000);schedule()}
   pose(phase)
  }
  el('readout').textContent=guide?num(index+1)+' / '+num(path.steps.length)+'   ·   '+m.name:isolated?'Isolated   ·   '+m.name:brain?deep?'Deep structures':'Brain and pathways':parentOf.get(m.id)||'Organ systems'
  box.querySelector('[data-op=deep]')?.setAttribute('aria-pressed',String(deep))
  box.querySelector('[data-op=solo]')?.setAttribute('aria-pressed',String(isolated))
  stateLabels()
 }
 function stateLabels(){
  const play=detail.querySelector('[data-op=play]')
  if(play){
   const word=running?'Pause':guide&&elapsed>=stepsMs?'Replay':'Play'
   play.innerHTML=ic(running?'Pause':'Play')+(guide?word:'')
   play.setAttribute('aria-label',word+(guide?' journey':' animation'));play.title=play.getAttribute('aria-label')
  }
  box.querySelector('[data-op=rotate]').setAttribute('aria-pressed',String(rotation))
 }
 function pause(){running=false;rotation=false;spin(false);stateLabels()}
 function frame(keep=false,duration=740){
  if(!m||dead||!box.isConnected)return
  if(rotation){rotation=false;stateLabels()}
  const r=box.getBoundingClientRect(),s=engine.el.getBoundingClientRect()
  frameBox={x:r.x-s.x,y:r.y-s.y,w:r.width,h:r.height}
  const width=Math.max(100,r.width-24),height=Math.max(62,r.height-(compact.matches?110:98))
  const isBrain=neural(m),isEye=eye(m),side=/\bright\b/i.test(m.name)?-1:1
  let target=V(...m.center),yaw=isBrain?side*72:-16,pitch=isBrain?14:6
  let scale=Math.min(width,height)*.77/Math.max(.003,span(m))
  if(!isolated){
   if(brain){
    target=V(...named.Brain.center);yaw=side*76;pitch=surface(m)?19:9
    scale=Math.min(width/.215,height/.197)*.97
    if(span(m)<.027&&deep){
     // Retain spatial context at small landmarks. Isolate gives a second magnification.
     target.lerp(V(...named.Brain.center),.12)
     scale=Math.min(width,height)/Math.max(.072,span(m)*3.8)
    }
   }else if(guide){
    const near=Math.max(.017,Math.min(isEye?.078:isBrain?.195:.42,span(m)*2.05))
    scale=Math.min(width,height)/Math.max(near,span(m)*1.23)
    if(isEye){yaw=side*31;pitch=4}
    if(/kidney|adrenal/.test(m.name))yaw=side*144
    if(m.name==='Skin'){yaw=14;pitch=0}
    if(m.name==='Right opponens pollicis'){target=V(-.25,.811,.02);scale=Math.min(width,height)/.23;yaw=-20;pitch=0}
   }else if(isEye||m.center[1]>1.48||parentOf.has(m.id)){
    const parent=named[parentOf.get(m.id)]||m
    target=V(...parent.center);scale=Math.min(width,height)*.77/Math.max(.041,span(parent))
    yaw=isEye?side*36:15
   }else{
    target=V(0,1.118,0);scale=Math.min(width/.42,height/.775);yaw=-12;pitch=4
    if(span(m)<.10){target=V(...m.center);scale=Math.min(width,height)/Math.max(.105,3.6*span(m));yaw=side*19}
    if(/kidney|adrenal/.test(m.name)){target=V(...m.center);scale=Math.min(width,height)/.344;yaw=side*144}
   }
  }
  if(keep)({yaw,pitch}=angle())
  move({target,yaw,pitch,zoom:Math.min(450,scale/scaleBase()),panX:frameBox.x+r.width/2-engine.w/2,panY:frameBox.y+r.height/2-engine.h/2-(compact.matches?4:8)},duration)
 }
 function project(){
  if(!frameBox||!m)return
  const [x,y]=engine.project(V(...m.center)),b=el('beacon')
  b.hidden=!!(isolated||loop||x<frameBox.x+12||x>frameBox.x+frameBox.w-12||y<frameBox.y+38||y>frameBox.y+frameBox.h-56)
  if(!b.hidden)b.style.transform='translate('+Math.round(x-frameBox.x-5)+'px,'+Math.round(y-frameBox.y-5)+'px)'
 }
 function redraw(){
  stageMotion?.restore();stageMotion=null
  scene.show(entryList({mode,m,isolated,deep,items,path}))
  if(guide&&scene.solo()&&motionFor(m)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
   stageMotion=(cycles[m.name]?createBodyCycle:createCycle)(scene.solo(),m)
  }
  schedule()
 }
 function endLoop(){
  if(loop){loop.restore();loop=null;phase=0;running=false}
 }
 function display(keep=false){
  endLoop()
  const serial=++request
  m=guide?named[path.steps[index][0]]:record
  if(!m){toast('This landmark is unavailable');return}
  history.replaceState(null,'',location.pathname+location.search+'#'+mode+'/'+encodeURIComponent(guide?path.id:m.name))
  redraw();panel();frame(keep)
  if(guide&&/opponens pollicis|rectus femoris/.test(m.name)&&!engine.parts.skeleton){
   engine.load('skeleton').then(()=>{
    refresh()
    if(!dead&&serial===request&&!isolated)redraw()
   }).catch(()=>{if(!dead&&serial===request)toast('Bone context could not load')})
  }
  if(!engine.parts[m.layer]||brain&&engine.parts.nerves?.tag==='nerves-lite'&&engine.mode==='auto'&&navigator.deviceMemory!==1&&!navigator.connection?.saveData){
   const requested=engine.parts[m.layer]?'nerves':m.layer
   const upgrade=!!engine.parts[requested]
   engine.load(requested,upgrade?false:undefined).then(()=>{
    refresh()
    if(dead)return
    if(serial===request)redraw()
   }).catch(()=>{if(!dead&&serial===request){pause();toast(upgrade?'Keeping compact detail':'Unable to load this layer. Select the stage to retry.')}})
  }
 }
 function choose(row,keep=false){
  pause()
  record=row;path=guide?record:null;index=elapsed=0;isolated=false
  if(brain&&(!keep||!surface(record)))deep=!surface(record)&&record.name!=='Brain'
  if(!level&&phone.matches)setLevel(1)
  syncList();display(keep)
 }
 function stage(i,auto=false){
  if(!auto)pause()
  index=Math.max(0,Math.min(path.steps.length-1,i));elapsed=0;isolated=false
  display()
 }
 function pose(v){
  phase=v
  const motion=motionFor(m)
  loop.update(v)
  el('loopTime').value=Math.round(v*1000)
  el('loopTime').style.setProperty('--p',100*v+'%')
  el('cycleStep').textContent=motion.phases?.[Math.min(motion.phases.length-1,Math.floor(v*motion.phases.length))]||motion.name
 }
 function tick(dt){
  if(!running)return
  if(loop)pose((phase+dt/motionFor(m).period)%1)
  if(guide&&scene.solo()){
   elapsed+=dt
   if(phone.matches)grip.style.setProperty('--read',100*(index+Math.min(1,elapsed/stepsMs))/path.steps.length+'%')
   if(stageMotion)stageMotion.update((elapsed/motionFor(m).period)%1)
   el('chapterButtons').querySelector('.now').style.setProperty('--done',Math.min(100,elapsed*100/stepsMs)+'%')
   if(elapsed>=stepsMs){
    if(index+1<path.steps.length)stage(index+1,true)
    else pause()
   }
  }
 }
 function play(){
  if(running){pause();return}
  if(guide&&elapsed>=stepsMs)stage(0)
  running=true;stateLabels();schedule()
 }
 function toggleMotion(){
  pause()
  if(loop){endLoop();isolated=false;redraw();frame();panel();return}
  if(!scene.solo()){toast('Wait for the organ layer to load');return}
  isolated=true;redraw()
  loop=(cycles[m.name]?createBodyCycle:createCycle)(scene.solo(),m)
  running=true;panel();frame()
 }
 function focus(){
  listing(true);search.focus();search.select()
 }
 root.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const d=b.dataset
  if(d.row!=null)return choose(list[+d.row])
  if(d.path)return open('functions',d.path)
  if(d.part)return choose(byId[d.part])
  if(d.step!=null)return stage(+d.step)
  switch(d.op){
   case 'browse':listing(!root.classList.contains('listing'));break
   case 'sheet':
    if(!skipTap||!e.detail)snap((level+1)%3)
    skipTap=false;break
   case 'closeList':listing(false);break
   case 'out':case 'in':pause();zoomBy(d.op==='in'?1.28:1/1.28,frameBox.x+frameBox.w/2,frameBox.y+frameBox.h/2);break
   case 'reset':pause();frame();break
   case 'rotate':rotation=!rotation;spin(rotation);stateLabels();break
   case 'deep':
    deep=!deep;isolated=false
    if(deep&&surface(m)||m.name==='Brain')record=named['Left hippocampus']
    syncList();display();break
   case 'solo':pause();endLoop();isolated=!isolated;redraw();panel();frame();break
   case 'play':play();break
   case 'prev':stage(index-1);break
   case 'next':stage(index+1);break
   case 'motion':toggleMotion();break
   case 'inspect':open(neural(m)?'brain':'organs',m.name);break
  }
 }
 function pick(x,y){
  listing(false)
  if(isolated)return
  const id=scene.pick(x,y)
  if(!id||m.id===id)return
  const hit=byId[id]
  if(guide){
   const i=path.steps.findIndex(s=>s[0]===hit?.name)
   if(i!==-1)stage(i)
  }else if(list.includes(hit))choose(hit,true)
 }
 function keydown(e){
  if(e.key==='Escape'){
   if(e.target===search&&search.value){search.value='';filter();return}
   if(root.classList.contains('listing'))listing(false)
   else if(phone.matches&&level===2)snap(1)
   else if(isolated)detail.querySelector('[data-op=solo]')?.click()
   else leave()
   return
  }
  if(e.target.matches('input,select')||compact.matches&&root.classList.contains('listing'))return
  if(e.key==='/'||((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k')){e.preventDefault();focus()}
  if(e.key==='0')frame()
  if(e.key==='+'||e.key==='=')box.querySelector('[data-op=in]').click()
  if(e.key==='-')box.querySelector('[data-op=out]').click()
  if((guide||loop)&&e.key===' '&&e.target.tagName!=='BUTTON'){e.preventDefault();play()}
  if(guide&&['ArrowLeft','ArrowRight'].includes(e.key))stage(index+(e.key==='ArrowLeft'?-1:1))
 }
 root.classList.toggle('studyJourney',guide)
 filter();choose(record)
 return {mode,tick,project,pick,pause,focus,keydown,resize(){stopSlide();drag=null;setLevel(level);if(!compact.matches)listing(false);listSize();frame(true,0)},get playing(){return running},
  hideLoaded(){for(const p of Object.values(engine.parts))p.visible=false},
  dispose(){dead=true;stopSlide();window.visualViewport?.removeEventListener('resize',listSize)
   delete root.dataset.level
   root.style.removeProperty('--study-h');root.style.removeProperty('--list-h')
   pause();endLoop();stageMotion?.restore();scene.dispose();root.hidden=true;root.onclick=null;root.className='';root.replaceChildren()}
 }
}
