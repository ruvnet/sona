import { planes, locate } from './volume.js';

// The playback clock moves one position per tick. If rendering is slow, slow
// down instead of skipping over unseen slices.
export function nextFrame(position,count,direction){
  if(position<=0)direction=1;
  if(position>=count-1)direction=-1;
  return {position:position+direction,direction};
}

export function playback(step,request=requestAnimationFrame,cancel=cancelAnimationFrame){
  let handle=null,period=125,direction=1,last;
  const tick=time=>{
    if(handle===null)return;
    if(last==null)last=time;
    if(time-last>=period){
      last=time-Math.min((time-last)%period,period/2);
      direction=step(direction);
    }
    if(handle!==null)handle=request(tick);
  };
  return {
    get active(){return handle!==null},
    play(){if(handle===null){last=null;handle=request(tick)}},
    pause(){if(handle!==null)cancel(handle);handle=null},
    reset(){this.pause();direction=1},
    speed(fps){period=1000/fps;last=null}
  };
}

const inMillimetres = {m:1000,mm:1,'µm':.001};
export function spacing(volume){
  const factor=volume.reference?1:inMillimetres[volume.unit];
  if(!factor||!volume.step.every(n=>Number.isFinite(n)&&n>0))return null;
  return volume.step.map(step=>step*factor);
}

// Ruler endpoints are display grid sample centres. Empty corners of the
// bounding box for an oblique acquisition do not represent measured data.
export function rulerPoint(volume,plane,index,rect,clientX,clientY,boxCorner=false){
  const [u,v,w]=planes[plane].axes;
  const x=Math.floor((clientX-rect.left)*volume.dim[u]/rect.width);
  const y=volume.dim[v]-1-Math.floor((clientY-rect.top)*volume.dim[v]/rect.height);
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||y<0||x>=volume.dim[u]||y>=volume.dim[v])return null;
  if(boxCorner)return [x,y];
  const pos=[0,0,0];
  pos[u]=x;pos[v]=y;pos[w]=index;
  const id=locate(volume,...pos);
  return id<0||!Number.isFinite(volume.values[id])?null:[x,y];
}

export function distance(spacingMM,plane,a,b){
  const [u,v]=planes[plane].axes;
  return Math.hypot((a[0]-b[0])*spacingMM[u],(a[1]-b[1])*spacingMM[v]);
}

// The MNI sample has a zero background. Remove only exact zeros from the
// 3D locator. Keep every nonzero sample, regardless of window or tissue map.
export function locatorTexture(volume,plane,pos,src,dst){
  const [u,v,w]=planes[plane].axes;
  const width=volume.dim[u],height=volume.dim[v];
  const [dx,dy,dz]=[u,v,w].map(i=>volume.strides[i]);
  dst.set(src);
  for(let y=height-1, k=3;y>=0;y--){
    const row=y*dy+pos[w]*dz;
    for(let x=0;x<width;x++,k+=4)if(volume.values[row+x*dx]===0)dst[k]=0;
  }
}

// Three in-plane grid points. The middle point is the vertex. The common
// spatial unit cancels, but anisotropic pixel spacing must be respected.
export function angleDegrees(step,plane,a,b,c){
  const [u,v]=planes[plane].axes;
  if(![step[u],step[v]].every(n=>Number.isFinite(n)&&n>0))return null;
  const ax=(a[0]-b[0])*step[u],ay=(a[1]-b[1])*step[v];
  const cx=(c[0]-b[0])*step[u],cy=(c[1]-b[1])*step[v];
  if(!(ax||ay)||!(cx||cy))return null;
  const angle=Math.atan2(Math.abs(ax*cy-ay*cx),ax*cx+ay*cy)*180/Math.PI;
  return Number.isFinite(angle)?angle:null;
}

// The native scalar is read before any display transforms. Padding in the
// decoded working volume is nonfinite. Zero is a valid intensity.
function intensity(vol,index){
  if(index<0)return NaN;
  const raw=vol.values[index];
  if(!Number.isFinite(raw))return NaN;
  return raw*(vol.slope??1)+(vol.bias??0);
}

// Snap a drag or two taps to opposite corners of an axis aligned bounding
// box. Pixel centres on the boundary are included. The estimated area is
// the sum of valid displayed cell areas. Repeated native samples contribute
// to coverage but have a single vote in intensity statistics.
export function ellipseStats(vol,plane,depth,a,b){
  const [u,v,w]=planes[plane].axes;
  if(!Number.isInteger(depth)||depth<0||depth>=vol.dim[w]||
     ![...a,...b].every(Number.isInteger))return null;
  const cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2;
  const rx=Math.abs(a[0]-b[0])/2,ry=Math.abs(a[1]-b[1])/2;
  if(rx===0||ry===0)return null;
  const loX=Math.max(0,cx-rx),hiX=Math.min(vol.dim[u]-1,cx+rx);
  const loY=Math.max(0,cy-ry),hiY=Math.min(vol.dim[v]-1,cy+ry);
  const xyz=[0,0,0],stride=vol.strides;
  xyz[w]=depth;
  // Allocate only bitset pages touched by this particular reformat.
  const pages=stride?null:new Map();
  let n=0,validCells=0,excludedCells=0,mean=0,m2=0,min=Infinity,max=-Infinity;
  for(let y=loY;y<=hiY;y++){
    xyz[v]=y;
    const dy=(y-cy)/ry;
    const row=stride?depth*stride[w]+y*stride[v]:0;
    for(let x=loX;x<=hiX;x++){
      const dx=(x-cx)/rx;
      if(dx*dx+dy*dy>1+1e-12)continue;
      xyz[u]=x;
      const index=stride?row+x*stride[u]:locate(vol,...xyz);
      const value=intensity(vol,index);
      if(!Number.isFinite(value)){excludedCells++;continue}
      validCells++;
      if(pages){
        const page=index>>>12,byte=(index>>>3)&511,mask=1<<(index&7);
        let seen=pages.get(page);
        if(!seen){seen=new Uint8Array(512);pages.set(page,seen)}
        if(seen[byte]&mask)continue;
        seen[byte]|=mask;
      }
      n++;
      const delta=value-mean;
      mean+=delta/n;
      m2+=delta*(value-mean);
      min=Math.min(min,value);max=Math.max(max,value);
    }
  }
  if(!n||!Number.isFinite(mean)||!Number.isFinite(m2))return null;
  const mm=spacing(vol);
  const area=mm?mm[u]*mm[v]*validCells:null;
  return {n,mean,sd:Math.sqrt(Math.max(0,m2/n)),min,max,
    unit:vol.intensityUnit==='HU'?'HU':'intensity',
    areaMm2:Number.isFinite(area)?area:null,validCells,excludedCells};
}

// Keep the export schema independent of all DICOM and NIfTI fields. The
// geometry uses the same display grid as the crosshair and 1 based slice UI.
export function measurement(vol,type,axis,depth,points){
  if(!vol||!planes[axis]||!Array.isArray(points)||
      points.length!==(type==='angle'?3:2))return null;
  const [u,v,w]=planes[axis].axes;
  if(!Number.isInteger(depth)||depth<0||depth>=vol.dim[w])return null;
  for(const p of points){
    if(!Array.isArray(p)||p.length!==2||!p.every(Number.isInteger)||
       p[0]<0||p[0]>=vol.dim[u]||p[1]<0||p[1]>=vol.dim[v])return null;
    if(type!=='roi'){
      const xyz=[0,0,0];xyz[u]=p[0];xyz[v]=p[1];xyz[w]=depth;
      if(!Number.isFinite(intensity(vol,locate(vol,...xyz))))return null;
    }
  }
  const plane=vol.transform==='storage'?'IJK'[w]+' plane':planes[axis].name;
  const result={type,plane,slice:depth+1,points:points.map(([x,y])=>[x,y])};
  if(type==='roi'){
    result.stats=ellipseStats(vol,axis,depth,...points);
    if(!result.stats)return null;
  }else if(type==='distance'){
    const mm=spacing(vol);
    if(!mm)return null;
    result.distanceMm=distance(mm,axis,...points);
    if(!Number.isFinite(result.distanceMm)||result.distanceMm<=0)return null;
  }else if(type==='angle'){
    result.angleDeg=angleDegrees(vol.step,axis,...points);
    if(result.angleDeg===null)return null;
  }else return null;
  return result;
}
