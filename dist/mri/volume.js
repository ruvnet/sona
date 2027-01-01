// Standalone NIfTI 1 reader for scalar, single file volumes.
// Ordinary studies discard text and extensions. The optional callback verifies
// only the segmentation label dictionary in a bounded mask header.
export const limit = 128 * 1024 * 1024;
const types = new Map([[2,Uint8Array],[4,Int16Array],[8,Int32Array],[16,Float32Array],[64,Float64Array],[256,Int8Array],[512,Uint16Array],[768,Uint32Array]]);
const axes = [0,1,2];
const check = (valid, message) => { if (!valid) throw new Error(message); };
const sizeError = 'Choose a volume under 128 MiB after decompression.';
// Keep a bounded header and one output buffer in application code.
// Do not trust gzip length metadata. Continue reading to validate CRC and limit.
export async function readBlob(file,checkLabels=null) {
  check(file.size <= limit, sizeError);
  const first = new Uint8Array(await file.slice(0,352).arrayBuffer());
  if (first[0]!==31 || first[1]!==139) {
    const h=readHeader(first.buffer,file.size);
    if(checkLabels){
      check(h.start<=65536,'Expected a compact multilabel NIfTI header.');
      checkLabels(new Uint8Array(await file.slice(0,h.start).arrayBuffer()),h.le);
    }
    const data=await file.slice(h.start,h.end).arrayBuffer();
    check(data.byteLength===h.end-h.start,'Incomplete voxel buffer.');
    return finish(h,data);
  }
  check(typeof DecompressionStream!=='undefined','This browser needs an uncompressed .nii file.');
  const reader=file.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const header=new Uint8Array(checkLabels?65536:352);
  let bytes=0,h,payload;
  try{
    for(;;){
      let part;
      try{part=await reader.read()}catch{throw Error('Could not unpack this gzip file.')}
      if(part.done)break;
      const chunk=part.value,stop=bytes+chunk.byteLength;
      check(stop<=limit,sizeError);
      if(bytes<header.length)header.set(chunk.subarray(0,header.length-bytes),bytes);
      if(!h){
        if(stop>=352){
          h=readHeader(header.buffer,limit);
          if(checkLabels)check(h.start<=header.length,'Expected a compact multilabel NIfTI header.');
          payload=new Uint8Array(h.end-h.start);
        }
      }
      if(h && stop>h.start && bytes<h.end){
        const from=Math.max(h.start,bytes),to=Math.min(h.end,stop);
        payload.set(chunk.subarray(from-bytes,to-bytes),from-h.start);
      }
      bytes=stop;
    }
    check(h&&bytes>=h.end,'Truncated NIfTI data.');
    if(checkLabels)checkLabels(header.subarray(0,h.start),h.le);
    return finish(h,payload.buffer);
  }catch(error){
    await reader.cancel().catch(()=>{});
    throw error;
  }finally{reader.releaseLock()}
}

function quaternion(f, spacing) {
  let b=f(256), c=f(260), d=f(264);
  const sum=b*b+c*c+d*d;
  check(sum <= 1.00001, 'Invalid qform rotation.');
  let a = Math.sqrt(Math.max(0,1-sum));
  if (1-sum < 1e-7) {
    const s = Math.sqrt(sum);
    a=0; b/=s; c/=s; d/=s;
  }
  const rot=[
    [1-2*(c*c+d*d),2*(b*c-a*d),2*(b*d+a*c)],
    [2*(b*c+a*d),1-2*(b*b+d*d),2*(c*d-a*b)],
    [2*(b*d-a*c),2*(c*d+a*b),1-2*(b*b+c*c)]
  ];
  return rot.map(row=>row.map((v,i)=>v*spacing[i]*(i===2 && f(76)<0 ? -1 : 1)));
}

// Build an orthogonal RAS grid with the native spacing when axes are aligned.
// For oblique data compute a bounding grid, then invert once for sampling.
export function geometry(native, matrix, origin) {
  const [a,b,c,d,e,f,g,h,i] = matrix.flat();
  const det = a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
  const msg='Invalid spatial transform.';
  check(Number.isFinite(det) && det !== 0 && origin.every(Number.isFinite),msg);
  const inverse=[[e*i-f*h,c*h-b*i,b*f-c*e],[f*g-d*i,a*i-c*g,c*d-a*f],[d*h-e*g,b*g-a*h,a*e-b*d]].map(row=>row.map(v=>v/det));
  const first=[], step=[], dim=[];
  for (const axis of axes) {
    const spans=matrix[axis].map((v,n)=>v*(native[n]-1));
    const extent=spans.reduce((s,v)=>s+Math.abs(v),0);
    const voxels=extent*Math.hypot(...inverse.map(row=>row[axis]));
    check(Number.isFinite(voxels) && voxels>0,msg);
    dim.push(Math.min(1024,1+Math.ceil(voxels - 1e-5)));
    step.push(extent/(dim[axis]-1));
    first.push(spans.reduce((s,v)=>s+Math.min(0,v),0));
  }
  const coord=inverse.map(row=>[
    ...row.map((v,j)=>v*step[j]),
    row.reduce((s,v,j)=>s+v*first[j],0)
  ]);
  // Use direct integer strides when the input and display grids coincide.
  // Oblique or resized volumes always use the general inverse transform.
  const direct=coord.every((row,k)=>
    row.every((v,j)=>v===(j===k?1:0)) && dim[k]===native[k]);
  const mapped=coord.every(row=>row.slice(0,3).filter(v=>Math.abs(v)>1e-5).length===1&&
    row.every(v=>Math.abs(v-Math.round(v))<1e-5)&&row.slice(0,3).every(v=>Math.abs(v)<=1.00001));
  const nativeSpacing=axes.map(j=>Math.hypot(...matrix.map(row=>row[j])));
  check(nativeSpacing.every(n=>Number.isFinite(n)&&n>0)&&step.every(n=>Number.isFinite(n)&&n>0)
     && Math.abs(det)/(nativeSpacing[0]*nativeSpacing[1]*nativeSpacing[2])>1e-4,msg);
  return {dim,step,coord,voxelVolume:Math.abs(det),nativeSpacing, resampled:!mapped,
    matrix,origin,offset:first.map((v,j)=>v+origin[j]),
    strides:direct?[1,native[0],native[0]*native[1]]:null};
}

export function parseVolume(buffer) {
  const h=readHeader(buffer,buffer.byteLength);
  return finish(h,buffer.slice(h.start,h.end));
}
function readHeader(buffer,length) {
  check(length<=limit,sizeError);
  const bad='Choose a single NIfTI 1 file (.nii or .nii.gz).';
  check(buffer.byteLength>=352,bad);
  const view=new DataView(buffer);
  const le=view.getInt32(0,true)===348;
  check(view.getInt32(0,le)===348 && view.getUint32(344,false)===0x6e2b3100,bad);
  const int=p=>view.getInt16(p,le), f=p=>view.getFloat32(p,le);
  const rank=int(40);
  check(rank>=3 && rank<=7 && Array.from({length:rank-3},(_,idx)=>int(48+2*idx)).every(v=>v===1),'Choose a single 3D volume without a time series.');
  const native=axes.map(j=>int(42+j*2));
  check(native.every(v=>v>=2 && v<=1024),'Expected 2 to 1024 samples per axis.');
  const count=native[0]*native[1]*native[2];
  const T=types.get(int(70));
  check(T && T.BYTES_PER_ELEMENT*8===int(72),'Use a real scalar volume with 8, 16 or 32 bit integers or 32 or 64 bit floats.');
  const start=f(108), width=T.BYTES_PER_ELEMENT;
  check(Number.isInteger(start) && start>=352 && start%width===0 && start+count*width<=length,'Truncated or misaligned NIfTI data.');
  const pixel=axes.map(j=>f(80+4*j));
  const transform=int(254)>0?'sform':int(252)>0?'qform':'storage';
  let matrix, origin;
  if (transform==='sform') {
    matrix=axes.map(row=>axes.map(col=>f(280+16*row+4*col)));
    origin=axes.map(row=>f(292+16*row));
  } else {
    check(pixel.every(v=>Number.isFinite(v) && v>0),'Invalid voxel spacing.');
    matrix=transform==='qform'?quaternion(f,pixel):axes.map(row=>axes.map(col=>row===col?pixel[col]:0));
    origin=axes.map(row=>transform==='qform'?f(268+4*row):0);
  }
  const grid=geometry(native,matrix,origin);
  const hasScale=Number.isFinite(f(112)) && f(112)!==0;
  const slope=hasScale?f(112):1,bias=hasScale?f(116):0;
  check(Number.isFinite(bias),'Invalid intensity scale.');
  const unit=['','m','mm','µm'][view.getUint8(123)&7]||'';
  // Discard all header text and extensions before returning to the viewer.
  const spaceCode=transform==='storage'?0:int(transform==='sform'?254:252);
  return {start,end:start+count*width,T,width,le,base:{native,slope,bias,unit,transform,spaceCode,...grid}};
}
function finish({T,width,le,base},buffer) {
  const values=new T(buffer);
  const {slope,bias}=base,count=values.length;
  const cpuLittle=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
  if (le!==cpuLittle && width>1) {
    const bytes=new Uint8Array(buffer);
    for(let n=0;n<bytes.length;n+=width) for(let k=0;k<width/2;k++){
      const l=n+k,r=n+width-k-1,tmp=bytes[l];bytes[l]=bytes[r];bytes[r]=tmp;
    }
  }
  const stride=Math.max(1,Math.ceil(count/50000));
  const all=new Float64Array(Math.ceil(count/stride));
  let length=0;
  for(let j=0;j<count;j+=stride){
    const n=values[j]*slope+bias;
    if (Number.isFinite(n)) all[length++]=n;
  }
  check(length,'No finite voxel values found.');
  const samples=all.subarray(0,length).sort();
  let low=samples[Math.floor(length*0.001)],high=samples[Math.floor(length*0.999)];
  if(low===high){low=samples[0];high=samples.at(-1);}
  if(low===high){low-=0.5;high+=0.5;}
  return {...base,values,low,high};
}

export function locate(vol,x,y,z) {
  const [a,b,c]=vol.coord;
  const i=Math.round(a[0]*x+a[1]*y+a[2]*z+a[3]);
  const j=Math.round(b[0]*x+b[1]*y+b[2]*z+b[3]);
  const k=Math.round(c[0]*x+c[1]*y+c[2]*z+c[3]);
  const [w,h,d]=vol.native;
  return i<0 || i>=w || j<0 || j>=h || k<0 || k>=d ? -1 : i+w*(j+h*k);
}
export const planes=[
  {name:'Axial',axes:[0,1,2],sides:'LRAP',ink:'#56e7ff'},
  {name:'Coronal',axes:[0,2,1],sides:'LRSI',ink:'#7cf5c1'},
  {name:'Sagittal',axes:[1,2,0],sides:'PASI',ink:'#c5a4ff'}
];
// A signed axis permutation can use flat indices without copying the image.
// Prove that every native coordinate rounds to the same integer as locate().
// The sum bounds absolute error over all corners, well below a half voxel.
// This only optimizes display sampling. Preserve the original physical affine.
export function rasterLayout(vol) {
  if(vol.strides)return vol.strides;
  if(vol.resampled!==false || !vol.native || !vol.coord)return null;
  const stride=[0,0,0,0];
  let pitch=1;
  for(let k=0;k<3;k++){
    const row=vol.coord[k];
    const axis=row.findIndex((n,j)=>j<3 && Math.abs(n)>.5);
    if(axis<0 || stride[axis] || vol.native[k]!==vol.dim[axis])return null;
    const sign=Math.sign(row[axis]);
    const shift=sign<0 ? vol.native[k]-1 : 0;
    let bound=Math.abs(row[3]-shift);
    for(let j=0;j<3;j++)bound+=Math.abs(row[j]-(j===axis?sign:0))*(vol.dim[j]-1);
    if(!(bound<1e-5))return null;
    stride[axis]=sign*pitch;
    stride[3]+=shift*pitch;
    pitch*=vol.native[k];
  }
  return stride;
}
export function pixels(vol,plane,position,brightness,contrast,map,alpha,out) {
  const [u,v,w]=planes[plane].axes;
  const width=vol.dim[u],height=vol.dim[v];
  const range=vol.high-vol.low;
  const scale=255*contrast/range;
  const gain=scale*vol.slope;
  const base=127.5+brightness*255+scale*(vol.bias-(vol.low+vol.high)/2);
  const xyz=[0,0,0];xyz[w]=position[w];
  const stride=rasterLayout(vol);
  const start=stride?(stride[3]??0)+position[w]*stride[w]:0;
  const red=map?.key==='gm'?255:34,green=map?.key==='gm'?133:212,blue=map?.key==='gm'?63:255;
  const data=out||new Uint8ClampedArray(width*height*4);
  let p=0;
  for(let y=height-1;y>=0;y--){
    xyz[v]=y;
    const row=stride?start+y*stride[v]:0;
    for(let x=0;x<width;x++){
      xyz[u]=x;
      const n=stride?row+x*stride[u]:locate(vol,xyz[0],xyz[1],xyz[2]);
      const gray=n<0?0:Math.min(255,Math.max(0,base+gain*vol.values[n]));
      const opacity=n>=0 && map ? map.values[n]*alpha/255 : 0;
      const g=gray*(1-opacity);
      data[p++]=g+red*opacity;
      data[p++]=g+green*opacity;
      data[p++]=g+blue*opacity;
      data[p++]=255;
    }
  }
  return data;
}
