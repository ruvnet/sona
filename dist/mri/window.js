// DICOM PS3.3 C.11.2.1.2.1, LINEAR. Intensity units come from the decoder.
// Windowing never modifies the volume, coordinates or tissue map values.
import {planes,locate,rasterLayout} from './volume.js'

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
const bounded=v=>Number.isFinite(v)&&Math.abs(v)<1e300
const compact=n=>Number(n.toPrecision(9))
const fit=(lo,hi)=>({width:hi-lo+1,center:(hi+lo+1)/2})
const ctPresets=[
  ['brain','CT brain',80,40],
  ['chest','CT chest',400,40],
  ['lungs','CT lungs',1500,-400],
  ['bone','CT bone',1500,300],
  ['abdomen','CT abdomen',400,60],
  ['angio','CT angio',600,300]
]

// Deterministic, stratified samples avoid expensive full-volume processing.
// Log counts retain small nonzero peaks alongside large background modes.
export function windowModel(vol) {
  const values=vol.values, slope=vol.slope??1, bias=vol.bias??0
  const step=Math.max(1,values.length/65536)
  const pool=new Float64Array(Math.min(65536,values.length))
  let used=0
  for(let j=0;j<pool.length;j++) {
    const raw=values[Math.floor((j+.5)*step)]
    if(raw===vol.padding)continue
    const value=raw*slope+bias
    if(bounded(value))pool[used++]=value
  }
  const samples=pool.subarray(0,used).sort()
  const pct=f=>samples[Math.floor((samples.length-1)*f)]
  let lo=vol.low,hi=vol.high
  if(!bounded(lo)||!bounded(hi)||lo>=hi||Number.isFinite(vol.padding)) {
    lo=pct(.001)??0;hi=pct(.999)??1
    if(!(hi>lo)){lo=pct(0)??0;hi=pct(1)??1}
  }
  if(!(hi>lo)){lo-=.5;hi+=.5}
  const auto=fit(lo,hi)
  const options={auto:{name:'Auto',...auto}}
  const file=vol.window
  if(file&&bounded(file.width)&&file.width>=1&&bounded(file.center)) {
    options.file={name:'File window',width:file.width,center:file.center}
  }
  if(pct(1)>pct(0))options.extent={name:'Sample range',...fit(pct(0),pct(1))}
  if(vol.intensityUnit==='HU') {
    for(const [id,name,width,center] of ctPresets) options[id]={name,width,center}
  } else if(pct(.96)>pct(.04)) {
    options.contrast={name:'High contrast',...fit(pct(.04),pct(.96))}
  }
  const preset=options.file?'file':'auto'
  const {center,width}=options[preset]
  const span=hi-lo
  // Keep rare extreme outliers from flattening the histogram. Merge values
  // outside the chart into its first and last bins.
  const min=Math.min(lo,Math.max(pct(0)??lo,lo-span*.25))
  const max=Math.max(hi,Math.min(pct(1)??hi,hi+span*.25))
  const bins=new Uint32Array(96)
  for(const value of samples)bins[clamp(Math.floor((value-min)*bins.length/(max-min)),0,bins.length-1)]++
  const invert=vol.invert===true||vol.photometric==='MONOCHROME1'
  return {state:{center,width,invert,preset},options,min,max,bins,unit:vol.intensityUnit==='HU'?'HU':'a.u.'}
}

// Keep only a transfer function, never source pixels. One 256 KiB table
// covers a 16 bit scalar or an 8 bit atlas paired with an 8 bit tissue map.
// Writing via clamped channels preserves exact ties, polarity and byte order.
const channels=new Uint8ClampedArray(65536*4)
const table=new Uint32Array(channels.buffer)
let previous=null
function transfer(count,shift,slope,bias,padding,half,low,high,scale,invert,tissue,opacity){
  const params=[count,shift,slope,bias,padding,half,low,high,scale,invert,tissue,opacity]
  if(previous && params.every((x,i)=>Object.is(previous[i],x)))return
  const red=tissue==='gm'?255:34, green=tissue==='gm'?133:212, blue=tissue==='gm'?63:255
  let j=0
  for(let i=0;i<count;i++){
    const raw=i-shift, value=raw*slope+bias
    const invalid=raw===padding||!Number.isFinite(value)
    const tone=value<=low?0:value>high?255:127.5+(value-half)*scale
    const gray=invalid?0:invert?255-tone:tone
    if(!tissue){
      channels[j++]=gray;channels[j++]=gray;channels[j++]=gray;channels[j++]=255
      continue
    }
    for(let m=0;m<256;m++){
      const blend=invalid?0:m*opacity/255
      const g=gray*(1-blend)
      channels[j++]=g+red*blend
      channels[j++]=g+green*blend
      channels[j++]=g+blue*blend
      channels[j++]=255
    }
  }
  previous=params
}

// Keep byte and word loops separate so repeated switches between atlas and
// imported studies do not slow down the small byte texture hot path.
function packedByte(out,stored,overlay,width,height,start,du,dv){
  let j=0
  for(let y=height-1;y>=0;y--){
    let n=start+y*dv
    if(overlay){
      for(let x=0;x<width;x++,n+=du)out[j++]=table[(stored[n]<<8)|overlay[n]]
    } else {
      for(let x=0;x<width;x++,n+=du)out[j++]=table[stored[n]]
    }
  }
}

function packedWord(out,stored,shift,width,height,start,du,dv){
  let j=0
  for(let y=height-1;y>=0;y--){
    let n=start+y*dv
    for(let x=0;x<width;x++,n+=du)out[j++]=table[stored[n]+shift]
  }
}

// No incremental coordinate additions. Preserve locate() operation order
// and rounding at exact half voxels. Black outside, including under inversion.
const black=new Uint32Array(new Uint8Array([0,0,0,255]).buffer)[0]
function oblique(out,vol,shift,width,height,u,v,xyz){
  const [nx,ny,nz]=vol.native
  const [a,b,c]=vol.coord
  const values=vol.values
  let j=0
  for(let y=height-1;y>=0;y--){
    xyz[v]=y
    for(let x=0;x<width;x++){
      xyz[u]=x
      const X=xyz[0],Y=xyz[1],Z=xyz[2]
      const l=Math.round(a[0]*X+a[1]*Y+a[2]*Z+a[3])
      const m=Math.round(b[0]*X+b[1]*Y+b[2]*Z+b[3])
      const n=Math.round(c[0]*X+c[1]*Y+c[2]*Z+c[3])
      out[j++]=l<0||l>=nx||m<0||m>=ny||n<0||n>=nz?black:table[values[l+nx*(m+ny*n)]+shift]
    }
  }
}

export function paintWindow(vol,plane,pos,map,opacity,out,settings) {
  const [u,v,w]=planes[plane].axes
  const width=vol.dim[u],height=vol.dim[v]
  const data=out||new Uint8ClampedArray(width*height*4)
  const {center,width:ww,invert}=settings
  const half=center-.5, spread=ww-1
  const low=half-spread/2, high=half+spread/2, scale=spread>0?255/spread:0
  const slope=vol.slope??1,bias=vol.bias??0
  const stored=vol.values, padding=vol.padding
  const xyz=[0,0,0];xyz[w]=pos[w]
  const stride=rasterLayout(vol)
  const start=stride?(stride[3]??0)+pos[w]*stride[w]:0
  const byte=stored instanceof Uint8Array
  const signed=stored instanceof Int16Array
  const overlayOK=!map || (byte && map.values instanceof Uint8Array && map.values.length===stored.length)
  if((stride || !map) && overlayOK && (byte || signed || stored instanceof Uint16Array)
    && data instanceof Uint8ClampedArray && data.byteOffset%4===0){
    const shift=signed?32768:0
    const tissue=map?(map.key==='gm'?'gm':'wm'):null
    transfer(byte?256:65536,shift,slope,bias,padding,half,low,high,scale,invert,tissue,map?opacity:0)
    const out32=new Uint32Array(data.buffer,data.byteOffset,width*height)
    if(!stride)oblique(out32,vol,shift,width,height,u,v,xyz)
    else if(byte)packedByte(out32,stored,map?.values,width,height,start,stride[u],stride[v])
    else packedWord(out32,stored,shift,width,height,start,stride[u],stride[v])
    return data
  }
  const red=map?.key==='gm'?255:34, green=map?.key==='gm'?133:212, blue=map?.key==='gm'?63:255
  const overlay=map?.values
  let p=0
  for(let y=height-1;y>=0;y--){
    xyz[v]=y
    const row=stride?start+y*stride[v]:0
    for(let x=0;x<width;x++){
      xyz[u]=x
      const n=stride?row+x*stride[u]:locate(vol,xyz[0],xyz[1],xyz[2])
      const raw=n<0?NaN:stored[n],value=raw*slope+bias
      // Black remains black for nonfinite, padded and outside samples, even
      // under negative polarity. Width one is an explicit binary threshold.
      if(!Number.isFinite(value)||raw===padding){
        data[p++]=0;data[p++]=0;data[p++]=0;data[p++]=255;continue
      }
      let gray=value<=low?0:value>high?255:127.5+(value-half)*scale
      if(invert)gray=255-gray
      if(overlay){
        const blend=overlay[n]*opacity/255
        const g=gray*(1-blend)
        data[p++]=g+red*blend
        data[p++]=g+green*blend
        data[p++]=g+blue*blend
      } else {
        data[p++]=gray;data[p++]=gray;data[p++]=gray
      }
      data[p++]=255
    }
  }
  return data
}

function control(key,title){
  return '<div class="wl-field"><label for="wl-'+key+'">'+title+'</label>'+
  '<input type="number" step="any" id="wl-'+key+'" aria-label="Window '+key+'" autocomplete="off">'+
  '<input type="range" id="wl-'+key+'-slide" aria-label="Adjust window '+key+'"></div>'
}

export function createWindow(root,signal,schedule){
  const box=root.querySelector('#windowing')
  box.innerHTML=`<div class="wl-title">Window <span id="wl-unit"></span></div>
    <div class="wl-presets">
      <select aria-label="Window preset" id="wl-preset"></select>
      <button type="button" id="wl-invert" aria-pressed="false" title="Invert grayscale">
       <svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.5" stroke="currentColor"/><path d="M8 1.5a6.5 6.5 0 0 1 0 13Z" fill="currentColor"/></svg>Invert
      </button>
    </div>
    <svg id="wl-plot" role="img" viewBox="0 0 192 60" preserveAspectRatio="none" aria-label="Sampled intensity histogram">
      <title>Drag sideways to change the level and vertically to change the width</title>
      <path id="wl-bars" fill="#5586a3"/>
      <rect id="wl-band" y="0" height="60" fill="#4ce3ff" opacity=".23"/>
      <path id="wl-ramp" stroke="#c6f4ff" fill="none" stroke-width="1.3" vector-effect="non-scaling-stroke"/>
      <line id="wl-mid" y1="0" y2="60" stroke="#81f2ff" stroke-dasharray="3 3"/>
    </svg>
    <div class="wl-ticks"><span id="wl-lo"></span><span id="wl-hi"></span></div>
    ${control('width','Width')}${control('center','Level')}`
  const $=id=>box.querySelector('#wl-'+id)
  const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal})
  const fields=['width','center']
  const chart=$('plot')
  const select=$('preset')
  let model=null,s=null,drag=null
  function update(skip=''){
    if(!model)return
    const {min,max}=model
    const span=max-min
    select.value=s.preset
    $('invert').setAttribute('aria-pressed',String(s.invert))
    for(const k of fields){
      const field=$(k),slider=$(k+'-slide')
      if(skip!==k)field.value=String(compact(s[k]))
      const isWidth=k==='width'
      const lo=isWidth?1:Math.min(s.center,min-span*.3+.5)
      const hi=isWidth?Math.max(1+span*2,s.width):Math.max(s.center,max+span*.3+.5)
      const quantum=Math.pow(10,Math.floor(Math.log10(span/200)))
      slider.min=String(lo);slider.max=String(hi)
      slider.step=String(quantum>0?quantum:1)
      slider.value=String(s[k])
      slider.setAttribute('aria-valuetext',compact(s[k])+' '+model.unit)
      slider.style.setProperty('--fill',clamp((s[k]-lo)/(hi-lo)*100,0,100)+'%')
    }
    const graph=v=>clamp((v-min)*192/span,-20000,20000)
    const mid=s.center-.5,half=(s.width-1)/2
    const a=graph(mid-half),b=graph(mid+half),c=graph(mid)
    $('band').setAttribute('x',a)
    $('band').setAttribute('width',Math.max(.5,b-a))
    $('mid').setAttribute('x1',c);$('mid').setAttribute('x2',c)
    const y=s.invert?3:57
    // Clip the ramp to the plot's display range without altering its slope.
    const x1=clamp(a,0,192),x2=clamp(b,0,192)
    const tone=(x)=>s.width===1?(x<=c?y:60-y):y+(60-2*y)*clamp((min+x/192*span-mid)/(s.width-1)+.5,0,1)
    const y1=s.width===1&&c>=0&&c<=192?y:tone(x1)
    const y2=s.width===1&&c>=0&&c<=192?60-y:tone(x2)
    $('ramp').setAttribute('d','M0 '+y1+'H'+x1+'L'+x2+' '+y2+'H192')
    schedule()
  }
  function reset(vol){
    previous=null;drag=null;box.hidden=!vol
    if(!vol){model=s=null;return}
    model=windowModel(vol)
    s={...model.state}
    select.innerHTML=Object.entries(model.options).map(([k,opt])=>'<option value="'+k+'">'+opt.name+'</option>').join('')+'<option disabled value="custom">Custom</option>'
    $('width').min='1'
    $('unit').textContent=model.unit
    $('lo').textContent=String(+model.min.toPrecision(5))
    $('hi').textContent=String(+model.max.toPrecision(5))
    const peak=Math.max(1,Math.max(...model.bins))
    let bars=''
    model.bins.forEach((n,i)=>{
      if(!n)return
      const h=(Math.log1p(n)/Math.log1p(peak)*55).toFixed(2)
      bars+='M'+i*2+' 60v-'+h+'h1.6V60Z'
    })
    $('bars').setAttribute('d',bars)
    update()
  }
  listen(select,'change',()=>{
    const option=model?.options[select.value]
    if(!option)return
    s={preset:select.value,invert:s.invert,width:option.width,center:option.center}
    update()
  })
  listen($('invert'),'click',()=>{if(s){s.invert=!s.invert;update()}})
  for(const k of fields){
    const field=$(k),slider=$(k+'-slide')
    listen(field,'input',()=>{
      const n=field.valueAsNumber
      if(!s||!bounded(n)||(k==='width'&&n<1))return
      s[k]=n;s.preset='custom';update(k)
    })
    listen(field,'blur',()=>{if(s)field.value=String(compact(s[k]))})
    listen(field,'keydown',event=>{if(event.key==='Enter')field.blur()})
    listen(slider,'input',()=>{if(s){s[k]=compact(+slider.value);s.preset='custom';update()}})
  }
  listen(chart,'pointerdown',event=>{
    if(!s||event.button!==0||event.isPrimary===false)return
    chart.setPointerCapture(event.pointerId)
    drag={x:event.clientX,y:event.clientY,c:s.center,w:s.width,id:event.pointerId}
  })
  listen(chart,'pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return
    const rect=chart.getBoundingClientRect(),span=model.max-model.min
    const dx=(event.clientX-drag.x)/Math.max(1,rect.width),dy=(event.clientY-drag.y)/Math.max(1,rect.height)
    s.center=compact(drag.c+clamp(dx,-5,5)*span)
    s.width=compact(Math.max(1,drag.w+clamp(dy,-5,5)*span))
    s.preset='custom';update()
  })
  listen(chart,'lostpointercapture',()=>{drag=null})
  signal.addEventListener('abort',()=>{previous=model=s=drag=null},{once:true})
  reset(null)
  return {
    reset,
    paint:(vol,plane,pos,map,opacity,out)=>paintWindow(vol,plane,pos,map,opacity,out,s),
    key:()=>s?[s.width,s.center,Number(s.invert)].join(':'):'',
    state:()=>s?{...s}:null
  }
}
