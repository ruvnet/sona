// Standalone Node 24 geometry benchmark. Excludes loading, inference and draw.
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {MeshoptDecoder} from '../../dist/vendor/meshopt_decoder.module.js'
import {fitAtlas,bindAtlas} from '../../dist/mirror/fit.js'
const dir=fileURLToPath(new URL('../../dist/',import.meta.url))
registerHooks({resolve(specifier,context,nextResolve){
 const file={'three':'three.webgpu.min.js','three/webgpu':'three.webgpu.min.js','three/tsl':'three.tsl.min.js'}[specifier]
 return nextResolve(file?dir+'vendor/'+file:specifier,context)
}})
const {GLTFLoader}=await import(dir+'vendor/gltf.js')
const {joinMeshes}=await import(dir+'engine.js')
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const b=JSON.parse(await readFile(dir+'mirror/instant/example.json')),f=fitAtlas(b)
function baseline({positions:p,indices,weights},out){
 const mats=f.matrices
 for(let k=0,v=0;k<p.length;k+=3,v+=2){
  const x=p[k],y=p[k+1],z=p[k+2],i=indices[v]<<4,j=indices[v+1]<<4
  const t=weights[v+1],u=weights[v]
  for(let d=0;d<3;d++){
   const a=i+d,b=j+d
   out[k+d]=u*(x*mats[a]+y*mats[a+4]+z*mats[a+8]+mats[a+12])
           +t*(x*mats[b]+y*mats[b+4]+z*mats[b+8]+mats[b+12])
  }
 }
}
function run(fn,binding,out){
 const t=performance.now()
 fn(binding,out)
 return performance.now()-t
}
const percentile=(a,q)=>+a.sort((a,b)=>a-b)[Math.ceil(q*a.length)-1].toFixed(3)
const rows=[]
for(const layer of ['skeleton-lite','muscles-lite','organs-lite','nerves-lite','arteries-lite','veins-lite','skin']){
 const raw=await readFile(dir+'models/'+layer+'.glb')
 const {scene}=await loader.parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')
 const nodes=[];scene.updateMatrixWorld(true)
 scene.traverse(m=>{if(m.isMesh)nodes.push(m)})
 const mesh=joinMeshes(nodes),p=mesh.attributes.position.array
 const binding=bindAtlas(p),out=new Float32Array(p.length),expected=out.slice()
 const before=[],after=[]
 for(let i=0;i<46;i++){
  // Alternate execution order, discarding the first six paired observations.
  if(i%2)before.push(run(baseline,binding,expected))
  after.push(run(f.applyTo,binding,out))
  if(!(i%2))before.push(run(baseline,binding,expected))
 }
 before.splice(0,6);after.splice(0,6)
 for(let i=0;i<out.length;i++)assert.ok(Math.abs(out[i]-expected[i])<1e-6)
 rows.push({layer,vertices:p.length/3,baseP50:percentile(before,.50),
            fastP50:percentile(after,.50),fastP95:percentile(after,.95)})
}
console.log(process.version,'median and P95 in milliseconds')
console.table(rows)
