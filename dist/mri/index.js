import {segmentUI} from './segment-ui.js';
import {transport,createTransport} from './transport.js';
import { makeLocator } from './locator.js';
import { readBlob, planes, locate } from './volume.js';
import { createWindow } from './window.js';
import { canExport, encodeMask } from './mask.js';
import { createRegion } from './region.js';
import { review, reportText, describe, label, scaleBar } from './review.js';
const local = file => new URL(file,import.meta.url).href;
const icon = d => `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6" aria-hidden="true"><path d="${d}"/></svg>`;
const boxIcon=icon('M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5m-9 5v10');
const closeIcon=icon('M6 6l12 12M6 18L18 6');
const target=icon('M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0');
const folder=icon('M2 7V5q0-1 1-1h6l3 3h9q1 0 1 1v10q0 2-2 2H4q-2 0-2-2V7zm0 3h20');
const resetIcon=icon('M3 4v6h6M3 10a9 9 0 1 1 2 8');
const expand=icon('M9 3H3v6M15 3h6v6M9 21H3v-6m12 6h6v-6');
const bars=(name,label,min,max,value)=>`<label class="slider">${label}<output id="${name}Val"></output><input type="range" id="${name}" min="${min}" max="${max}" value="${value}"></label>`;
const clamp=(v,max)=>Math.min(max,Math.max(0,v));
const div=(n,d)=>((n+0.5)/d*100)+'%';

const reportIcon=icon('M5 3h10l4 4v14H5V3Zm9 0v6h5M9 12h6M9 16h6');
const arrowIcon=icon('m9 6 6 6-6 6');
const scope=icon('M5 3H2v5m20 0V3h-4M2 16v5h4m12 0h4v-5M6 12h12m-6-6v12');
export function mountMRI(element,onClose,initial='atlas',startLab=false) {
  const host=document.createElement('div');
  host.style.cssText='width:100%;height:100%;display:block;';
  element.replaceChildren(host);
  const root=host.attachShadow({mode:'open'});
  root.innerHTML=`<link rel="stylesheet" href="${local('style.css')}">
  <link rel="stylesheet" href="${local('window.css')}">
  <link rel="stylesheet" href="${local('region.css')}">
  <link rel="stylesheet" href="${local('studio.css')}">
  <link rel="stylesheet" href="${local('slab.css')}">
  <link rel="stylesheet" href="${local('segment.css')}">
  <link rel="stylesheet" href="${local('phone.css')}">
  <link rel="stylesheet" href="${local('../lab/lab.css')}">
  <link rel="stylesheet" href="${local('../volume/view.css')}">
  <div class="shell" data-mode="scan" role="region" aria-label="Imaging Studio">
    <header>
      <strong><img src="${local('../mark.svg')}" alt="" width="30"> Imaging Studio</strong>
      <div id="usage">Research only</div>
      <div class="gap"></div>
      <input hidden id="file" type="file" accept=".nii,.nii.gz,.gz">
      <input hidden id="series" type="file" multiple>
      <button id="projectBtn" title="Slab projection" aria-label="Slab projection" disabled>${icon('M3 7l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5')}<span>Projection</span></button>
      <button id="spatial" title="Toggle 3D slice locator" aria-label="Toggle 3D slice locator" aria-pressed="false">${boxIcon}<span>3D slices</span></button>
      <button id="report" aria-label="Review worksheet" title="Review worksheet" disabled>${reportIcon}<span>Worksheet</span></button>
      <button id="open">${folder} Open study</button>
      <button id="close" title="Return to 3D anatomy" aria-label="Return to 3D anatomy">${closeIcon}</button>
    </header>
    <div class="summary">
      <b id="volumeName">Opening study</b>
      <span id="geometry"></span><span id="check"></span>
      <button hidden id="jumpLabels" aria-label="Browse segmentation labels">Labels</button>
      <button id="labOpen" disabled aria-label="Open study lab">${icon('M3 12h4l3-8 4 16 3-8h4')}Lab</button>
      <button id="zoomPane" title="Expand primary view" aria-label="Expand primary view" aria-pressed="false">${expand}</button>
    </div>
    <section id="blank" hidden><div>${scope}<h2>Study unavailable</h2><p id="reason"></p><button id="retry">Choose another study</button></div></section>
    <div class="work">
      <div class="viewer">
      ${transport}
      <div class="telemetry"><span id="voxelRead"></span><span id="wlRead"></span><span id="zoomRead"></span></div>
      <div class="grid">
        ${planes.map(({name,ink},idx)=>`
          <article data-plane="${idx}" style="--ink:${ink}">
            <button class="enlarge" title="Set primary plane" aria-label="Show ${name} as the primary plane"><i></i><b>${name}</b><small></small>${expand}</button>
            <div class="stage">
              <div class="picture">
                <canvas></canvas><span class="v"></span><span class="h"></span>
              </div>
              <em></em><em></em><em></em><em></em>
              <span class="scaleBar" hidden></span>
            </div>
            <label class="slice"><input type="range" min="1" max="1" value="1" aria-label="${name} slice"><output></output></label>
          </article>`).join('')}
        <article id="locator">
          <button class="enlarge" id="angle" title="Expand or restore 3D slices" aria-label="Expand or restore 3D slices" aria-pressed="false">${boxIcon}<b>3D slices</b>${expand}</button>
          <div class="locator" tabindex="0" aria-label="Rotate slices with the arrow keys or drag">
            <div class="space">${planes.map(p=>`<canvas style="--ink:${p.ink}"></canvas>`).join('')}</div>
          </div>
          <div class="drag">Drag to rotate</div>
        </article>
      </div>
      </div>
      <aside>
        <section class="block" id="labelPanel" hidden>
          <div class="row"><h3 id="lblTitle"></h3><button id="allLabels" aria-pressed="true">Show all</button></div>
          <div id="lblEngine"></div>
          <div class="sample">Cursor <b id="lblCursor"></b></div>
          ${bars('lblOpacity','Label opacity',0,100,60)}
          <input id="lblSearch" aria-label="Filter segmentation labels" type="search" placeholder="Find a label">
          <div id="labelList"></div>
          <p id="noLabels" hidden>No matching labels.</p>
          <p>Choose a label to isolate it in all views. * Reaches the edge. Volumes count labeled voxels in the input grid.</p>
          <p id="lblDetails" hidden></p>
          <button id="points3D">Inspect labels in 3D</button>
          <button id="compareLabels">Show model output</button>
          <button id="changeStudy"></button>
          <button id="choosePair">Open a local pair</button>
          <p id="lblNotice"></p>
        </section>
        <div class="block cursorBlock">
          <div class="row"><h3>Inspection</h3><button id="cross" aria-pressed="true" title="Crosshairs" aria-label="Crosshairs">${target}</button><button id="reset" title="Reset view" aria-label="Reset view">${resetIcon}</button></div>
          <div class="sample"><b id="sampleValue"></b><span id="coordinate"></span></div>
          ${bars('zoom','Zoom',100,500,100)}
          <div id="windowing"></div>
        </div>
        <div id="measurements" class="block" hidden></div>
        <details class="block" id="segment"><summary>3D segmentation</summary><div id="region"></div><div id="maskTools" hidden><button id="saveMask">Save NIfTI mask</button><p class="info" id="maskHelp"></p></div></details>
        <div class="block" id="tissues">
          <h3>Tissue maps</h3>
          <button class="map" data-map="gm" aria-pressed="false"><i></i>Gray matter<span></span></button>
          <button class="map" data-map="wm" aria-pressed="false"><i></i>White matter<span></span></button>
          <div id="alphaWrap" hidden>${bars('alpha','Opacity',0,100,70)}</div>
        </div>
        <div class="block meta">
          <h3>Study geometry</h3>
          <dl id="details"></dl>
          <p id="caution"></p>
          <p class="info">Drag to move the crosshair. Scroll to change slices. Drag the histogram to adjust the display.</p>
          <p class="info">Use deidentified research files only. Measurements are estimates. No clinical diagnosis or registration to the 3D body.</p>
          <a href="${local('credit.txt')}" rel="noopener" target="_blank">Atlas credits</a>
          <a href="${local('../architecture.html')}" rel="noopener" target="_blank">Validation</a>
          <a href="${local('../research.html')}" rel="noopener" target="_blank">Benchmarks and research</a>
        </div>
      </aside>
      <nav id="toolsDock" aria-label="Imaging tools">
        <button data-tool="scan" aria-pressed="true">${icon('M3 3h18v10H3zM3 16h7v5H3zM14 16h7v5h-7z')}Views</button>
        <button data-tool="window" aria-pressed="false">${icon('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18m3-15v12m3-10v8')}Display</button>
        <button data-tool="measure" aria-pressed="false">${icon('M2 15 15 2 22 9 9 22ZM6 11l3 3m0-6 2 2m1-5 3 3')}Measure</button>
        <button data-tool="labels" aria-pressed="false" hidden>${icon('M3 7l9-5 9 5-9 5-9-5Zm0 5 9 5 9-5M3 17l9 5 9-5')}Labels</button>
        <button data-tool="study" aria-pressed="false">${icon('M3 6h6m4 0h8M3 18h10m4 0h4M9 3h4v6H9zM13 15h4v6h-4z')}Study</button>
      </nav>
    </div>
    <div id="notice" role="status" hidden></div>
    <dialog id="projector" aria-labelledby="prTitle"></dialog>
    <dialog id="picker" aria-labelledby="pickerTitle">
      <div class="row"><h2 id="pickerTitle">Open study</h2><button data-dismiss aria-label="Close study picker">${closeIcon}</button></div>
      <p>Choose deidentified research data. Files are decoded in this browser. A new study replaces the current measurements.</p>
      <div class="choiceTitle">Local files</div>
      <button data-source="dicom">${folder}<span><b>DICOM series</b><small>One original CT or MR series · Select all slices</small></span>${arrowIcon}</button>
      <button data-source="nifti">${boxIcon}<span><b>NIfTI volume</b><small>One 3D scalar .nii or .nii.gz file</small></span>${arrowIcon}</button>
      <button data-source="pair">${boxIcon}<span><b>TotalSegmentator</b><small>NIfTI image and original label map · CT or MRI</small></span>${arrowIcon}</button>
      <div class="choiceTitle">Reference studies</div>
      <button data-source="segments">${boxIcon}<span><b>Segmentation lab</b><small>Compare model output with artificial CT shapes</small></span>${arrowIcon}</button>
      <button data-source="atlas">${scope}<span><b>Brain MRI</b><small>MNI152 · Population average with tissue maps</small></span>${arrowIcon}</button>
      <button data-source="phantom">${target}<span><b>CT test phantom</b><small>Verify geometry and 301,056 voxels against GDCM</small></span>${arrowIcon}</button>
      <details><summary>Supported files and limits</summary><p>Use 2 to 1,024 evenly spaced DICOM Part 10 slices in one uncompressed, single frame, original primary MONOCHROME2 series. Requires 16 bit allocation and Little Endian encoding. Defined lengths only. Maximum 8 MiB per DICOM file, 128 MiB per study and 128 MiB decoded. Some valid clinical files use unsupported encodings.</p></details>
    </dialog>
    <dialog id="pairPicker" aria-labelledby="pairTitle">
      <div class="row"><h2 id="pairTitle">TotalSegmentator</h2><button data-dismiss aria-label="Close label picker">${closeIcon}</button></div>
      <p>Review a completed segmentation. Use deidentified data only. The two files stay in this tab. Verify they come from the same study.</p>
      <label>1. Original CT or MRI<input type="file" id="sourceScan" accept=".nii,.nii.gz,.gz"></label>
      <label>2. Multilabel output<input type="file" id="sourceLabels" accept=".nii,.nii.gz,.gz"></label>
      <p>NIfTI 1 in mm. Up to 128 MiB per decoded file. Original grid and embedded label table required.</p>
      <details><summary>Generate labels on your computer</summary>
        <p>Install TotalSegmentator 2.18.0 with PyTorch. Use the command for the input modality. First use downloads model weights. The external program enables anonymous usage metrics by default.</p>
        <pre>TotalSegmentator -i ct.nii.gz -o ct_labels.nii.gz --task total --ml

TotalSegmentator -i mr.nii.gz -o mr_labels.nii.gz --task total_mr --ml</pre>
        <p>Use --device cpu for CPU processing. Check the official instructions for offline operation and disabling usage stats.</p>
        <a href="https://github.com/wasserth/TotalSegmentator" target="_blank" rel="noreferrer">Setup and references</a> · <a href="${local('TotalSegmentator-LICENSE.txt')}" target="_blank" rel="noreferrer">License</a>
      </details>
      <details><summary>Download a test pair</summary>
        <p>Save both files to try the local import. The model made errors on these artificial shapes. No patient images are included.</p>
        <a href="${local('segment-study.bin')}" download="SOMA-synthetic.nii.gz">Synthetic CT</a> · <a href="${local('segment-model.bin')}" download="SOMA-output.nii.gz">Model labels</a>
      </details>
      <div class="buttons"><button data-source="segments">Try example</button><button id="pairGo" disabled>Open pair</button></div>
    </dialog>
    <dialog id="planeView" aria-label="Oblique slice viewer"></dialog>
    <dialog id="volumeView" aria-label="3D study volume"></dialog>
    <dialog id="lab" aria-label="Study lab"></dialog>
    <dialog id="sheet" aria-labelledby="sheetTitle">
      <div class="row"><h2 id="sheetTitle">Review worksheet</h2><button data-dismiss aria-label="Close worksheet">${closeIcon}</button></div>
      <pre id="readout"></pre>
      <p>Exports include measurements and geometry. They exclude source images and patient fields. Handle the downloaded data as sensitive.</p>
      <div class="buttons"><button id="txtSave">Save text</button><button id="jsonSave">Save JSON</button></div>
    </dialog>
  </div>`;
  const $=query=>root.querySelector(query);
  const $$=query=>Array.from(root.querySelectorAll(query));
  const input=name=>$('#'+name);
  const paneEls=$$('article[data-plane]');
  const panes=paneEls.map(el=>({
    el,scaleBar:el.querySelector('.scaleBar'),stage:el.querySelector('.stage'),pic:el.querySelector('.picture'),
    context:el.querySelector('canvas').getContext('2d',{alpha:false}),
    range:el.querySelector('input'),label:el.querySelector('b'),
    tally:el.querySelector('output'),sides:el.querySelectorAll('em')
  }));
  const locator=makeLocator(root,panes,schedule);
  const controller=new AbortController();
  const signal=controller.signal;
  let vol=null, map=null, isAtlas=true, pos=[0,0,0], redraw=0, version=0, loadID=0, mapID=0;
  let kind=initial,job,primary=0;
  const windowing=createWindow(root,signal,schedule);
  const region=createRegion(root,signal,schedule);
  const cine=createTransport(root,panes,signal,schedule,focusPlane);
  const labels=segmentUI(root,point=>{
    cine.stop();cine.leaveTool();pos.splice(0,3,...point);cross(true)
    $('.shell').scrollTop=0
  },schedule)
  const phone=matchMedia('(max-width:660px) and (min-height:500px)');
  const shell=$('.shell'), dock=$$('#toolsDock button');
  function mode(next){
    if(shell.dataset.mode==='measure' && next!=='measure')cine.leaveTool();
    if(next!=='scan')cine.stop();
    if(next!=='scan' && $('.grid').classList.contains('spatial'))input('spatial').click();
    shell.dataset.mode=next;
    dock.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tool===next)));
    $('aside').scrollTop=0;
    schedule();
  }
  dock.forEach(b=>b.onclick=()=>mode(b.dataset.tool===shell.dataset.mode?'scan':b.dataset.tool));
  phone.addEventListener('change',()=>{cine.leaveTool();mode('scan')},{signal});
  input('spatial').addEventListener('click',()=>{if(phone.matches)mode('scan')},{signal,capture:true});
  input('zoomPane').addEventListener('click',()=>{if(phone.matches)mode('scan')},{signal,capture:true});
  input('toLedger').addEventListener('click',()=>{if(phone.matches)$('aside').scrollTop=0},{signal,capture:true});
  function note(str,error=false) {
    const elem=input('notice');
    elem.hidden=!str;
    elem.textContent=str;
    if (error) {
      const dismiss=document.createElement('button');
      dismiss.innerHTML=closeIcon;
      dismiss.setAttribute('aria-label','Dismiss');
      dismiss.onclick=()=>note('');
      elem.append(dismiss);
    }
  }
  function focusPlane(idx){
    primary=idx;cine.stop();cine.setPlane(idx);
    if($('.grid').classList.contains('spatial'))input('spatial').click();
    paneEls.forEach((el,k)=>{
      el.classList.toggle('main',idx===k);
      el.querySelector('button').setAttribute('aria-pressed',idx===k);
    });
    schedule();
  }
  function schedule(){
    if(!redraw && !signal.aborted) redraw=requestAnimationFrame(paint);
  }
  function progress(el){
    const span=+el.max-(+el.min);
    el.style.setProperty('--fill',(span>0?(+el.value-(+el.min))/span*100:0)+'%');
  }
  function paint(){
    redraw=0;
    if(!vol)return;
    // Read all layout metrics before writing any pane. Expanded views can
    // defer hidden planes until the next resize, except the 3D locator.
    const grid=$('.grid');
    const maximized=grid.classList.contains('maximized');
    const rects=panes.map(p=>[p.stage.clientWidth,p.stage.clientHeight]);
    const dim=vol.dim;
    const zoom=+input('zoom').value/100;
    region.update(pos);labels.inspect(pos);
    input('maskTools').hidden=!region.currentMask();
    const opacity=+input('alpha').value/100;
    const n=locate(vol,...pos);
    const val=n<0?NaN:vol.values[n]*vol.slope+vol.bias;
    const coords=pos.map((v,k)=>Number((v*vol.step[k]+vol.offset[k]).toFixed(2))).join(', ');
    const measure=Number.isFinite(val)?Number(val.toPrecision(5)):'Outside';
    input('sampleValue').textContent=measure+(Number.isFinite(val)&&vol.intensityUnit?' '+vol.intensityUnit:'');
    if(phone.matches){
      const wl=windowing.state();
      const fmt=x=>Number(x.toPrecision(4));
      input('wlRead').textContent=wl?'W '+fmt(wl.width)+'  L '+fmt(wl.center)+(wl.invert?' INV':''):'';
      input('voxelRead').textContent='VOX '+input('sampleValue').textContent;
      input('zoomRead').textContent=input('zoom').value+'%';
    }
    input('coordinate').textContent=vol.transform==='storage'?'IJK '+pos.join(', '):'RAS '+coords+' '+vol.unit;
    for(let k=0;k<panes.length;k++){
      if(maximized&&k!==primary)continue;
      const pane=panes[k];
      const [viewWidth,viewHeight]=rects[k];
      const {stage,pic,range,tally,context}=pane;
      const [u,v,w]=planes[k].axes;
      const width=dim[u],height=dim[v];
      const scale=Math.min(viewWidth/(width*vol.step[u]),viewHeight/(height*vol.step[v]))*zoom;
      const sw=width*vol.step[u]*scale, sh=height*vol.step[v]*scale;
      pic.style.width=sw+'px';pic.style.height=sh+'px';
      const keyLength=scaleBar(vol,u,sw,viewWidth);
      pane.scaleBar.hidden=!keyLength;
      if(keyLength){
        if(pane.scaleBar.textContent!==keyLength.label)pane.scaleBar.textContent=keyLength.label;
        pane.scaleBar.style.width=keyLength.width+'px';
      }
      const pan=(len,space,progress)=>len>space?-clamp(progress*len-space/2,len-space):(space-len)/2;
      pic.style.left=pan(sw,viewWidth,(pos[u]+.5)/width)+'px';
      pic.style.top=pan(sh,viewHeight,1-(pos[v]+.5)/height)+'px';
      pic.style.setProperty('--x',div(pos[u],width));
      pic.style.setProperty('--y',div(height-1-pos[v],height));
      range.value=pos[w]+1;
      progress(range);
      const count=pos[w]+1+' / '+dim[w];
      if(tally.textContent!==count)tally.textContent=count;
      const key=[version,pos[w],windowing.key(),map?.key,opacity,labels.key(),region.key()].join(':');
      if(pane.last===key)continue;
      if(!pane.image||pane.image.width!==width||pane.image.height!==height){
        context.canvas.width=width;context.canvas.height=height;
        pane.image=context.createImageData(width,height);
      }
      windowing.paint(vol,k,pos,map,opacity,pane.image.data);
      labels.blend(k,pos,pane.image.data);
      region.blend(k,pos,pane.image.data);
      context.putImageData(pane.image,0,0);
      pane.last=key;
    }
    locator.paint(vol,pos);cine.annotate();
  }
  const resize=new ResizeObserver(schedule);
  resize.observe($('.locator'));
  panes.forEach(({el,range,stage,pic},idx)=>{
    resize.observe(stage);
    el.querySelector('button').onclick=()=>focusPlane(idx);
    const [u,v,w]=planes[idx].axes;
    range.onpointerdown=()=>cine.scrub(idx);
    range.oninput=()=>{cine.scrub(idx);pos[w]=+range.value-1;schedule();};
    let drag;
    function pick(e){
      if(!vol || !drag)return;
      const r=drag;
      pos[u]=clamp(Math.floor((e.clientX-r.left)*vol.dim[u]/r.width),vol.dim[u]-1);
      pos[v]=clamp(vol.dim[v]-1-Math.floor((e.clientY-r.top)*vol.dim[v]/r.height),vol.dim[v]-1);
      schedule();
    }
    stage.onpointerdown=e=>{
      if(!vol || e.button!==0 || !e.isPrimary)return;
      stage.setPointerCapture(e.pointerId);
      if(cine.start(idx,e)){drag=null;return}
      drag=pic.getBoundingClientRect();pick(e);
    };
    stage.onpointermove=e=>{if(e.isPrimary){pick(e);cine.move(idx,e)}};
    stage.onlostpointercapture=()=>{drag=null;cine.end()};
    stage.addEventListener('wheel',e=>{
      if(!vol || e.ctrlKey)return;
      e.preventDefault();cine.scrub(idx);pos[w]=clamp(pos[w]-Math.sign(e.deltaY),vol.dim[w]-1);schedule();
    },{passive:false});
  });
  const sliders=['alpha','zoom'];
  for(const key of sliders){
    input(key).oninput=()=>{progress(input(key));input(key+'Val').textContent=input(key).value+'%';schedule();};
  }
  function cross(on) {
    input('cross').setAttribute('aria-pressed',on);
    $('.grid').classList.toggle('hide',!on);
  }
  input('cross').onclick=()=>cross(input('cross').getAttribute('aria-pressed')!=='true');
  function clearMap() {
    mapID++;map=null;
    input('alphaWrap').hidden=true;
    $$('.map').forEach(button=>button.setAttribute('aria-pressed','false'));
    schedule();
  }
  function reset(replace=false) {
    clearMap();
    if(vol)vol.dim.forEach((d,k)=>pos[k]=Math.floor(d/2));
    windowing.reset(vol);
    if(replace&&vol)region.reset(vol,pos);
    maximize(false);
    cine.reset(vol,pos);
    for(const key of sliders){input(key).value=input(key).defaultValue;input(key).oninput();}
    focusPlane(0);cross(true);locator.reset();
    if(!input('open').disabled)note('');
  }
  async function asset(key){
    const response=await fetch(local(key+'.bin'),{signal});
    if(!response.ok)throw new Error('Unavailable atlas');
    return readBlob(await response.blob());
  }
  $$('.map').forEach(btn=>{
    btn.onclick=async()=>{
      const key=btn.dataset.map;
      const enabled=btn.getAttribute('aria-pressed')==='true';
      clearMap();note('');
      if(enabled || !isAtlas || !vol)return;
      const id=mapID;
      btn.setAttribute('aria-pressed','true');
      note('Opening tissue map…');
      try {
        const data=await asset(key);
        if(id!==mapID || signal.aborted)return;
        if(['native','step','coord','offset'].some(p=>JSON.stringify(data[p])!==JSON.stringify(vol[p])))throw new Error('Map geometry mismatch.');
        map={key,values:data.values};
        input('alphaWrap').hidden=false;
        note('');schedule();
      } catch {
        if(id===mapID && !signal.aborted){clearMap();note('Could not open this map. Try again.',true);}
      }
    };
  });
  function maximize(on){
    if(on&&$('.grid').classList.contains('spatial'))input('spatial').click();
    $('.grid').classList.toggle('maximized',on);
    const btn=input('zoomPane');
    btn.setAttribute('aria-pressed',String(on));
    btn.setAttribute('aria-label',btn.title=on?'Restore linked views':'Expand primary view');
    if(on)focusPlane(primary);
    schedule();
  }
  input('zoomPane').onclick=()=>maximize(!$('.grid').classList.contains('maximized'));
  input('spatial').addEventListener('click',()=>maximize(false),{signal});
  function readStudy(type,files,id){
    if(type==='atlas')return asset('t1');
    const bytes=files.reduce((sum,file)=>sum+file.size,0);
    if(type!=='pair'&&bytes>128*1024*1024)throw Error('Selection is '+(bytes/1048576).toFixed(1)+' MiB. This viewer accepts 128 MiB. Use a viewer that supports the complete study. Do not remove slices.');
    return new Promise((resolve,reject)=>{
      const worker=new Worker(local('worker.js'),{type:'module'});
      job=worker;
      const fail=()=>reject(Error('Local decoding is unavailable. Try a browser with module worker support.'));
      worker.onerror=fail;worker.onmessageerror=fail;
      worker.onmessage=({data})=>{
        if(data.error)reject(Error(data.error));
        else if(data.data)resolve(data.data);
        else if(id===loadID)note('Checking series · '+data.pct+'%');
      };
      worker.postMessage({kind:type,files});
    });
  }
  function status(){
    const available=canExport(vol);
    input('saveMask').hidden=!available;
    input('maskHelp').textContent=available?'Binary region in source coordinates. The mask contains spatial information. Store it securely.':'Mask export requires recognized orientation, units and transform.';
    input('volumeName').textContent=label(kind,vol);
    input('volumeName').title=vol.transform==='storage'?'Storage order only':'Axial and coronal views show the subject’s left on the left. Sagittal shows posterior on the left.';
    const fields=describe(vol);
    input('geometry').textContent=vol.dim.join(' × ')+(vol.unit?'   ·   '+fields[2][1]:'')+(vol.transform==='storage'?'':'   ·   RAS');
    input('details').replaceChildren();
    fields.forEach(([k,v])=>{
      const dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=k;dd.textContent=v;input('details').append(dt,dd);
    });
    const status=input('check'), warn=vol.transform==='storage'||!vol.unit||vol.resampled;
    status.textContent=vol.segments?(vol.brain?'MNI152':vol.demo?'Test data':'Local pair'):vol.check?'301,056 voxels verified':vol.transform==='storage'?'Orientation unknown':
      !vol.unit?'Units unknown':vol.resampled?'Resampled':isAtlas?'Population average':'Local study';
    status.classList.toggle('warn',warn);
    input('caution').textContent=vol.segments?(vol.brain?'MNI152 population reference with a precomputed model output.':vol.demo?'Artificial CT. Compare the model against the generated labels.':'Unverified local label map. Check both source files independently.') :
      vol.check?'Synthetic CT. All values and grid geometry match the independent SimpleITK reference. This is a software test.':
      isAtlas?'The bundled MNI reference uses 1 mm voxels.':
      (vol.transform==='storage'?'No recognized orientation. Read in storage order. ':'')+
      (!vol.unit?'Physical measurements unavailable. ':'')+
      (vol.resampled?'Oblique images use nearest voxel sampling. ':'')+
      'Verify series completeness and calibration against the source.';
  }
  function jumpSource(point){
    cine.leaveTool();pos.splice(0,3,...point);mode('scan');focusPlane(0);cross(true);schedule()
  }
  async function openPlane(pivot=pos){
    if(!vol)return
    const id=loadID
    cine.stop()
    try{
      const {showPlane}=await import('../volume/oblique.js')
      if(signal.aborted||id!==loadID||input('planeView').open)return
      showPlane(input('planeView'),vol,label(kind,vol),pivot,windowing.state(),jumpSource,signal)
    }catch{note('Oblique preview unavailable.',true)}
  }
  async function openVolume(){
    if(!vol)return
    const id=loadID
    cine.stop()
    try{
      const {showVolume}=await import('../volume/view.js')
      if(signal.aborted||id!==loadID||input('volumeView').open)return
      await showVolume(input('volumeView'),vol,label(kind,vol),labels.active(),jumpSource,signal,openPlane)
    }catch{note('Volume preview unavailable.',true)}
  }
  let lab
  input('labOpen').onclick=async()=>{
    if(!vol)return
    cine.stop()
    const id=loadID
    try{
      const {createLab}=await import('../lab/lab.js')
      if(signal.aborted||id!==loadID)return
      lab??=createLab(input('lab'),{
        download,signal,openVolume,openPlane,
        current:()=>({vol,doc:review(vol,kind,pos,cine.records(),windowing.state(),region.state(),map?.key||null),engine:vol.engine}),
        jump:z=>{cine.leaveTool();pos[2]=z;mode('scan');focusPlane(0);cross(true);schedule()},
        image:(z,clean=false)=>{
          const p=[pos[0],pos[1],z],canvas=document.createElement('canvas')
          canvas.width=vol.dim[0];canvas.height=vol.dim[1]
          const ctx=canvas.getContext('2d'),img=ctx.createImageData(canvas.width,canvas.height)
          windowing.paint(vol,0,p,clean?null:map,+input('alpha').value/100,img.data)
          if(!clean){labels.blend(0,p,img.data);region.blend(0,p,img.data)}
          ctx.putImageData(img,0,0);return canvas
        }
      })
      lab.open(startLab==='compare',startLab==='signals')
      startLab=false
    }catch{note('Study lab could not open. Reopen the study and try again.',true)}
  }
  async function load(type='atlas',files=[]){
    lab?.release();input('labOpen').disabled=true
    const id=++loadID;
    mode('scan');
    input('segment').open=false;
    cine.enable(false);clearMap();
    maximize(false);
    if($('.grid').classList.contains('spatial'))input('spatial').click();
    kind=type;isAtlas=type==='atlas';
    note(isAtlas?'Opening reference MRI…':type==='segments'?'Comparing synthetic CT labels…':type==='segmentMR'?'Opening MRI labels…':type==='phantom'?'Checking synthetic CT…':'Reading local study…');
    for(const k of ['open','spatial','report','zoomPane','projectBtn'])input(k).disabled=true;
    input('volumeName').textContent='Opening study';
    input('geometry').textContent=input('check').textContent='';
    input('blank').hidden=true;$('.work').hidden=true;
    $('.shell').scrollTop=0;$('aside').scrollTop=0;
    vol=null;labels.reset(null);cine.reset(null,pos);windowing.reset(null);region.reset(null,pos);
    for(const pane of panes){pane.last=null;pane.image=null;pane.context.clearRect(0,0,pane.context.canvas.width,pane.context.canvas.height);}
    try{
      const data=await readStudy(type,files,id);
      if(id!==loadID||signal.aborted)return;
      vol=data;version++;
      vol.reference=isAtlas||!!vol.brain;
      if(isAtlas){vol.unit='mm';vol.spaceCode=4;}
      $('.drag').textContent=isAtlas?'Drag to rotate · Zero voxels hidden':'Drag to rotate';
      input('tissues').hidden=!isAtlas;
      const unknown=vol.transform==='storage';
      panes.forEach(({range,label,sides},idx)=>{
        const info=planes[idx],axis=info.axes[2];
        label.textContent=unknown?'IJK'[axis]+' plane':info.name;
        label.closest('button').setAttribute('aria-label','Show '+label.textContent+' as the primary plane');
        sides.forEach((side,j)=>side.textContent=unknown?'':info.sides[j]);
        range.max=vol.dim[axis];range.setAttribute('aria-label',label.textContent+' slice');
      });
      $('[data-tool="labels"]').hidden=!vol.segments;
      status();$('.work').hidden=false;
      reset(true);labels.reset(vol);note('');input('labOpen').disabled=false;if(startLab==='oblique'){startLab=false;openPlane()}else if(startLab==='volume'){startLab=false;openVolume()}else if(startLab)input('labOpen').click()
    }catch(err){
      if(id===loadID&&!signal.aborted){
        vol=null;note('');$('.work').hidden=true;input('blank').hidden=false;
        input('volumeName').textContent='No active study';
        input('check').textContent=input('geometry').textContent='';
        input('reason').textContent=isAtlas?'The reference could not load. Retry or select a local study.':err.message;
      }
    }finally{
      job?.terminate();job=null;
      if(id===loadID&&!signal.aborted){
        cine.enable(!!vol);input('open').disabled=false;
        for(const k of ['spatial','report','zoomPane','projectBtn'])input(k).disabled=!vol;
      }
    }
  }
  for(const [id,type] of [['file','nifti'],['series','dicom']]){
    input(id).onchange=e=>{
      const files=Array.from(e.target.files);e.target.value='';
      if(files.length)load(type,files);
    };
  }
  input('projectBtn').onclick=async()=>{
    if(!vol)return;
    cine.stop();
    const id=loadID;
    input('projectBtn').disabled=true;
    try{
      const {openSlab}=await import('./slab.js');
      if(signal.aborted||id!==loadID||$('dialog[open]'))return;
      openSlab(input('projector'),vol,pos,primary,windowing.state(),(axis,point)=>{
        cine.leaveTool();pos.splice(0,3,...point);
        focusPlane(axis);cross(true);schedule();
        $('.shell').scrollTop=0;
      },signal);
    }catch{note('Could not load the projection tool. Try again.',true)}
    finally{if(id===loadID&&!signal.aborted)input('projectBtn').disabled=false}
  };
  function openPicker(){cine.stop();input('picker').showModal();}
  input('open').onclick=input('retry').onclick=openPicker;
  function openPair(){
    cine.stop();input('sourceScan').value=input('sourceLabels').value=''
    input('pairGo').disabled=true;input('pairPicker').showModal()
  }
  input('choosePair').onclick=openPair
  input('changeStudy').onclick=()=>load(vol.brain?'segments':'segmentMR')
  input('compareLabels').onclick=()=>{
    if(!vol?.alternate)return
    cine.stop()
    const id=labels.active(),prior=pos.slice()
    ;[vol.segments,vol.alternate]=[vol.alternate,vol.segments]
    vol.predicted=!vol.predicted
    kind=vol.predicted?'segments':'shapes';version++
    vol.engine=vol.predicted?'TotalSegmentator 2.18 · CT · 64³ tiles':'Generated shapes · Reference'
    status();labels.reset(vol)
    if(id&&vol.segments.rows.some(x=>x.id===id))labels.select(id)
    pos.splice(0,3,...prior);schedule()
  }
  const pairFiles=()=>['sourceScan','sourceLabels'].map(id=>input(id).files[0])
  input('sourceScan').onchange=input('sourceLabels').onchange=()=>{
    input('pairGo').disabled=!pairFiles().every(Boolean)
  }
  input('pairPicker').onclose=()=>{input('sourceScan').value=input('sourceLabels').value=''}
  input('pairGo').onclick=()=>{
    const files=pairFiles()
    if(files.every(Boolean)){input('pairPicker').close();load('pair',files)}
  }
  for(const b of $$('[data-source]'))b.onclick=()=>{
    b.closest('dialog').close();
    const type=b.dataset.source;
    if(type==='pair')return openPair()
    if(type==='nifti'||type==='dicom')input(type==='dicom'?'series':'file').click();
    else load(type);
  };
  $$('[data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
  input('reset').onclick=()=>{reset(false);labels.reset(vol)};
  let worksheet;
  input('report').onclick=()=>{
    if(!vol)return;
    cine.stop();
    worksheet=review(vol,kind,pos,cine.records(),windowing.state(),region.state(),map?.key||null);
    if(vol.segments)worksheet.segmentation=labels.report();
    input('readout').textContent=reportText(worksheet);
    input('sheet').showModal();
  };
  input('sheet').onclose=()=>{worksheet=null;input('readout').textContent=''};
  function save(asJSON){
    if(!worksheet)return;
    const bytes=asJSON?JSON.stringify(worksheet,null,2):reportText(worksheet);
    download(new Blob([bytes],{type:asJSON?'application/json':'text/plain;charset=utf-8'}),'SOMA-research.'+(asJSON?'json':'txt'));
  }
  input('saveMask').onclick=()=>{
    if(!vol||!region.currentMask())return;
    try {
      const data=encodeMask(vol,region.currentMask());
      download(new Blob([data],{type:'application/octet-stream'}),'SOMA-mask.nii');
    }catch{note('Could not create the mask. Check geometry or available memory.',true)}
  };
  function download(blob,name){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  input('jsonSave').onclick=()=>save(true);input('txtSave').onclick=()=>save(false);
  function dispose(){
    lab?.release()
    controller.abort();job?.terminate();job=null;
    resize.disconnect();cancelAnimationFrame(redraw);
    labels.reset(null);vol=map=worksheet=null;
    host.remove();
  }
  input('close').onclick=()=>{dispose();onClose?.()};
  document.addEventListener('keydown',e=>{
    if($('dialog[open]'))return;
    if(e.key==='Escape'){
      e.stopPropagation();
      if(phone.matches&&shell.dataset.mode!=='scan')mode('scan');
      else if($('.grid').classList.contains('maximized'))maximize(false);
      else input('close').click();
    }
  },{capture:true,signal});
  load(initial);
  return dispose;
}
