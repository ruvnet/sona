import {locate, planes, rasterLayout} from './volume.js';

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
// Maximal X runs give the exact same six-connected component as individual
// voxels. Each run can only reach four other rows and only on overlapping X.
// In a fixed volume an eligible run is either entirely marked or unvisited.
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
  // Recycle 4 KiB blocks. A singleton uses one word, a longer run two.
  // The high bit denotes a second word. Native indices occupy at most 27 bits.
  const blocks=[], spare=[];
  let head=0,end=0,tail=0,touchesBoundary=false;
  const {values,slope,bias}=vol;
  function push(n){
    if((end&1023)===0)blocks[end>>>10]=spare.pop()||new Uint32Array(1024);
    blocks[end>>>10][end&1023]=n;
    end++;
  }
  function pop(){
    const block=blocks[head>>>10], n=block[head&1023];
    if((head&1023)===1023){
      spare.push(block);
      blocks[head>>>10]=null;
    }
    head++;
    return n;
  }
  function eligible(i){
    const value=values[i]*slope+bias;
    // Both thresholds were checked for finiteness, excluding NaN and infinities.
    return value>=lower && value<=upper;
  }
  function scan(first,last) {
    const row=first-first%nx, stop=row+nx-1;
    for(let i=first;i<=last;i++){
      const byte=mask[i>>>3];
      if(byte===255){i|=7;continue}
      if((byte&(1<<(i&7))) || !eligible(i))continue;
      let left=i,right=i;
      while(left>row && eligible(left-1))left--;
      while(right<stop && eligible(right+1))right++;
      tail+=right-left+1;
      if(tail>maxRegion)throw new Error(oversized);
      if(left===row || right===stop)touchesBoundary=true;
      const a=left>>>3,b=right>>>3;
      const lo=255<<(left&7),hi=255>>>(7-(right&7));
      if(a===b)mask[a]|=lo&hi;
      else {
        mask[a]|=lo;
        for(let j=a+1;j<b;j++)mask[j]=255;
        mask[b]|=hi;
      }
      if(left===right)push(left);
      else {push(left|0x80000000);push(right)}
      i=right;
    }
  }
  scan(start,start);
  let work=0;
  while(head<end){
    const code=pop(), first=code&0x7fffffff, last=code>>>31?pop():first;
    const row=first%xy;
    if(row>=nx)scan(first-nx,last-nx);else touchesBoundary=true;
    if(row<xy-nx)scan(first+nx,last+nx);else touchesBoundary=true;
    if(first>=xy)scan(first-xy,last-xy);else touchesBoundary=true;
    if(first<count-xy)scan(first+xy,last+xy);else touchesBoundary=true;
    work+=last-first+1;
    if(work>=4096){work=0;yield tail}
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
  const xyz=[0,0,0],stride=rasterLayout(vol);
  xyz[w]=pos[w];
  if(stride){
    const dx=stride[u],dy=stride[v],start=(stride[3]??0)+pos[w]*stride[w];
    for(let y=height-1,p=0;y>=0;y--){
      let i=start+y*dy;
      for(let x=0;x<width;x++,i+=dx,p+=4){
        if(mask[i>>>3]&(1<<(i&7)))tint(rgba,p);
      }
    }
    return;
  }
  for(let y=height-1,p=0;y>=0;y--){
    xyz[v]=y;
    for(let x=0;x<width;x++,p+=4){
      xyz[u]=x;
      const i=locate(vol,xyz[0],xyz[1],xyz[2]);
      if(i>=0 && mask[i>>>3]&(1<<(i&7)))tint(rgba,p);
    }
  }
}
function tint(rgba,p){
  rgba[p]=rgba[p]*.36+163;
  rgba[p+1]=rgba[p+1]*.36+50;
  rgba[p+2]=rgba[p+2]*.36+126;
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
      const until=performance.now()+4;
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
