// Draw the actual selection in the inspection card even for structures
// without a precomputed illustration. No second GPU context is needed.
import * as T from 'three/webgpu'
import {SoftwareRenderer} from './cpu.js'
const renderer=new SoftwareRenderer({canvas:document.createElement('canvas')})
renderer.setSize(232,232)
const camera=new T.OrthographicCamera(-1,1,1,-1,.001,8)
const scene=new T.Scene()
export function illustrate(geometry,paint,output){
 geometry.computeBoundingBox()
 const center=geometry.boundingBox.getCenter(new T.Vector3())
 const size=geometry.boundingBox.getSize(new T.Vector3())
 const scale=1.78/Math.max(size.x,size.y,size.z,.0001)
 const model=new T.Mesh(geometry,{visible:true,userData:{paint:{...paint,alpha:1}}})
 scene.add(model)
 camera.position.copy(center).add(new T.Vector3(.82,.3,3.6))
 camera.lookAt(center)
 camera.zoom=scale
 camera.updateProjectionMatrix()
 renderer.render(scene,camera)
 output.src=renderer.domElement.toDataURL()
 scene.remove(model)
}
