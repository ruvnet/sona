import {fitAtlas} from './fit.js'
const ok=(value,msg='Invalid 3D data. Check the file and coordinate units.')=>{if(!value)throw Error(msg)}
const array=(v,max,min=1)=>Array.isArray(v)&&v.length>=min&&v.length<=max
const text=v=>typeof v==='string'&&v.length>0&&v.length<110&&!/[\x00-\x1f]/.test(v)
function geometry(v,f,limit,cloud=false){
 ok(array(v,limit,3)&&v.every(p=>array(p,3,3)&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<=100)))
 if(!cloud)ok(array(f,1000000,0)&&f.every(p=>array(p,3,3)&&p.every(n=>Number.isInteger(n)&&n>=0&&n<v.length)),'Invalid mesh faces.')
}
export function checkRecord(body){
 ok(body&&typeof body==='object')
 const bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
 const update=vs=>{
  for(const p of vs)for(let j=0;j<3;j++){
   bounds[j]=Math.min(bounds[j],p[j]);bounds[3+j]=Math.max(bounds[3+j],p[j])
  }
 }
 let fit,cloud=false,total=0,faces=0
 if(body.schema==='soma.body.v1'){
  ok(['InstantHMR','SAM 3D Body'].includes(body.source))
  ok(array(body.names,256)&&body.names.every(text)&&body.names.length===body.joints?.length)
  geometry(body.vertices,body.faces,100000)
  fit=fitAtlas(body)
  update(body.vertices);total=body.vertices.length
 }else{
  cloud=body.schema==='soma.cloud.v1'
  ok(cloud?['DeformingPointTransformer','Surface','BodyParts3D','Scan labels'].includes(body.source):body.schema==='soma.anatomy.v1'&&body.source==='FASCIA','Choose a SOMA body, anatomy or surface file. See Import for formats.')
  ok(array(body.groups,cloud?(body.source==='Scan labels'?117:21):300))
  for(const group of body.groups){
   ok(text(group?.name))
   const v=cloud?group.points:group.vertices
   if(body.source==='Scan labels'&&array(v,2))ok(v.every(p=>array(p,3,3)&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<100)))
   else geometry(v,group.faces,(cloud?120000:500000)-total,cloud)
   total+=v.length;update(v)
   if(!cloud){faces+=group.faces.length;ok(faces<=1000000&&group.faces.length)}
  }
 }
 const extent=[0,1,2].map(i=>bounds[3+i]-bounds[i])
 ok(extent.filter(e=>e>1e-6).length>=2&&Math.max(...extent)<6,'Use body geometry in metres. Check scale and orientation.')
 return {body,fit,bounds,total,cloud,center:extent.map((e,i)=>bounds[i]+e/2),extent}
}
export async function loadRecord(file,units='m'){
 if(!file||file.size>48*1024*1024)throw Error('Choose a file up to 48 MB.')
 if(/\.(ply|xyz)$/i.test(file.name))return checkRecord(await (await import('./depth/index.js')).readSurface(file,units))
 let raw
 try{raw=JSON.parse(await file.text())}catch{throw Error('Choose a valid SOMA JSON, PLY or XYZ file.')}
 return checkRecord(raw)
}
export function saveData(data,name){
 const link=document.createElement('a')
 link.download='SOMA-'+name+'.json'
 link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
 document.body.append(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}
export async function runInstant(canvas,onStatus,signal,files){
 const {infer}=await import('./instant/index.js')
 if(!files?.length){
  const {specs}=await import('./instant/infer.js')
  const size=specs.reduce((s,v)=>s+v.size,0)
  let n=0
  files=[]
  for(const [i,spec] of specs.entries()){
   const chunks=[]
   for(let j=0;j<Math.ceil(spec.size/12000000);j++){
    signal.throwIfAborted()
    onStatus('Loading 3D model · '+Math.round(100*n/size)+'%')
    const res=await fetch('./mirror/weights/'+i+'.'+j+'.bin',{signal,credentials:'omit',mode:'same-origin'})
    if(!res.ok)throw Error('Could not download model. Retry or use local ONNX files.')
    const d=await res.blob()
    if(d.size!==Math.min(12000000,spec.size-j*12000000))throw Error('Model download incomplete. Retry or use local ONNX files.')
    n+=d.size;chunks.push(d)
   }
   files.push(new File(chunks,spec.name))
  }
 }
 signal.throwIfAborted()
 const body=await infer(canvas,files,onStatus,signal)
 signal.throwIfAborted()
 return checkRecord(body)
}
