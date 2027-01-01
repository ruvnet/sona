import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decodePhoto} from '../../dist/photo/decode.js'

const png=readFileSync(new URL('../../dist/thumb/head.png',import.meta.url))
const jpeg=(width,height)=>Buffer.from([
 255,216,255,225,0,8,69,120,105,102,255,192, // Apparent SOF inside an APP1 segment
 255,194,0,11,8,height>>8,height&255,width>>8,width&255,1,1,17,0,
 255,217
])
function webp(codec,width,height){
 const b=Buffer.alloc(30)
 b.write('RIFF');b.writeUInt32LE(22,4);b.write('WEBP'+codec,8);b.writeUInt32LE(10,16)
 if(codec==='VP8X'){b.writeUIntLE(width-1,24,3);b.writeUIntLE(height-1,27,3)}
 if(codec==='VP8L'){b[20]=47;b.writeUInt32LE(width-1+((height-1)<<14),21)}
 if(codec==='VP8 '){b.writeUIntBE(0x9d012a,23,3);b.writeUInt16LE(width,26);b.writeUInt16LE(height,28)}
 return b
}
function word(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function box(tag,...content){
 const body=Buffer.concat([Buffer.from(tag),...content])
 return Buffer.concat([word(body.length+4),body])
}
function heic(width,height){
 const ftyp=box('ftyp',Buffer.from('mif1'),word(0),Buffer.from('heic'))
 const ispe=box('ispe',word(0),word(width),word(height))
 return Buffer.concat([ftyp,box('meta',word(0),box('iprp',box('ipco',ispe)))])
}
const file=data=>new Blob([data],{type:'application/octet-stream'})
function native(t,w,h,{error=false,context=true,draw=true}={}){
 const calls={types:[],revoked:[],removed:[],draws:[]}
 const ctx={drawImage:(image,...args)=>{calls.draws.push(args);if(!draw)throw Error('Canvas unavailable')}}
 const canvas={getContext:()=>context?ctx:null}
 const originalImage=globalThis.Image,originalDocument=globalThis.document
 t.after(()=>{globalThis.Image=originalImage;globalThis.document=originalDocument})
 globalThis.document={createElement:tag=>{assert.equal(tag,'canvas');return canvas}}
 globalThis.Image=class{
  naturalWidth=w
  naturalHeight=h
  set src(url){assert.equal(url,'blob:local');queueMicrotask(()=>error?this.onerror():this.onload())}
  removeAttribute(k){calls.removed.push(k)}
 }
 t.mock.method(URL,'createObjectURL',blob=>{calls.types.push(blob.type);return 'blob:local'})
 t.mock.method(URL,'revokeObjectURL',url=>calls.revoked.push(url))
 t.mock.method(globalThis,'fetch',()=>assert.fail('No remote photo handling'))
 return {calls,canvas}
}

test('native portrait dimensions take precedence over the encoded landscape dimensions',async t=>{
 const {calls,canvas}=native(t,3024,4032)
 const result=await decodePhoto(file(jpeg(4032,3024)))
 assert.deepEqual(result,{canvas,width:1536,height:2048})
 assert.deepEqual(calls,{types:['image/jpeg'],revoked:['blob:local'],removed:['src'],draws:[[0,0,1536,2048]]})
})
test('real atlas PNG preserves smaller dimensions without upscaling',async t=>{
 const w=png.readUInt32BE(16),h=png.readUInt32BE(20)
 const {calls,canvas}=native(t,w,h)
 assert.deepEqual(await decodePhoto(file(png)),{canvas,width:w,height:h})
 assert.deepEqual(calls.types,['image/png'])
})
test('WebP lossy, lossless and extended sizes are checked before decoding',async t=>{
 const {calls}=native(t,200,100)
 for(const codec of ['VP8 ','VP8L','VP8X']){
  await decodePhoto(file(webp(codec,200,100)))
  await assert.rejects(decodePhoto(file(webp(codec,12001,1))),/smaller/)
 }
 const animated=webp('VP8X',200,100);animated[20]=2
 await assert.rejects(decodePhoto(file(animated)),/still photo/)
 assert.deepEqual(calls.types,['image/webp','image/webp','image/webp'])
})
test('HEIC requires spatial properties and a working native reader',async t=>{
 const {calls}=native(t,8064,6048)
 const {width,height}=await decodePhoto(file(heic(8064,6048)))
 assert.deepEqual([width,height],[2048,1536])
 await assert.rejects(decodePhoto(file(heic(10000,10000))),/smaller/)
 await assert.rejects(decodePhoto(file(heic(200,100).subarray(0,20))),/HEIC/)
 assert.deepEqual(calls.types,['image/heic'])
})
test('unsupported native HEIC and unreadable JPEG revoke their temporary URLs',async t=>{
 const {calls}=native(t,500,500,{error:true})
 await assert.rejects(decodePhoto(file(heic(500,500))),/Export it as JPEG/)
 await assert.rejects(decodePhoto(file(jpeg(500,500))),/damaged/)
 assert.deepEqual(calls.revoked,['blob:local','blob:local'])
 assert.deepEqual(calls.removed,['src','src'])
})
test('invalid and oversized inputs never reach the browser image element',async t=>{
 const {calls}=native(t,1,1)
 await assert.rejects(decodePhoto(null),/image data/)
 await assert.rejects(decodePhoto(file('')),/image data/)
 const large=new Blob(Array(26).fill(new Blob([new Uint8Array(1024*1024)])))
 await assert.rejects(decodePhoto(large),/25 MB/)
 const badPng=Buffer.from(png.subarray(0,33));badPng.writeUInt32BE(0xffffffff,16)
 await assert.rejects(decodePhoto(file(badPng)),/smaller/)
 await assert.rejects(decodePhoto(file(jpeg(10000,10000))),/smaller/)
 await assert.rejects(decodePhoto(file(jpeg(0,20))),/damaged/)
 for(const bad of ['<svg width="500"/>','<html><img src="https://example.org"></html>','GIF89a......',jpeg(10,10).subarray(0,18)]){
  await assert.rejects(decodePhoto(new Blob([bad],{type:'image/jpeg'})),/Choose|damaged/)
 }
 assert.deepEqual(calls.types,[])
})
test('a native size mismatch at decode cannot allocate an oversized destination',async t=>{
 const {calls}=native(t,12000,12000)
 await assert.rejects(decodePhoto(file(jpeg(50,50))),/smaller/)
 assert.deepEqual(calls.draws,[])
 assert.deepEqual(calls.revoked,['blob:local'])
})
for(const failure of ['context','draw'])test('releases the canvas and URL on '+failure+' failure',async t=>{
 const {calls,canvas}=native(t,400,450,{[failure]:false})
 await assert.rejects(decodePhoto(file(png)),/memory|display/)
 assert.deepEqual(calls.revoked,['blob:local'])
 assert.deepEqual([canvas.width,canvas.height],[0,0])
})
