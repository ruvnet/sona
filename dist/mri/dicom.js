// Narrow Part 10 profile for local educational viewing. No codecs, filenames,
// free text, remote pixel sources or references to external objects.
import {geometry,limit} from './volume.js';

const messages={
  header:'Choose complete DICOM Part 10 files with valid file metadata.',
  encoding:'Use uncompressed DICOM with explicit or implicit VR Little Endian.',
  sequence:'Use files with defined length elements and native pixel data.',
  data:'A DICOM element is missing, malformed or outside the supported profile.',
  profile:'Choose one original, primary, single frame CT or MR stack.',
  pixels:'Expected native 16 bit MONOCHROME2 pixels with a supported stored depth.',
  units:'Unsupported or inconsistent DICOM intensity calibration.',
  count:'Select 2 to 1024 slices from one series.',
  size:'Limit the DICOM selection and decoded volume to 128 MiB each, with at most 8 MiB per file.',
  mixed:'Select a single acquisition with matching study, series, frame and geometry.',
  spacing:'Use complete, evenly spaced, parallel slices without gaps, repeats or tilt.',
  empty:'The selected series has no usable image values.',
  read:'Could not read this DICOM series on this device.'
};
class SeriesError extends Error {}
function requireField(ok,code='data'){if(!ok)throw new SeriesError(messages[code]);}
const implicit='1.2.840.10008.1.2',explicit=implicit+'.1';
const classUID={CT:'1.2.840.10008.5.1.4.1.1.2',MR:'1.2.840.10008.5.1.4.1.1.4'};
const shortVR=new Set('AE AS AT CS DA DS DT FD FL IS LO LT PN SH SL SS ST TM UI UL US'.split(' '));
const longVR=new Set('OB OD OF OL OV OW SQ SV UC UN UR UT UV'.split(' '));
const axis=[0,1,2];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const normalize=a=>{const l=Math.hypot(...a);return a.map(v=>v/l);};
const ras=([x,y,z])=>[-x,-y,z];
const near=(x,y,tol)=>Math.abs(x-y)<=tol;
const equal=(a,b,tol)=>a.every((v,j)=>near(v,b[j],tol));
const numberRE=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const uidRE=/^[012](?:\.(?:0|[1-9][0-9]*))+$/;
const decoder=new TextDecoder('ascii');

// Parse only ordered top level elements. Do not descend into unrelated nested
// datasets, and never search for byte patterns inside unknown fields.
function fieldsOf(buffer,n){
  const view=new DataView(buffer);
  const partial=view.byteLength<n;
  const u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true);
  requireField(n>=144&&view.getUint32(128)===0x4449434d,'header');
  const fields=new Map();
  let p=132,previous=0;
  function element(isExplicit,end,meta){
    requireField(p+8<=end && fields.size<16384);
    const group=u16(p),tag=group*65536+u16(p+2);
    requireField(tag>previous && (meta?group===2:group>=8 && group<0xfffe));
    previous=tag;
    p+=4;
    let vr=null,length;
    if(isExplicit){
      vr=String.fromCharCode(view.getUint8(p),view.getUint8(p+1));
      if(shortVR.has(vr)){length=u16(p+2);p+=4;}
      else {
        requireField(longVR.has(vr)&&p+8<=end&&u16(p+2)===0);
        length=u32(p+4);p+=8;
      }
    }else{length=u32(p);p+=4;}
    // Deliberately exclude undefined length sequences and encapsulated pixels.
    requireField(length!==0xffffffff,'sequence');
    requireField(!(length&1) && length<=end-p);
    fields.set(tag,{vr,p,length});p+=length;
  }
  const has=tag=>fields.has(tag);
  function get(tag,vr,len){
    const a=fields.get(tag);
    requireField(a && (!a.vr || a.vr===vr) && (len===undefined||a.length===len));
    return a;
  }
  function text(tag,vr){
    const a=get(tag,vr);
    requireField(a.length<=(vr==='UI'?64:512));
    const str=decoder.decode(new Uint8Array(buffer,a.p,a.length));
    if(vr==='UI'){
      const value=str.replace(/\x00$/,'');
      requireField(uidRE.test(value));
      return value;
    }
    requireField(/^[ -~]*$/.test(str));
    return str.trim();
  }
  function numbers(tag,count=1,vr='DS'){
    const parts=text(tag,vr).split('\\');
    requireField(parts.length===(count??parts.length) && parts.length<=16);
    return parts.map(raw=>{
      const s=raw.trim();
      requireField(vr==='IS'?s.length<=12&&/^[+-]?\d+$/.test(s):s.length<=16&&numberRE.test(s));
      const v=Number(s);
      requireField(Number.isFinite(v) && (vr!=='IS'||(v>=-2147483648 && v<=2147483647)));
      return v;
    });
  }
  function scalar(tag,signed=false){
    const pos=get(tag,signed?'SS':'US',2).p;
    return signed?view.getInt16(pos,true):u16(pos);
  }
  element(true,n,true);
  const groupLength=u32(get(0x00020000,'UL',4).p);
  const end=p+groupLength;
  requireField(end<n && groupLength<=65536,'header');
  if(end>view.byteLength)return null;
  while(p<end)element(true,end,true);
  requireField((view.getUint8(get(0x00020001,'OB',2).p+1)&1)===1,'header');
  const syntax=text(0x00020010,'UI');
  requireField(syntax===explicit||syntax===implicit,'encoding');
  text(0x00020012,'UI');
  while(p<n){
    // A bounded prefix is sufficient only if every header fits and the final
    // element is exactly the declared native pixel payload. Any other partial
    // input is parsed in full, including fields following Pixel Data.
    if(partial && p+12>view.byteLength)return null;
    element(syntax===explicit,n,false);
    if(p>view.byteLength && (p!==n || previous!==0x7fe00010))return null;
  }
  requireField(text(0x00020002,'UI')===text(0x00080016,'UI') &&
    text(0x00020003,'UI')===text(0x00080018,'UI'),'header');
  return {get,has,text,numbers,scalar,syntax};
}

function header(buffer,count,size=buffer.byteLength){
  const fields=fieldsOf(buffer,size);
  if(!fields)return null;
  const {get,has,text,numbers,scalar,syntax}=fields;
  const uid=t=>text(t,'UI');
  const cs=(t,fallback='')=>has(t)?text(t,'CS'):fallback;
  const ds=(t,fallback)=>has(t)?numbers(t)[0]:fallback;
  const int=t=>numbers(t,1,'IS')[0];
  const optional=(t,vr)=>has(t)&&text(t,vr)!==''?numbers(t,1,vr)[0]:null;
  const modality=cs(0x00080060);
  const ct=modality==='CT';
  requireField((ct||modality==='MR')&&uid(0x00080016)===classUID[modality],'profile');
  const imageType=cs(0x00080008).split('\\').map(s=>s.trim());
  requireField(imageType[0]==='ORIGINAL'&&imageType[1]==='PRIMARY'&&
    (ct?imageType[2]==='AXIAL':['','M','OTHER','MAGNITUDE'].includes(imageType[2]??'')) &&
    !imageType.some(v=>/MOSAIC|LOCALIZER|SCOUT|PROJECTION|DIFFUSION|VMI|MAT_SPECIFIC|MAT_REMOVED|MAT_FRACTION|EFF_ATOMIC|ELECTRON_DENSITY/.test(v)),'profile');
  requireField(cs(0x00102210,'BIPED')==='BIPED'&&cs(0x00189361,'NO')==='NO'&&
    cs(0x00282110,'00')==='00'&&cs(0x00280301,'NO')==='NO','profile');
  // Enhanced, multi-energy, remote, floating point, or LUT-dependent pixels.
  const excluded=[0x00189362,0x00280006,0x00283000,0x00283010,0x00287fe0,
    0x00409096,0x20500010,0x52009229,0x52009230,0x7fe00008,0x7fe00009];
  requireField(!excluded.some(has)&&cs(0x20500020,'IDENTITY')==='IDENTITY'&&cs(0x00281056,'LINEAR')==='LINEAR','profile');
  for(const t of [0x00280008,0x00200105,0x00181090])if(has(t))requireField(int(t)===1,'profile');
  for(const t of [0x00201002,0x00201209])if(has(t))requireField(int(t)===count,'spacing');
  const rows=scalar(0x00280010),cols=scalar(0x00280011);
  const stored=scalar(0x00280101),repr=scalar(0x00280103);
  requireField(rows>=2&&cols>=2&&rows<=1024&&cols<=1024&&
    scalar(0x00280002)===1&&cs(0x00280004)==='MONOCHROME2'&&scalar(0x00280100)===16&&
    stored>=(ct?12:8)&&stored<=16&&scalar(0x00280102)===stored-1&&(repr===0||repr===1),'pixels');
  const pixelOffset=get(0x7fe00010,'OW',2*rows*cols).p;
  const type=has(0x00281054)?text(0x00281054,'LO'):'';
  const calibrated=has(0x00281053);
  requireField(calibrated===has(0x00281052)&&(!ct||calibrated)&&
    (ct?(!has(0x00281054)||type==='HU'):['','US'].includes(type)),'units');
  const slope=ds(0x00281053,1),bias=ds(0x00281052,0);
  requireField(slope>=1e-8&&slope<=1e6&&Math.abs(bias)<=1e9,'units');
  const signed=repr===1;
  let padding=null;
  if(has(0x00280120)){
    const from=scalar(0x00280120,signed),to=has(0x00280121)?scalar(0x00280121,signed):from;
    const min=signed?-(2**(stored-1)):0;
    requireField(from>=min&&from<=to&&to<min+2**stored,'pixels');
    padding=[from,to];
  }else requireField(!has(0x00280121),'pixels');
  let window;
  if(has(0x00281050)||has(0x00281051)){
    const centers=numbers(0x00281050,null),widths=numbers(0x00281051,null);
    requireField(centers.length===widths.length && centers.every(v=>Math.abs(v)<=1e12) &&
      widths.every(v=>v>=1&&v<=1e12),'units');
    window={center:centers[0],width:widths[0]};
  }
  const study=uid(0x0020000d),series=uid(0x0020000e),frame=uid(0x00200052),instance=uid(0x00080018);
  requireField(new Set([study,series,frame,instance]).size===4,'mixed');
  const number=int(0x00200013);
  const pos=numbers(0x00200032,3),orient=numbers(0x00200037,6),spacing=numbers(0x00280030,2);
  const thick=optional(0x00180050,'DS'),gap=optional(0x00180088,'DS');
  const x=orient.slice(0,3),y=orient.slice(3);
  requireField(Math.abs(optional(0x00181120,'DS')??0)<=.001,'spacing');
  requireField(pos.every(v=>Math.abs(v)<=1e5)&&spacing.every(v=>v>=.001&&v<=100)&&
    near(Math.hypot(...x),1,1e-4)&&near(Math.hypot(...y),1,1e-4)&&near(dot(x,y),0,1e-4)&&
    (thick===null||(thick>0&&thick<=1000))&&(gap===null||(gap>=.001&&gap<=1000)),'spacing');
  const match=[syntax,study,series,frame,modality,imageType,rows,cols,stored,signed,type,calibrated,
    thick,gap,padding,optional(0x00200011,'IS'),optional(0x00200012,'IS'),optional(0x00200100,'IS'),
    optional(0x00180086,'IS'),optional(0x00180081,'DS'),optional(0x00180080,'DS'),optional(0x00181060,'DS')];
  return {signature:JSON.stringify(match),modality,instance,number,pos,orient,spacing,gap,
    rows,cols,stored,signed,padding,window,slope,bias,pixelOffset};
}

function layout(list){
  const ref=list[0];
  const x=normalize(ref.orient.slice(0,3)),y=normalize(ref.orient.slice(3));
  const normal=normalize(cross(x,y));
  const instances=new Set(),numbers=new Set();
  for(const slice of list){
    requireField(slice.signature===ref.signature&&equal(slice.orient,ref.orient,1e-5)&&
      equal(slice.spacing,ref.spacing,1e-6),'mixed');
    requireField(!instances.has(slice.instance)&&!numbers.has(slice.number),'spacing');
    instances.add(slice.instance);numbers.add(slice.number);
    slice.projection=dot(slice.pos,normal);
  }
  requireField(Math.max(...numbers)-Math.min(...numbers)+1===list.length,'spacing');
  list.sort((a,b)=>a.projection-b.projection);
  const first=list[0],step=(list.at(-1).projection-first.projection)/(list.length-1);
  requireField(step>=.001&&step<=1000,'spacing');
  const tolerance=Math.min(.01,step*.005);
  if(ref.gap!==null)requireField(near(ref.gap,step,tolerance),'spacing');
  for(let j=1;j<list.length;j++){
    const here=list[j];
    const ideal=first.pos.map((v,k)=>v+normal[k]*step*j);
    requireField(equal(ideal,here.pos,tolerance)&&near(here.projection-list[j-1].projection,step,tolerance),'spacing');
  }
  const native=[ref.cols,ref.rows,list.length];
  const matrix=axis.map(k=>[x[k]*ref.spacing[1],y[k]*ref.spacing[0],normal[k]*step].map(v=>k<2?-v:v));
  const grid=geometry(native,matrix,ras(first.pos));
  return {native,...grid};
}

const littleEndian=new Uint8Array(new Uint16Array([1]).buffer)[0]===1;
const prefix=8192;
function unpackUniform(values,offset,buffer,per,mask,sign){
  if(littleEndian){
    // Use the typed copy only when every stored bit is meaningful.
    if(mask===65535){
      const words=sign?new Int16Array(buffer):new Uint16Array(buffer);
      values.set(words,offset);
    }else{
      const words=new Uint16Array(buffer);
      for(let i=0;i<per;i++)values[offset+i]=((words[i]&mask)^sign)-sign;
    }
  }else{
    const view=new DataView(buffer);
    for(let i=0;i<per;i++)values[offset+i]=((view.getUint16(i*2,true)&mask)^sign)-sign;
  }
}

async function assemble(files,signal,onProgress){
  const check=()=>{if(signal?.aborted)throw new DOMException('Import cancelled.','AbortError');};
  const report=fraction=>{check();onProgress?.(fraction);check();};
  check();
  requireField(files?.length>=2&&files.length<=1024,'count');
  const inputs=Array.from(files);
  let bytes=0;
  for(const file of inputs){
    requireField(file instanceof Blob&&file.size<=8*1024*1024,'size');
    bytes+=file.size;
  }
  requireField(bytes<=limit,'size');
  report(0);
  // Keep small descriptors only. Read pixels after sorting, without retaining
  // full input buffers or a second volume-sized permutation.
  const list=[];
  for(const file of inputs){
    let info;
    if(file.size>prefix){
      const data=await file.slice(0,prefix).arrayBuffer();check();
      requireField(data.byteLength===prefix,'read');
      info=header(data,inputs.length,file.size);
    }
    if(!info){
      const data=await file.arrayBuffer();check();
      info=header(data,inputs.length);
    }
    list.push({...info,file});
    report(.5*list.length/inputs.length);
    if(list.length%64===0){await new Promise(resolve=>setTimeout(resolve,0));check();}
  }
  const spatial=layout(list),first=list[0];
  const per=first.cols*first.rows,total=per*list.length;
  const vary=list.some(s=>s.slope!==first.slope||s.bias!==first.bias);
  const T=vary?Float64Array:first.padding?Float32Array:first.signed?Int16Array:Uint16Array;
  requireField(total*T.BYTES_PER_ELEMENT<=limit,'size');
  const values=new T(total);
  const slope=vary?1:first.slope,bias=vary?0:first.bias;
  const stride=Math.max(1,Math.ceil(total/50000));
  const samples=new Float64Array(Math.ceil(total/stride));
  const uniform=!first.padding&&!vary;
  let sampleCount=0;
  let min=Infinity,max=-Infinity,valid=0;
  const mask=(1<<first.stored)-1,sign=first.signed?1<<(first.stored-1):0;
  for(let index=0;index<list.length;index++){
    const s=list[index];
    const data=await s.file.slice(s.pixelOffset,s.pixelOffset+2*per).arrayBuffer();check();
    requireField(data.byteLength===2*per,'pixels');
    const offset=index*per;
    if(uniform){
      unpackUniform(values,offset,data,per,mask,sign);
      valid+=per;
      // All source voxels are finite and usable. Visit just the original
      // global sample positions, even when a stride crosses slice boundaries.
      while(sampleCount*stride<valid){
        samples[sampleCount]=values[sampleCount*stride]*slope+bias;
        sampleCount++;
      }
    }else{
      const view=new DataView(data);
      for(let i=0;i<per;i++){
        const raw=((view.getUint16(i*2,true)&mask)^sign)-sign;
        const dest=offset+i;
        if(s.padding && raw>=s.padding[0]&&raw<=s.padding[1]){values[dest]=NaN;continue;}
        values[dest]=vary?raw*s.slope+s.bias:raw;
        const v=values[dest]*slope+bias;
        if(valid++%stride===0)samples[sampleCount++]=v;
        if(v<min)min=v;if(v>max)max=v;
      }
    }
    report(.5+.49*(index+1)/list.length);
    if(index%16===15){await new Promise(resolve=>setTimeout(resolve,0));check();}
  }
  requireField(valid>0,'empty');
  samples.subarray(0,sampleCount).sort();
  let low=samples[Math.floor(sampleCount*.001)],high=samples[Math.floor(sampleCount*.999)];
  if(low===high){
    if(uniform){
      // Rare flat sampled range: recover exact extrema, including unsampled values.
      for(let i=0;i<total;i++){
        const v=values[i]*slope+bias;
        if(v<min)min=v;if(v>max)max=v;
      }
    }
    low=min;high=max;
  }
  if(low===high){low-=.5;high+=.5;}
  const volume={...spatial,values,slope,bias,low,high,unit:'mm',spaceCode:1,transform:'DICOM',format:'DICOM',
    modality:first.modality,intensityUnit:first.modality==='CT'?'HU':''};
  if(first.window && list.every(s=>s.window?.center===first.window.center&&s.window.width===first.window.width))volume.window=first.window;
  report(1);
  return volume;
}
export async function readSeries(files,{signal,onProgress}={}){
  try{return await assemble(files,signal,onProgress);}
  catch(err){
    if(signal?.aborted)throw new DOMException('Import cancelled.','AbortError');
    if(err instanceof SeriesError)throw err;
    throw new SeriesError(messages.read);
  }
}
