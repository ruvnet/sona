#!/usr/bin/env node
// Node 24 + Python with Pillow. The two approved ONNX files and any
// photographs are read from local storage. No weights are fetched here.
import {openAsBlob,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {cropInput,recover,specs} from '../../dist/mirror/instant/infer.js'
import {checkRecord} from '../../dist/mirror/records.js'

export function decode(path){
  const result=spawnSync(process.env.PYTHON || 'python3',['-c',[
    'from PIL import Image,ImageOps',
    'import os,struct,sys',
    'if os.stat(sys.argv[1]).st_size > 25*1024*1024: sys.exit("File exceeds 25 MiB")',
    'with Image.open(sys.argv[1], formats=["WEBP","JPEG","PNG"]) as img:',
    '    w,h=img.size',
    '    if w*h>50000000 or max(w,h)>12000: sys.exit("Image too large")',
    '    frame=ImageOps.exif_transpose(img).convert("RGBA")',
    '    frame.thumbnail((2048,2048),Image.Resampling.LANCZOS)',
    '    sys.stdout.buffer.write(struct.pack("<II",*frame.size)+frame.tobytes())'
  ].join('\n'),path],{maxBuffer:20*1024*1024,timeout:45000})
  if(result.status!==0)throw Error('Cannot read photo. Use JPEG, PNG or WebP up to 25 MiB and 50 MP. Check Python and Pillow.')
  const width=result.stdout.readUInt32LE(0),height=result.stdout.readUInt32LE(4)
  return {rgba:result.stdout.subarray(8),width,height}
}
async function run(){
  const [path,dir,out,...args]=process.argv.slice(2)
  if(!out||![0,4].includes(args.length))throw Error('Usage: node scripts/instant/fit.mjs photo.jpg weights_directory new_output.json [left top right bottom]')
  const box=args.length?args.map(Number):undefined
  const input=cropInput({...decode(path),box})
  const files=await Promise.all(specs.map(s=>openAsBlob(resolve(dir,s.name))))
  const result=await recover(input,files,console.error)
  checkRecord(result)
  writeFileSync(out,JSON.stringify(result),{flag:'wx',mode:0o600})
  console.error('Saved an estimated body with '+result.vertices.length+' vertices. This file contains personal geometry.')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  run().catch(e=>{console.error(e.message);process.exitCode=1})
}
