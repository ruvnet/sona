import {nextFrame,playback,spacing,rulerPoint,distance,angleDegrees,measurement} from './motion.js';
import {planes,locate} from './volume.js';

const symbol=path=>'<svg width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
const play=symbol('M6 4 20 12 6 20Z');
const pause=symbol('M6 4h4v16H6ZM14 4h4v16h-4Z');
const left=symbol('M5 5v14M18 5 8 12l10 7Z');
const right=symbol('M19 5v14M6 5l10 7-10 7Z');
const list=symbol('M8 5H21M8 12H21M8 19H21M3 5H4M3 12H4M3 19H4');
const trash=symbol('M3 6H21M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17');
const tools={
  distance:{id:'ruler',label:'Ruler',title:'Measure distance',icon:symbol('M2 15 15 2 22 9 9 22ZM6 11l3 3m0-6 2 2m1-5 3 3'),hint:'Tap two points'},
  angle:{id:'measureAngle',label:'Angle',title:'Measure angle',icon:symbol('M20 4 3 20H22M10 13A9.8 9.8 0 0 1 13 20'),hint:'Tap three points'},
  roi:{id:'roi',label:'ROI',title:'Ellipse ROI',icon:symbol('M2 12a10 7 0 1 0 20 0a10 7 0 1 0-20 0 M12 9v6m-3-3h6'),hint:'Drag opposite corners'}
};
export const transport=`
  <link rel="stylesheet" href="${new URL('./roi.css',import.meta.url).href}">
  <div class="transport" role="group" aria-label="Slice playback and measurements">
    <div class="sequence">
      <button id="prev" title="Previous slice" aria-label="Previous slice">${left}</button>
      <button id="play" title="Play slices" aria-label="Play slices">${play}</button>
      <button id="next" title="Next slice" aria-label="Next slice">${right}</button>
    </div>
    <select id="cineAxis" aria-label="Playback plane">${planes.map((p,i)=>'<option value="'+i+'">'+p.name+'</option>').join('')}</select>
    <select id="speed" aria-label="Playback speed">${[2,4,8,12,16,24].map(f=>'<option value="'+f+'" '+(f===8?'selected':'')+'>'+f+' fps</option>').join('')}</select>
    <span class="hint">Step through slices</span>
    <span id="measureStatus" role="status" aria-atomic="true"></span>
    <div class="measures">
      ${Object.values(tools).map(({id,label,title,icon})=>'<button id="'+id+'" title="'+title+'" aria-label="'+title+'" aria-pressed="false">'+icon+'<span>'+label+'</span></button>').join('')}
      <button id="toLedger" aria-label="Show measurements" title="Show measurements" hidden>${list}<b>0</b></button>
    </div>
  </div>`;

const svgNS='http://www.w3.org/2000/svg';
const format=n=>Math.abs(n)>99999||Math.abs(n)<.1&&n!==0?n.toPrecision(3):n.toFixed(1);
const summary=r=>r.type==='distance'?format(r.distanceMm)+' mm':
  r.type==='angle'?format(r.angleDeg)+'°':'Mean '+format(r.stats.mean)+(r.stats.unit==='HU'?' HU':'');
const required=type=>type==='angle'?3:2;
const same=(a,b)=>a[0]===b[0]&&a[1]===b[1];

export function createTransport(root,panes,signal,schedule,choosePlane){
  const $=q=>root.querySelector(q);
  let vol=null,pos=null,spacingMM=null,axis=0,trace=null,mode=null,gesture=null;
  let rows=[],nextID=1,selected=null,enabled=false,notice='';
  const bar=$('.transport'),button=$('#play'),tool=$('#ruler'),select=$('#cineAxis');
  const hint=$('.hint'),grid=$('.grid'),ledger=$('#measurements'),shortcut=$('#toLedger');
  const announce=text=>$('#measureStatus').textContent=text;
  const overlays=panes.map(({pic,stage},idx)=>{
    const svg=document.createElementNS(svgNS,'svg');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','tape');
    svg.innerHTML='<line/><line/><ellipse/><circle r="3.5"/><circle r="3.5"/><circle r="3.5"/>';
    svg.style.display='none';
    pic.append(svg);
    const caption=document.createElement('div');
    caption.className='measure';
    caption.hidden=true;
    stage.append(caption);
    stage.addEventListener('pointercancel',()=>{if(gesture)clear()},{signal});
    stage.addEventListener('keydown',e=>keyPoint(idx,e),{signal});
    return {svg,caption};
  });
  const ticker=playback(dir=>{
    const w=planes[axis].axes[2];
    const frame=nextFrame(pos[w],vol.dim[w],dir);
    pos[w]=frame.position;schedule();
    return frame.direction;
  });
  function status(){
    button.innerHTML=ticker.active?pause:play;
    button.title=ticker.active?'Pause slices':'Play slices';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',ticker.active);
    bar.classList.toggle('running',ticker.active);
    hint.textContent=mode?tools[mode].hint:ticker.active?'Playing '+select.options[axis].text:'Step through slices';
    panes.forEach(({el,stage,label},i)=>{
      el.classList.toggle('playing',ticker.active&&axis===i);
      stage.tabIndex=mode?0:-1;
      stage.setAttribute('role','group');
      stage.setAttribute('aria-label',label.textContent+(mode?
        ' '+tools[mode].label+'. Use arrows to position the crosshair and Enter to mark a point.':''));
    });
    for(const [type,t] of Object.entries(tools))$('#'+t.id).setAttribute('aria-pressed',mode===type);
    grid.classList.toggle('measuring',!!mode);
  }
  function stop(){
    if(!ticker.active)return;
    ticker.pause();status();
  }
  function clear(){
    gesture=null;trace=null;notice='';
    if(selected){selected=null;renderLedger()}
    schedule();
  }
  function measuring(type){
    stop();
    mode=type;
    clear();status();
    announce(mode?tools[mode].label+'. Tab to a slice. Arrows move the crosshair. Enter marks a point.':'');
  }
  function setPlane(idx){
    if(idx!==axis) {
      ticker.reset();axis=idx;select.value=String(idx);
    }
    status();
  }
  function scrub(idx){
    stop();setPlane(idx);
    if(trace?.axis===idx||selected?.axis===idx)clear();
  }
  function step(delta){
    if(!vol)return;
    scrub(axis);
    const w=planes[axis].axes[2];
    pos[w]=Math.max(0,Math.min(vol.dim[w]-1,pos[w]+delta));
    schedule();
  }
  $('#prev').onclick=()=>step(-1);
  $('#next').onclick=()=>step(1);
  $('#speed').onchange=e=>ticker.speed(+e.target.value);
  select.onchange=()=>{
    const idx=+select.value;
    stop();setPlane(idx);
    if(!grid.classList.contains('spatial'))choosePlane(idx);
  };
  button.onclick=()=>{
    if(!vol)return;
    if(ticker.active)stop();
    else {measuring(null);ticker.play();status()}
  };
  for(const [type,t] of Object.entries(tools)){
    $('#'+t.id).onclick=()=>{
      if(grid.classList.contains('focused'))$('#angle').click();
      measuring(mode===type?null:type);
    };
  }
  $('#angle').addEventListener('click',()=>{if(mode||selected)measuring(null)},{signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()},{signal});
  window.addEventListener('pagehide',stop,{signal});
  signal.addEventListener('abort',()=>{
    ticker.reset();vol=pos=trace=gesture=selected=null;rows=[];ledger?.replaceChildren();
  },{once:true});

  function jump(row){
    if(!vol||!enabled)return;
    measuring(null);
    const {axis,depth,record}=row,[u,v,w]=planes[axis].axes;
    const points=record.points;
    const midpoint=k=>Math.round((Math.min(...points.map(p=>p[k]))+Math.max(...points.map(p=>p[k])))/2);
    pos[u]=midpoint(0);pos[v]=midpoint(1);pos[w]=depth;
    selected=row;
    choosePlane(axis);
    renderLedger();schedule();
    panes[axis].stage.focus?.({preventScroll:true});
    announce(record.plane+' slice '+record.slice+'. '+summary(record));
    if(root.querySelector('.shell')?.scrollTop>0)root.querySelector('.shell').scrollTop=0;
  }
  function remove(row){
    const i=rows.indexOf(row);
    rows=rows.filter(r=>r!==row);
    if(selected===row)selected=null;
    renderLedger();schedule();
    const next=ledger?.querySelector('.measure-list')?.children[Math.min(i,rows.length-1)]?.children[0];
    (next||$('#roi')).focus?.();
    announce('Measurement removed. '+rows.length+' remaining.');
  }
  shortcut.onclick=()=>{
    ledger?.scrollIntoView({block:'nearest'});
    ledger?.querySelector('.jump')?.focus();
  };
  function renderLedger(){
    shortcut.hidden=!ledger||!rows.length;
    shortcut.querySelector('b').textContent=rows.length;
    if(!ledger)return;
    ledger.hidden=!rows.length;
    ledger.replaceChildren();
    if(!rows.length)return;
    ledger.innerHTML='<div class="measure-head"><h3>Measurements</h3><b>'+rows.length+'</b></div><div class="measure-list"></div>';
    const entries=ledger.querySelector('.measure-list');
    for(const row of rows){
      const r=row.record;
      const line=document.createElement('div');
      line.className='measure-row';
      const open=document.createElement('button');
      const name=tools[r.type].label+' '+r.id+' · '+r.plane+' '+r.slice;
      open.title='Return to '+name;
      open.setAttribute('aria-pressed',selected===row);
      open.className='jump';
      const label=document.createElement('span');
      label.textContent=name;
      const value=document.createElement('b');
      value.textContent='≈ '+summary(r);
      open.append(label,value);
      if(r.stats){
        const s=r.stats;
        const detail=document.createElement('span');
        detail.className='roi-values';
        detail.textContent='SD '+format(s.sd)+' · n '+s.n+'\nMin '+format(s.min)+' · Max '+format(s.max)+
          (s.areaMm2===null?'\nArea unavailable':'\nArea ≈ '+format(s.areaMm2)+' mm²')+
          (s.excludedCells?'\nSkipped '+s.excludedCells+' cells':'');
        open.append(detail);
      }
      const del=document.createElement('button');
      del.className='remove';
      del.title='Delete '+name;
      del.setAttribute('aria-label',del.title);
      del.innerHTML=trash;
      open.onclick=()=>jump(row);del.onclick=()=>remove(row);
      open.disabled=del.disabled=!enabled;
      line.append(open,del);
      entries.append(line);
    }
    const info=document.createElement('p');
    info.className='info';
    info.textContent='Select a result to revisit its slice. Estimates stay with this volume.'+
      (rows.some(r=>r.record.stats)?' ROI uses unique sampled voxels before windowing. Area counts valid grid cells.':'');
    ledger.append(info);
  }

  function keyPoint(idx,e){
    if(!mode||!enabled||gesture||e.altKey||e.ctrlKey||e.metaKey)return;
    const [u,v,w]=planes[idx].axes;
    if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();e.stopPropagation();
      const k=e.key==='ArrowLeft'||e.key==='ArrowRight'?u:v;
      const delta=(e.key==='ArrowDown'||e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:1);
      pos[k]=Math.min(vol.dim[k]-1,Math.max(0,pos[k]+delta));
      announce('Column '+(pos[u]+1)+', row '+(pos[v]+1)+' from bottom');
      schedule();
    }else if(e.key==='Enter'||e.key===' '){
      e.preventDefault();e.stopPropagation();
      if(e.repeat)return;
      const local=[pos[u],pos[v]];
      if(mode!=='roi'){
        const id=locate(vol,...pos);
        if(id<0||!Number.isFinite(vol.values[id])){announce('Outside valid samples');return}
      }
      begin(idx,pos[w],local,0,0);
      end();
      if(trace)announce(notice||trace.points.length+' of '+required(mode)+' points placed.');
    }
  }
  function begin(idx,depth,local,x,y){
    if(selected||trace?.axis!==idx||trace?.depth!==depth)clear();
    if(!trace)trace={axis:idx,depth,points:[]};
    gesture={idx,x,y,slot:Math.max(1,trace.points.length)};
    notice='';
    if(!trace.points.length||!same(local,trace.points.at(-1)))trace.points.push(local);
    schedule();
  }
  function point(idx,e,start){
    const depth=pos[planes[idx].axes[2]];
    const local=rulerPoint(vol,idx,depth,panes[idx].pic.getBoundingClientRect(),e.clientX,e.clientY,mode==='roi');
    if(!local)return;
    if(start)return begin(idx,depth,local,e.clientX,e.clientY);
    if(!trace||!gesture)return;
    if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)<4)return;
    const slot=gesture.slot;
    if(same(local,trace.points[slot-1]))trace.points.length=slot;
    else trace.points[slot]=local;
    schedule();
  }
  function end(){
    if(!gesture||!trace||!mode)return;
    gesture=null;
    if(trace.points.length!==required(mode))return;
    const record=measurement(vol,mode,trace.axis,trace.depth,trace.points);
    if(!record){
      trace.points.pop();notice=mode==='roi'?'Choose a larger valid region':'Choose a different point';
      schedule();return;
    }
    record.id=nextID++;
    selected={axis:trace.axis,depth:trace.depth,record};
    rows.unshift(selected);
    announce(tools[mode].label+' '+record.id+'. Approximately '+summary(record));
    trace=null;renderLedger();schedule();
  }
  function annotate(){
    overlays.forEach(({svg,caption},i)=>{
      const [u,v,w]=planes[i].axes;
      const active=trace||selected;
      const show=!!mode&&!active||active?.axis===i&&active.depth===pos[w];
      svg.style.display='none';
      caption.hidden=!show;
      if(!show)return;
      if(!active){
        caption.textContent=tools[mode].hint;
        return;
      }
      const type=selected?.record.type||mode,points=trace?.points||selected.record.points;
      svg.style.display='';
      const [ab,bc,ellipse,...markers]=svg.children;
      const px=x=>(x+.5)/vol.dim[u]*100+'%',py=y=>(1-(y+.5)/vol.dim[v])*100+'%';
      const line=(el,p,q)=>{
        el.style.display=q?'':'none';
        if(!q)return;
        el.setAttribute('x1',px(p[0]));el.setAttribute('y1',py(p[1]));
        el.setAttribute('x2',px(q[0]));el.setAttribute('y2',py(q[1]));
      };
      const [a,b,c]=points;
      markers.forEach((el,j)=>{
        const p=points[j];el.style.display=p?'':'none';
        if(p){el.setAttribute('cx',px(p[0]));el.setAttribute('cy',py(p[1]))}
      });
      line(ab,a,type!=='roi'&&b);line(bc,b,c);
      ellipse.style.display=type==='roi'&&b?'':'none';
      if(type==='roi'&&b){
        ellipse.setAttribute('cx',px((a[0]+b[0])/2));
        ellipse.setAttribute('cy',py((a[1]+b[1])/2));
        ellipse.setAttribute('rx',Math.abs(a[0]-b[0])/vol.dim[u]*50+'%');
        ellipse.setAttribute('ry',Math.abs(a[1]-b[1])/vol.dim[v]*50+'%');
      }
      let text=notice;
      if(selected)text='≈ '+summary(selected.record);
      if(!text&&type==='roi')text=b?'Release for statistics':'Tap opposite corner';
      if(!text&&type==='distance')text=b?'≈ '+format(distance(spacingMM,i,a,b))+' mm':'Tap second point';
      if(!text&&type==='angle'){
        const deg=c?angleDegrees(vol.step,i,a,b,c):null;
        text=deg!==null?'≈ '+format(deg)+'°':b?'Tap final point':'Tap angle vertex';
      }
      caption.textContent=text;
    });
  }

  function reset(volume,position){
    if(volume!==vol){rows=[];nextID=1}
    vol=volume;pos=position;
    spacingMM=vol?spacing(vol):null;
    ticker.reset();ticker.speed(8);$('#speed').value='8';
    panes.forEach(({label},i)=>select.options[i].text=label.textContent);
    tool.title=spacingMM?'Measure approximate distance in one plane':'Ruler unavailable without known spatial units';
    enable(!!vol);
    measuring(null);setPlane(0);
  }
  function enable(on){
    enabled=on;
    if(!on)measuring(null);
    bar.querySelectorAll('button,select').forEach(el=>el.disabled=!on||el===tool&&!spacingMM);
    renderLedger();
  }
  return {
    stop,reset,enable,setPlane,scrub,annotate,leaveTool:()=>measuring(null),
    records:()=>rows.map(({record})=>JSON.parse(JSON.stringify(record))),
    start(idx,e){stop();if(!mode||!enabled)return false;gesture=null;point(idx,e,true);return true},
    move(idx,e){if(mode&&gesture?.idx===idx)point(idx,e,false)},
    end
  };
}
