// External surfaces only. PLY vertex fields use x, y and z in metres, viewer coordinates.
// Faces, normals, color, comments and all source metadata stay out of the result.
const LIMIT=120000, MAX_BYTES=12*1024*1024, MAX_HEADER=65536
const scalar={
 char:['getInt8',1],uchar:['getUint8',1],short:['getInt16',2],ushort:['getUint16',2],
 int:['getInt32',4],uint:['getUint32',4],float:['getFloat32',4],double:['getFloat64',8]
}
for(const [key,base] of Object.entries({int8:'char',uint8:'uchar',int16:'short',uint16:'ushort',int32:'int',uint32:'uint',float32:'float',float64:'double'}))scalar[key]=scalar[base]
function require(ok,reason='Invalid surface. Use XYZ or PLY with x, y, z in metres.'){
 if(!ok)throw Error(reason)
}
function parseHeader(bytes){
 const s=new TextDecoder().decode(bytes.subarray(0,MAX_HEADER))
 const end=/^end_header[ \t]*\r?\n/m.exec(s)
 require(end && !/[^\x09\x0a\x0d\x20-\x7e]/.test(s.slice(0,end.index)),'Invalid PLY header. Use ASCII for all header fields.')
 const lines=s.slice(0,end.index).split(/\r?\n/).map(x=>x.trim()).filter(x=>x && !/^(comment|obj_info)\b/.test(x))
 require(lines.shift()==='ply')
 const fields=lines.shift()?.split(/\s+/)
 require(fields?.length===3 && fields[0]==='format' && ['ascii','binary_little_endian','binary_big_endian'].includes(fields[1]) && fields[2]==='1.0')
 const v=lines.shift()?.match(/^element\s+vertex\s+([0-9]+)$/)
 require(v,'The first PLY element must be vertex.')
 const count=Number(v[1])
 require(count>=3 && count<=LIMIT,'Choose a surface with 3 to 120,000 points.')
 const names=new Set(),coords=[]
 let stride=0
 for(const line of lines){
  if(line.startsWith('element '))break
  const [key,type,name,...extras]=line.split(/\s+/)
  require(key==='property' && !extras.length && name && !names.has(name) && Object.hasOwn(scalar,type) && names.size<64,'Use distinct scalar PLY vertex fields.')
  const [read,size]=scalar[type]
  if(['x','y','z'].includes(name))coords['xyz'.indexOf(name)]={read,offset:stride,index:names.size}
  stride+=size
  names.add(name)
 }
 require(coords.filter(Boolean).length===3,'The PLY must have x, y and z vertex fields.')
 return {start:end.index+end[0].length,format:fields[1],stride,count,coords,fields:names.size}
}
const decimal=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?$/
export function decodeSurface(bytes,units='m'){
 require(bytes instanceof Uint8Array && bytes.length<=MAX_BYTES && bytes.length>0,'Use a nonempty surface of at most 12 MB.')
 require(units==='m'||units==='mm')
 const xyz=bytes[0]!==112||bytes[1]!==108||bytes[2]!==121
 const hdr=xyz?null:parseHeader(bytes)
 const points=[],lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v)
 function add(p){
  require(points.length<LIMIT,'Choose a surface with at most 120,000 points.')
  for(let j=0;j<3;j++){
   if(units==='mm')p[j]/=1000
   require(Number.isFinite(p[j]) && Math.abs(p[j])<=10,'Expected metres within 10 m of the origin. Convert millimetres before import.')
   lo[j]=Math.min(lo[j],p[j]);hi[j]=Math.max(hi[j],p[j])
  }
  points.push(p)
 }
 if(hdr && hdr.format!=='ascii'){
  const {start,stride,count,coords,format}=hdr
  require(bytes.length>=start+count*stride,'Incomplete binary PLY.')
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const little=format==='binary_little_endian'
  for(let i=0;i<count;i++)add(coords.map(({read,offset})=>view[read](start+i*stride+offset,little)))
 }else{
  const data=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(hdr?.start||0))
  // Stream line matches to avoid thousands of empty-line allocations on noisy files.
  for(const match of data.matchAll(/[^\r\n]+/g)){
   const line=match[0].trim()
   if(!line || (!hdr && line.startsWith('#')))continue
   require(line.length<=4096)
   const values=line.split(/\s+/)
   require(hdr?values.length===hdr.fields:values.length===3,'Expected one XYZ triplet per row or PLY vertices matching the header.')
   const p=hdr?hdr.coords.map(c=>values[c.index]):values
   require(p.every(s=>decimal.test(s)))
   add(p.map(Number))
   if(hdr && points.length===hdr.count)break
  }
  if(hdr)require(points.length===hdr.count,'Incomplete ASCII PLY.')
 }
 require(points.length>=3 && lo.filter((x,i)=>hi[i]-x>1e-6).length>=2,'Choose a surface with points spanning at least two axes.')
 return {schema:'soma.cloud.v1',source:'Surface',groups:[{name:'Surface',points}]}
}
export async function readSurface(file,units='m'){
 require(file?.size>0 && file.size<=MAX_BYTES,'Use a nonempty surface of at most 12 MB.')
 return decodeSurface(new Uint8Array(await file.arrayBuffer()),units)
}
