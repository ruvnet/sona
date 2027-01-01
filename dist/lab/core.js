import {locate} from '../mri/volume.js'
export async function wasm(name){
 const r=await fetch(new URL(name+'.wasm',import.meta.url))
 if(!r.ok)throw Error('Could not load the local analysis engine.')
 return (await WebAssembly.instantiate(await r.arrayBuffer(),{})).instance.exports
}
export function replay(w,text,k){
 const rows=text.trim().split(/\r?\n/).filter(s=>s.trim())
 if(!Number.isInteger(k)||k<2||k>=rows.length||rows.length>12000||text.length>4000000)throw Error('Choose a shorter baseline or a recording with more frames. Limit 12,000 frames and 4 MB.')
 let prior=-Infinity,width=0,p,t=[]
 rows.forEach((row,i)=>{
  let {timestamp,subcarriers:a}=JSON.parse(row)
  if(!Array.isArray(a)||!a.length||a.length>2048||!a.every(v=>Number.isFinite(v)&&v>=0&&v<1e12)||!Number.isFinite(timestamp)||timestamp<0||timestamp>1e11||timestamp<=prior||i&&width!==a.length)throw Error('Invalid amplitudes, timestamps or channel count at frame '+(i+1))
  if(!i){
   width=a.length
   if(width*rows.length>1500000)throw Error('Recording exceeds the sample budget.')
   p=w.reserve(width*rows.length)
  }
  new Float32Array(w.memory.buffer,p+i*width*4,width).set(a)
  t.push(timestamp);prior=timestamp
 })
 w.replay(p,rows.length,width,k)
 return {values:new Float32Array(w.memory.buffer,p,rows.length).slice(),t:t.map(x=>x-t[0]),width}
}
export async function build(w,v,progress=()=>{}){
 const [X,Y,N]=v.dim
 if(N>4096||X<2||Y<2||N<2)throw Error('This volume is outside the supported slice range.')
 const d=64,h=w.rvf_store_create(d,0),p=w.rvf_alloc(N*d*4),id=w.rvf_alloc(N*8),o=w.rvf_alloc(4096)
 const a=new Float32Array(w.memory.buffer,p,N*d),ids=new BigUint64Array(w.memory.buffer,id,N),valid=new Set()
 for(let z=0;z<N;z++){
  const cells=new Float64Array(64),counts=new Uint32Array(64)
  let low=Infinity,high=-Infinity
  for(let j=0;j<Math.min(96,Y);j++)for(let i=0;i<Math.min(96,X);i++){
   const x=Math.floor((i+.5)*X/Math.min(96,X)),y=Math.floor((j+.5)*Y/Math.min(96,Y))
   const l=locate(v,x,y,z)
   if(l<0)continue
   const val=v.values[l]*v.slope+v.bias
   if(!Number.isFinite(val))continue
   const cell=Math.floor(y*8/Y)*8+Math.floor(x*8/X)
   cells[cell]+=val;counts[cell]++;low=Math.min(low,val);high=Math.max(high,val)
  }
  if(high>low){
   const n=valid.size
   for(let j=0;j<64;j++)a[n*d+j]=counts[j]?(cells[j]/counts[j]-low)/(high-low):0
   ids[n]=BigInt(z+1);valid.add(z)
  }
  if(z%40===39){progress(z+1,N);await new Promise(r=>setTimeout(r,0))}
 }
 const zs=[...valid],n=zs.length
 if(n<2||w.rvf_store_ingest(h,p,id,n)!==n)throw Error('Insufficient nonuniform slices for indexing.')
 const buf=w.rvf_alloc(n*320+8192),size=w.rvf_store_export(h,buf,n*320+8192)
 if(size<=0)throw Error('Index export failed.')
 const bytes=new Uint8Array(w.memory.buffer,buf,size).slice()
 w.rvf_store_close(h)
 const db=w.rvf_store_open(buf,size)
 if(w.rvf_store_count(db)!==n)throw Error('RVF round trip failed.')
 return {bytes,n,search(z,k,gap){
  const row=zs.indexOf(z)
  if(row<0)return []
  const count=w.rvf_store_query(db,p+row*d*4,Math.min(n,k+2*gap+1,128),0,o)
  const view=new DataView(w.memory.buffer),hits=[]
  for(let i=0;i<count;i++){
   const j=Number(view.getBigUint64(o+i*12,true))-1
   if(valid.has(j)&&Math.abs(j-z)>gap)hits.push(j)
  }
  return hits.slice(0,k)
 }}
}
export async function digest(bytes){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function unpack(text){
 if(text.length>8000000)throw Error('Bundle is too large.')
 const b=JSON.parse(text)
 if(b.schema!=='soma.session.1'||typeof b.payload!=='string'||await digest(new TextEncoder().encode(b.payload))!==b.sha256)throw Error('Session checksum or format mismatch.')
 const {rows,index}=JSON.parse(b.payload)
 if(!Array.isArray(rows)||!rows.length||rows.length>24||rows.some(r=>!r||typeof r.source!=='string'||r.source.length>80||!Number.isSafeInteger(r.at)||r.at<0||r.at>8e15||!Number.isInteger(r.z)||r.z<0||r.z>1000000||typeof r.summary!=='string'||r.summary.length>600||typeof r.preview!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]{1,130000}$/.test(r.preview)))throw Error('Invalid timeline metadata.')
 if(typeof index!=='string'||index.length>2000000||!/^[A-Za-z0-9+/=]*$/.test(index))throw Error('Invalid index.')
 return {rows:rows.map(({source,at,z,summary,preview})=>({source,at,z,summary,preview,imported:true})),index}
}
