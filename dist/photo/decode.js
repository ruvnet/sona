// Inspect only the container and dimensions. The browser decodes and orients pixels.
const MAX_BYTES=25*1024*1024,HEADER_BYTES=1024*1024,EDGE=2048
const INVALID='This image is incomplete or damaged. Choose a different photo.'
const HEIC='This browser could not open that HEIC or HEIF photo. Export it as JPEG or PNG and try again.'
function dimensions(w,h){
 if(!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1)throw Error(INVALID)
 if(w>12000||h>12000||w*h>50000000)throw Error('Choose a smaller photo, up to 50 megapixels and 12,000 pixels per side.')
}
function format(bytes,size){
 const d=new DataView(bytes),n=d.byteLength
 const u8=i=>d.getUint8(i),u16=i=>d.getUint16(i),u32=i=>d.getUint32(i)
 const tag=i=>String.fromCharCode(u8(i),u8(i+1),u8(i+2),u8(i+3))
 const check=ok=>{if(!ok)throw Error(INVALID)}
 check(n>=12)
 if(u32(0)===0x89504e47&&u32(4)===0x0d0a1a0a){
  check(n>=33&&u32(8)===13&&tag(12)==='IHDR')
  dimensions(u32(16),u32(20))
  return 'image/png'
 }
 if(u16(0)===0xffd8){
  // Walk actual JPEG segments, skipping any thumbnail or marker bytes inside EXIF.
  let i=2
  while(i+4<=n){
   check(u8(i)===255)
   while(i<n&&u8(i)===255)i++
   check(i+3<=n)
   const marker=u8(i++),length=u16(i)
   check(length>=2&&i+length<=n&&marker!==0xda&&marker!==0xd9)
   if(marker>=0xc0&&marker<=0xcf&&![0xc4,0xc8,0xcc].includes(marker)){
    check(length>=8)
    dimensions(u16(i+5),u16(i+3))
    return 'image/jpeg'
   }
   i+=length
  }
  throw Error('Could not read the photo dimensions. Export a new JPEG and try again.')
 }
 if(tag(0)==='RIFF'&&tag(8)==='WEBP'){
  check(n>=25&&d.getUint32(4,true)+8<=size)
  const codec=tag(12)
  if(codec==='VP8X'){
   check(n>=30)
   if(u8(20)&2)throw Error('Choose a still photo instead of an animated WebP.')
   const u24=i=>d.getUint16(i,true)+65536*u8(i+2)
   dimensions(u24(24)+1,u24(27)+1)
  }else if(codec==='VP8L'){
   check(u8(20)===47)
   const bits=d.getUint32(21,true)
   dimensions((bits&16383)+1,((bits>>>14)&16383)+1)
  }else{
   check(codec==='VP8 '&&n>=30&&u8(23)===157&&u16(24)===0x012a)
   dimensions(d.getUint16(26,true)&16383,d.getUint16(28,true)&16383)
  }
  return 'image/webp'
 }
 if(tag(4)==='ftyp'){
  // Parse ISO boxes down to spatial extents, including tiled HEIC image properties.
  function boxes(start,end,visit){
   let i=start
   while(i+8<=Math.min(n,end)){
    const type=tag(i+4)
    let length=u32(i),header=8
    if(length===1){
     check(i+16<=n&&u32(i+8)===0)
     length=u32(i+12)
     header=16
    }else if(length===0)length=end-i
    check(length>=header&&i+length<=end)
    if(i+length<=n)visit(type,i+header,i+length)
    i+=length
   }
  }
  let heic=false,heif=false,found=false
  boxes(0,size,(box,start,end)=>{
   if(box==='ftyp'){
    for(let i=start;i+4<=end;i+=4){
     if(i===start+4)continue
     const brand=tag(i)
     if(brand==='avif'||brand==='avis')throw Error('Choose a JPEG, PNG or WebP photo.')
     if(['heic','heix','heim','heis'].includes(brand))heic=true
     if(brand==='mif1')heif=true
    }
   }
   if(box==='meta')boxes(start+4,end,(name,a,b)=>{
    if(name==='iprp')boxes(a,b,(part,c,e)=>{
     if(part==='ipco')boxes(c,e,(property,p,q)=>{
      if(property!=='ispe')return
      check(q>=p+12)
      dimensions(u32(p+4),u32(p+8))
      found=true
     })
    })
   })
  })
  if(heic||heif){
   if(!found)throw Error(HEIC)
   return heic?'image/heic':'image/heif'
  }
 }
 throw Error('Choose a JPEG, PNG, WebP or a supported HEIC photo.')
}

export async function decodePhoto(file){
 if(!(file instanceof Blob)||!file.size)throw Error('Choose a photo with image data.')
 if(file.size>MAX_BYTES)throw Error('Choose a photo of 25 MB or less.')
 let bytes
 try{bytes=await file.slice(0,HEADER_BYTES).arrayBuffer()}
 catch{throw Error('Could not read the file. Save a copy on this device and try again.')}
 const type=format(bytes,file.size)
 // Use the detected type, never the filename or the picker supplied MIME type.
 const image=new Image()
 const url=URL.createObjectURL(file.slice(0,file.size,type))
 let timeout,canvas
 try{
  image.decoding='async'
  // Native image decoding applies EXIF rotation and reflection exactly once.
  await new Promise((resolve,reject)=>{
   image.onload=resolve
   image.onerror=()=>reject(Error(type.startsWith('image/hei')?HEIC:INVALID))
   timeout=setTimeout(()=>reject(Error('Opening this photo took too long. Try a smaller JPEG.')),25000)
   image.src=url
  })
  const w=image.naturalWidth,h=image.naturalHeight
  dimensions(w,h)
  const scale=Math.min(1,EDGE/Math.max(w,h))
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
  canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('Not enough memory to open this photo. Try a smaller image.')
  ctx.imageSmoothingEnabled=true
  ctx.imageSmoothingQuality='high'
  try{ctx.drawImage(image,0,0,width,height)}
  catch{throw Error('Could not display this photo. Try a smaller JPEG or PNG.')}
  return {canvas,width,height}
 }catch(error){
  if(canvas)canvas.width=canvas.height=0
  throw error
 }finally{
  clearTimeout(timeout)
  image.onload=image.onerror=null
  URL.revokeObjectURL(url)
  image.removeAttribute('src')
 }
}
