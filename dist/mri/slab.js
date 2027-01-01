import {planes,locate} from './volume.js';
import {spacing} from './motion.js';
import {progressive,targetAt} from './projection.js';
import {paintWindow} from './window.js';

const markup=`
 <div class="row"><h2 id="prTitle">Slab projection</h2><span class="projKind"></span>
 <button type="button" id="prExit" aria-label="Close projection" title="Close projection"><svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7"><path d="M6 6L18 18M6 18L18 6"/></svg></button></div>
 <div class="prLayout">
 <div class="prStage">
  <div class="prTag"></div>
  <div id="prImage" hidden><canvas id="prCanvas" tabindex="0" aria-label="Projected image. Arrow keys move the point. Enter opens the source slice for a maximum or minimum."></canvas><span class="prAim"></span></div>
  <span id="prPending" role="status">Computing…</span>
  <i></i><i></i><i></i><i></i>
 </div>
 <div class="prControls">
  <div class="prSelect">
   <label>Plane<select id="prPlane"></select></label>
   <label>Intensity<select id="prMode">
    <option value="max">Maximum</option><option value="min">Minimum</option><option value="mean">Mean</option>
   </select></label>
  </div>
  <div class="prRange">
   <label>First slice <output id="prFirstVal"></output><input type="range" id="prFirst" aria-label="First projection slice" min="1" step="1"></label>
   <label>Last slice <output id="prLastVal"></output><input type="range" id="prLast" aria-label="Last projection slice" min="1" step="1"></label>
  </div>
  <div class="prTools"><button id="prLocal">Near cursor</button><button id="prAll">All slices</button></div>
  <div class="prInspect">
    <output id="prRead"></output>
    <svg id="prTrace" viewBox="0 0 240 60" preserveAspectRatio="none" role="img" aria-label="Signal across the selected slices">
    <path fill="none" stroke="#5ed8f2" stroke-width="1.7" vector-effect="non-scaling-stroke"/>
    <circle r="3.5" fill="#ffae67" stroke="#41241c" stroke-width="1"/>
    </svg>
    <div class="prNote" id="prDepth"></div>
  </div>
  <button id="prGo" disabled>Open source slice</button>
  <p class="prNote" id="prHelp"></p>
 </div></div>`;
const clamp=(v,max)=>Math.min(max,Math.max(0,v));
export function openSlab(dialog,vol,pos,axis,win,jump,signal){
 dialog.innerHTML=markup;
 const $=s=>dialog.querySelector(s);
 const stage=$('.prStage'),wrap=$('#prImage'),canvas=$('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 const begin=$('#prFirst'),end=$('#prLast'),mode=$('#prMode'),plane=$('#prPlane'),busy=$('#prPending');
 const go=$('#prGo'),aim=$('.prAim'),readout=$('#prRead'),desc=$('#prDepth'),tip=$('#prHelp');
 const trace=$('#prTrace path'),dot=$('#prTrace circle');
 const named=vol.transform!=='storage';
 const mm=spacing(vol);
 let job,now,x,y,start,last,source,refresh=0;
 for(let i=0;i<3;i++)plane.add(new Option(named?planes[i].name:'IJK'[planes[i].axes[2]]+' plane',i));
 plane.value=String(axis);
 $('.projKind').textContent=(vol.resampled?'Resampled · ':'')+'Research only';
 function size(){
   if(!now)return;
   const [u,v]=planes[axis].axes;
   const w=now.width*vol.step[u],h=now.height*vol.step[v];
   const scale=Math.min((stage.clientWidth-42)/w,(stage.clientHeight-80)/h);
   wrap.style.width=w*scale+'px';wrap.style.height=h*scale+'px';
 }
 function inspect(){
   if(!now)return;
   aim.style.left=(x+.5)*100/now.width+'%';
   aim.style.top=(y+.5)*100/now.height+'%';
   const index=y*now.width+x;
   const val=now.values[index];
   source=targetAt(now,axis,x,y);
   const [u,v,w]=planes[axis].axes;
   readout.textContent=Number.isFinite(val)?+val.toPrecision(6)+' '+(vol.intensityUnit||'a.u.'):'No sample';
   desc.textContent=source?'Source slice '+(1+source[w]):Number.isFinite(val)?'Mean across valid samples':'Outside valid samples';
   go.disabled=!source;
   go.textContent=source?'Open slice '+(source[w]+1):'Open source slice';
   go.hidden=mode.value==='mean';
   // Plot unwindowed source signal along the selected ray, breaking at gaps.
   let min=Infinity,max=-Infinity;
   const xyz=[],values=[];
   xyz[u]=x;xyz[v]=now.height-1-y;
   for(let j=start;j<=last;j++){
     xyz[w]=j;
     const n=locate(vol,...xyz),raw=vol.values[n],s=raw*vol.slope+vol.bias;
     if(n<0||raw===vol.padding||!Number.isFinite(s)){values.push(NaN);continue}
     min=Math.min(min,s);max=Math.max(max,s);values.push(s);
   }
   dot.style.display='none';
   let d='',prefix='M';
   for(let i=0;i<values.length;i++){
     const s=values[i];
     if(!Number.isFinite(s)){prefix='M';continue}
     const a=last===start?120:5+230*i/(last-start);
     const b=max===min?30:55-50*(s/2-min/2)/(max/2-min/2);
     if(!Number.isFinite(b))continue;
     d+=prefix+a.toFixed(2)+' '+b.toFixed(2);
     prefix='L';
     if(source&&i===source[w]-start){
       dot.setAttribute('cx',a);dot.setAttribute('cy',b);dot.style.display='';
     }
   }
   trace.setAttribute('d',d);
 }
 function paint(){
   const proj={values:now.values,strides:[1,-now.width,0,now.width*(now.height-1)],dim:[now.width,now.height,1],slope:1,bias:0};
   canvas.width=now.width;canvas.height=now.height;
   const img=ctx.createImageData(now.width,now.height);
   paintWindow(proj,0,[0,0,0],null,0,img.data,win);
   ctx.putImageData(img,0,0);
   size();wrap.hidden=false;busy.hidden=true;inspect();
 }
 function render(){
   job?.abort();
   cancelAnimationFrame(refresh);
   now=source=null;go.disabled=true;readout.textContent=desc.textContent='';
   trace.removeAttribute('d');dot.style.display='none';
   wrap.hidden=true;busy.hidden=false;busy.textContent='Computing…';
   const [u,v,w]=planes[axis].axes;
   start=+begin.value-1;last=+end.value-1;
   for(const s of [begin,end]){
     s.style.setProperty('--fill',100*(s.value-1)/(s.max-1)+'%');
     $('#'+s.id+'Val').value=s.value;
   }
   const count=last-start+1;
   const type={max:'MIP',min:'MinIP',mean:'Mean'}[mode.value];
   $('.prTag').textContent=type+' · '+count+(count===1?' slice':' slices')+(mm?' · '+Number((count*mm[w]).toPrecision(4))+' mm grid':'');
   tip.textContent=(mode.value==='mean'?'The mean has no single source slice. ':'Tap the image to trace a value. Ties use the first slice. ')+(vol.resampled?'Nearest voxel resampling. ':'')+'Check the original slices. Overlap can hide detail.';
   if(vol.dim[u]*vol.dim[v]*count>134217728){
     busy.textContent='Narrow the range to '+Math.floor(134217728/(vol.dim[u]*vol.dim[v]))+' slices or fewer.';return;
   }
   job=new AbortController();
   const token=job.signal;
   refresh=requestAnimationFrame(async()=>{
     try{
       const result=await progressive([vol,axis,start,last,mode.value], token, progress=>busy.textContent='Computing · '+Math.floor(progress*100)+'%');
       if(!result||token.aborted||!dialog.open)return;
       now=result;paint();
     }catch{
       if(!token.aborted){now=null;wrap.hidden=true;busy.hidden=false;busy.textContent='Could not project this range.'}
     }
   });
 }
 function local(){
   const [,,w]=planes[axis].axes;
   const half=Math.min(12,Math.max(1,Math.floor(vol.dim[w]/5)));
   begin.value=Math.max(1,pos[w]+1-half);
   end.value=Math.min(vol.dim[w],pos[w]+1+half);
   render();
 }
 function selectPlane(){
   axis=+plane.value;
   const {ink,axes:[u,v,w],sides}=planes[axis];
   x=pos[u];y=vol.dim[v]-1-pos[v];
   stage.style.setProperty('--ink',ink);
   stage.querySelectorAll('i').forEach((e,i)=>e.textContent=named?sides[i]:'');
   begin.max=end.max=vol.dim[w];local();
 }
 $('#prLocal').onclick=local;
 $('#prAll').onclick=()=>{begin.value=1;end.value=end.max;render()};
 plane.onchange=selectPlane;mode.onchange=render;
 begin.oninput=()=>{if(+begin.value>+end.value)end.value=begin.value;render()};
 end.oninput=()=>{if(+end.value<+begin.value)begin.value=end.value;render()};
 go.onclick=()=>{if(!source||!now)return;const picked=source;dialog.close();jump(axis,picked)};
 canvas.onkeydown=e=>{
   if(!now)return;
   if(e.key==='Enter'){go.click();return}
   if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
   e.preventDefault();
   const n=e.shiftKey?10:1;
   x=clamp(x+(e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0),now.width-1);
   y=clamp(y+(e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0),now.height-1);
   inspect();
 };
 function pick(e){
   if(!now)return;
   const r=canvas.getBoundingClientRect();
   x=clamp(Math.floor((e.clientX-r.left)/r.width*now.width),now.width-1);
   y=clamp(Math.floor((e.clientY-r.top)/r.height*now.height),now.height-1);
   inspect();
 }
 canvas.onpointerdown=e=>{if(e.button===0&&e.isPrimary){canvas.setPointerCapture(e.pointerId);pick(e)}};
 canvas.onpointermove=e=>{if(e.isPrimary&&canvas.hasPointerCapture(e.pointerId))pick(e)};
 const resize=new ResizeObserver(size);
 resize.observe(stage);
 $('#prExit').onclick=()=>dialog.close();
 function cleanup(){
   job?.abort();cancelAnimationFrame(refresh);resize.disconnect();now=null;
   signal.removeEventListener('abort',cleanup);dialog.onclose=null;
   dialog.replaceChildren();
 }
 signal.addEventListener('abort',cleanup,{once:true});
 dialog.onclose=cleanup;
 dialog.showModal();
 selectPlane();
}
