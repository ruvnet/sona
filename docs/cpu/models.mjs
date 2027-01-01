// Run in Node >= 22.15. Reuse the browser's Three import mapping and Meshopt decoder.
import { registerHooks } from 'node:module'
import { readFile, readdir } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import * as T from '../../dist/vendor/three.webgpu.min.js'
import { MeshoptDecoder } from '../../dist/vendor/meshopt_decoder.module.js'
import { SoftwareRenderer } from '../../dist/cpu.js'

registerHooks({resolve(specifier,context,nextResolve){
  return nextResolve(specifier==='three' ? new URL('../../dist/vendor/three.webgpu.min.js',import.meta.url).href : specifier,context)
}})
const { GLTFLoader }=await import('../../dist/vendor/gltf.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-.7,.7,.5,-.5,.1,100)
camera.position.set(0,1.3,5)
const renderer=new SoftwareRenderer({canvas:{getContext:()=>({
  createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
  putImageData(){}
})}})
renderer.setSize(1400,1000)
const folder=new URL('../../dist/models/',import.meta.url)
const picked=process.argv.slice(2)
const all=await readdir(folder)
const files=all.filter(f=>{
  if(!f.endsWith('.glb'))return false
  if(!picked.length)return !f.endsWith('-lite.glb')
  if(picked.includes('--lite'))return f.endsWith('-lite.glb')||!all.includes(f.replace('.glb','-lite.glb'))
  return picked.includes(f)
})
assert(files.length,'No model files found')
let triangles=0,meshes=0
for(const [i,file] of files.entries()){
  const data=await readFile(new URL(file,folder))
  const {scene:group}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
  group.traverse(mesh=>{
    if (!mesh.isMesh) return
    triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3
    meshes++
    mesh.renderOrder=i
    mesh.material.userData.paint={base:'#32acdd',rim:'#ffffff',alpha:.7}
  })
  scene.add(group)
}
console.log({files,triangles,meshes})
for(const interactive of [true,false]){
  const times=[]
  for(let i=0;i<12;i++){
    scene.rotation.y+=.015
    const start=performance.now()
    renderer.render(scene,camera,interactive)
    times.push(performance.now()-start)
  }
  const median=times.slice(3).sort((a,b)=>a-b)[4]
  const coverage=renderer.pixels.reduce((sum,pixel)=>sum+(pixel>0),0)
  assert(coverage>0)
  console.log({interactive,coverage,firstMs:times[0].toFixed(1),medianMs:median.toFixed(1)})
}
