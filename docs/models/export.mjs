import {Document,NodeIO,Logger} from '@gltf-transform/core'
import {ALL_EXTENSIONS} from '@gltf-transform/extensions'
import {meshopt} from '@gltf-transform/functions'
import {MeshoptEncoder} from 'meshoptimizer'
import fs from 'node:fs'
await MeshoptEncoder.ready
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder})
const dist=(process.env.MODELS || '../../dist/models')+'/'
const credit='BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International'
for(const layer of process.argv.slice(2)){
 const doc=new Document(), scene=doc.createScene('Atlas'), buffer=doc.createBuffer()
 doc.getRoot().getAsset().copyright=credit
 doc.setLogger(new Logger(Logger.Verbosity.WARN))
 const data=fs.readFileSync('raw/'+layer+'.bin'), metadata=JSON.parse(fs.readFileSync('raw/'+layer+'.json','utf8'))
 let offset=data.byteOffset
 const attr=(type,ctor,size)=>{let arr=new ctor(data.buffer,offset,size);offset+=arr.byteLength;return doc.createAccessor().setType(type).setArray(arr).setBuffer(buffer)}
 const mat = doc.createMaterial().setBaseColorFactor([.9,.9,.9,1]).setMetallicFactor(0).setRoughnessFactor(.6)
 for (const {name,id,verts,triangles} of metadata){
  const prim=doc.createPrimitive().setAttribute('POSITION',attr('VEC3',Float32Array,3*verts)).setAttribute('NORMAL',attr('VEC3',Float32Array,3*verts)).setIndices(attr('SCALAR',Uint32Array,3*triangles)).setMaterial(mat)
  const mesh=doc.createMesh().addPrimitive(prim)
  scene.addChild(doc.createNode(id).setMesh(mesh).setExtras({label:name}))
 }
 if(offset-data.byteOffset!==data.byteLength)throw new Error('bad length')
 await doc.transform(meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:15,quantizeNormal:8}))
 await io.write(dist+layer+'.glb',doc)
 console.log(layer,fs.statSync(dist+layer+'.glb').size)
}
const all=['skeleton','organs','arteries','veins','nerves','muscles','skin'].flatMap(n=>fs.existsSync('raw/'+n+'.json')?JSON.parse(fs.readFileSync('raw/'+n+'.json')):[])
fs.writeFileSync(dist+'index.json',JSON.stringify(all))
