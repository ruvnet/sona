import {locate, planes} from './volume.js';

export const maxRegion = 2_000_000;
const maxSamples = 128 * 1024 * 1024;
const oversized = 'More than 2,000,000 voxels. No mask created. Narrow the interval.';
const units = new Set(['m','mm','µm']);
const intensity = (vol,index) => index < 0 ? NaN : vol.values[index]*vol.slope + vol.bias;
const indexOf = (vol,pos) => !vol || !pos || pos.length!==3 ||
  !pos.every((p,k)=>Number.isInteger(p) && p>=0 && p<vol.dim[k]) ? -1 : locate(vol,...pos);
const ijk = (vol,n) => [n%vol.native[0], Math.floor(n/vol.native[0])%vol.native[1],
  Math.floor(n/(vol.native[0]*vol.native[1]))];

// Native voxels only. A displayed voxel can repeat or omit a native sample.
// One membership bit per native voxel. Only accepted voxels enter the queue.
// Rejected neighbours can be checked again, at most once per adjacent face.
export function* growRegion(vol,pos,lower,upper) {
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower>upper)
    throw new Error('Enter both bounds with minimum at or below maximum.');
  if (!vol || vol.native?.length!==3 || !vol.native.every(d=>Number.isInteger(d) && d>0))
    throw new Error('A valid 3D volume is required.');
  const [nx,ny,nz]=vol.native;
  const xy=nx*ny, count=xy*nz;
  if (count>maxSamples || vol.values.length!==count)
    throw new Error('Unsupported volume size. No mask created.');
  const start=indexOf(vol,pos), seedValue=intensity(vol,start);
  if (!Number.isFinite(seedValue)) throw new Error('Move the crosshair to a finite voxel.');
  if (seedValue<lower || seedValue>upper) throw new Error('The seed value is outside the interval.');
  const mask=new Uint8Array(Math.ceil(count/8));
  const queue=new Uint32Array(Math.min(maxRegion,count));
  let tail=0, touchesBoundary=false;
  function visit(i) {
    const b=i>>>3, bit=1<<(i&7);
    if (mask[b]&bit) return;
    const value=intensity(vol,i);
    if (!Number.isFinite(value) || value<lower || value>upper) return;
    if (tail>=maxRegion) throw new Error(oversized);
    mask[b]|=bit;
    queue[tail++]=i;
  }
  visit(start);
  for (let head=0;head<tail;head++) {
    const i=queue[head], x=i%nx, y=Math.floor(i/nx)%ny;
    if (x>0) visit(i-1); else touchesBoundary=true;
    if (x<nx-1) visit(i+1); else touchesBoundary=true;
    if (y>0) visit(i-nx); else touchesBoundary=true;
    if (y<ny-1) visit(i+nx); else touchesBoundary=true;
    if (i>=xy) visit(i-xy); else touchesBoundary=true;
    if (i<count-xy) visit(i+xy); else touchesBoundary=true;
    if ((head&8191)===8191) yield tail;
  }
  // Voxel volume is supplied by the native affine, never the resampled grid.
  const estimate=vol.voxelVolume*tail;
  const measured=units.has(vol.unit) && Number.isFinite(vol.voxelVolume) &&
    Number.isFinite(estimate) && estimate>0;
  return {mask, stats:{method:'6 connected native voxels',seed:ijk(vol,start),seedValue,
    lower,upper,voxelCount:tail,volume:measured?estimate:null,unit:measured?vol.unit+'³':null,
    touchesBoundary}};
}

// Paint the same display grid and orientation as volume.pixels. Preserve alpha.
// Locator textures inherit the result when the parent consumes the pane RGBA.
export function blendRegion(vol,plane,pos,rgba,mask) {
  const [u,v,w]=planes[plane].axes;
  const width=vol.dim[u],height=vol.dim[v];
  const xyz=[0,0,0],stride=vol.strides;
  xyz[w]=pos[w];
  for (let y=height-1,p=0;y>=0;y--) {
    xyz[v]=y;
    const row=stride?y*stride[v]+pos[w]*stride[w]:0;
    for (let x=0;x<width;x++,p+=4) {
      xyz[u]=x;
      const i=stride?row+x*stride[u]:locate(vol,...xyz);
      if (i<0 || !(mask[i>>>3]&(1<<(i&7)))) continue;
      rgba[p]=rgba[p]*.36+163;
      rgba[p+1]=rgba[p+1]*.36+50;
      rgba[p+2]=rgba[p+2]*.36+126;
    }
  }
}

const display = n => Number.isFinite(+n.toPrecision(6)) ? String(+n.toPrecision(6)) : String(n);
export function createRegion(root,signal,schedule) {
  const panel=root.id==='region'?root:root.querySelector('#region');
  panel.innerHTML=`
    <form class="regionForm" novalidate>
      <div class="regionHelp">Choose a seed with the crosshair and set the range. Growth follows shared voxel faces and can cross tissue boundaries.</div>
      <div class="regionSeed"></div>
      <div class="regionFields">
        <label>Minimum<input name="lower" type="number" required step="any" autocomplete="off"></label>
        <label>Maximum<input name="upper" type="number" required step="any" autocomplete="off"></label>
      </div>
      <button type="button" class="regionExact">Use exact seed value</button>
      <div class="regionActions">
        <button type="submit" class="regionStart">Segment</button>
        <button type="button" class="regionClear">Clear</button>
      </div>
      <div class="regionMessage" role="status" aria-live="polite"></div>
      <label class="regionVisible" hidden><input type="checkbox" checked> Show mask</label>
    </form>`;
  const $=selector=>panel.querySelector(selector);
  const form=$('.regionForm'), lower=$('[name=lower]'),upper=$('[name=upper]');
  const seed=$('.regionSeed'),clear=$('.regionClear'),run=$('.regionStart'),exact=$('.regionExact');
  const message=$('.regionMessage'),visible=$('.regionVisible'),toggle=$('.regionVisible input');
  let volume=null,position=null,job=null,frame=null,result=null,revision=0;
  const listen=(el,type,callback)=>el.addEventListener(type,callback,{signal});
  function status(text,warning=false) {
    message.textContent=text;
    message.classList.toggle('warn',warning);
  }
  function update(pos) {
    position=pos;
    const n=indexOf(volume,pos), val=intensity(volume,n);
    const ok=Number.isFinite(val);
    const label=ok?'Seed IJK '+ijk(volume,n).join(', ')+' · '+display(val)+(volume.intensityUnit==='HU'?' HU':'')
      :volume?'Choose a voxel inside the scan.':'Open a 3D volume first.';
    if(seed.textContent!==label)seed.textContent=label;
    const title=ok?'Native IJK from zero. Intensity '+val:'';
    if (seed.title!==title)seed.title=title;
    lower.disabled=upper.disabled=!volume || !!job;
    run.disabled=exact.disabled=!ok || !!job;
    clear.disabled=!job && !result && !lower.value && !upper.value;
    const action=job?'Cancel':'Clear';
    if (clear.textContent!==action)clear.textContent=action;
    visible.hidden=!result;
  }
  function changed(){
    revision++;
    update(position);
    schedule();
  }
  function cancel(){
    if(frame!==null)cancelAnimationFrame(frame);
    job=null;frame=null;
  }
  function clearMask(inputs){
    cancel();result=null;
    if(inputs)lower.value=upper.value='';
    toggle.checked=true;
    status('');
    changed();
  }
  function step(){
    frame=null;
    if(!job || signal.aborted)return;
    try {
      const until=performance.now()+7;
      let next;
      do {
        next=job.next();
      } while (!next.done && performance.now()<until);
      if(!next.done){
        status('Growing · '+next.value.toLocaleString('en-US')+' voxels');
        frame=requestAnimationFrame(step);
        return;
      }
      result=next.value;
      const s=result.stats;
      const amount=s.volume===null?'Volume unavailable. Check units and spacing.'
        :'Estimated volume '+display(s.volume)+' '+s.unit;
      const locatorLimit=volume.reference && s.lower<=0 && s.upper>=0?'\nThe 3D locator hides zero values.':'';
      const boundary=s.touchesBoundary?'\nTouches scan boundary. The region may extend outside the scan.':'';
      status(s.voxelCount.toLocaleString('en-US')+' voxels\n'+amount+'\nMask seed '+s.seed.join(', ')+boundary+locatorLimit,s.touchesBoundary);
    } catch(err) {
      result=null;
      status(err instanceof RangeError?'Memory limit reached. No mask created.':err.message,true);
    }
    job=null;
    changed();
  }
  listen(form,'submit',e=>{
    e.preventDefault();
    if(job || !volume || !position)return;
    result=null;
    toggle.checked=true;
    job=growRegion(volume,[...position],lower.valueAsNumber,upper.valueAsNumber);
    status('Growing region…');
    changed();
    frame=requestAnimationFrame(step);
  });
  listen(exact,'click',()=>{
    const value=intensity(volume,indexOf(volume,position));
    if(!Number.isFinite(value))return;
    lower.value=upper.value=String(value);
    clearMask(false);
  });
  for(const input of [lower,upper])listen(input,'input',()=>clearMask(false));
  listen(clear,'click',()=>clearMask(!job));
  listen(toggle,'change',changed);
  signal.addEventListener('abort',()=>{cancel();result=null;volume=null;position=null},{once:true});
  update(null);
  return {
    reset(vol,pos){volume=vol;position=pos;clearMask(true)},
    currentMask:()=>result?.mask,
    key:()=>revision,
    blend(plane,pos,rgba){
      if(result && toggle.checked)blendRegion(volume,plane,pos,rgba,result.mask);
      return rgba;
    },
    state(){
      if(!result)return null;
      return {...result.stats,seed:[...result.stats.seed],visible:toggle.checked};
    },
    update
  };
}
