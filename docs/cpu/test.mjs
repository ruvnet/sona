import { SoftwareRenderer } from '../../dist/cpu.js'
import * as T from '../../dist/vendor/three.core.min.js'
import assert from 'node:assert/strict'

let image
const canvas={getContext(type){
  assert.equal(type,'2d')
  return {
    createImageData(width,height){return {width,height,data:new Uint8ClampedArray(width*height*4)}},
    putImageData(frame){image=frame}
  }
}}
const scene=new T.Scene()
const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
camera.position.z=5
const renderer=new SoftwareRenderer({canvas})
renderer.setSize(128,128)
function make(geo,color,z,order,opacity){
  const mat=new T.MeshBasicMaterial()
  mat.userData.paint={base:color,rim:'#000000',alpha:opacity}
  const mesh=new T.Mesh(geo,mat)
  mesh.position.z=z
  mesh.renderOrder=order
  scene.add(mesh)
  return mesh
}
function pixel(x=64,y=64){
  const i=4*(x+image.width*y)
  return [...image.data.subarray(i,i+4)]
}
const plane=make(new T.PlaneGeometry(), '#ff0000',0,10,1)
renderer.render(scene,camera)
assert.deepEqual(pixel(0,0),[0,0,0,0])
assert.equal(image.data.filter((v,i)=>i%4===3&&v===255).length,64*64)
assert(pixel()[0]>180)
assert.equal(pixel()[1],0)
const sphere=make(new T.SphereGeometry(.3,24,16), '#0000ff',1,10,1)
renderer.render(scene,camera)
assert(pixel()[2]>180)
plane.position.z=2
renderer.render(scene,camera)
assert.equal(pixel()[2],0)
sphere.renderOrder=20
sphere.material.userData.paint.alpha=.5
renderer.render(scene,camera)
assert(pixel()[0]>90&&pixel()[2]>90)
assert.equal(pixel()[3],255)
plane.visible=false
renderer.render(scene,camera)
assert.equal(pixel()[3],128)
sphere.rotation.x=1
sphere.position.x=.75
renderer.render(scene,camera)
assert.equal(pixel()[3],0)
assert.equal(pixel(112,64)[3],128)
camera.position.x=.75
renderer.render(scene,camera)
assert.equal(pixel()[3],128)
sphere.visible=false
renderer.render(scene,camera)
assert(image.data.every(n=>n===0))
renderer.render(scene,camera,true)
assert(image.width<128)
renderer.render(scene,camera,false)
assert.equal(image.width,128)
camera.position.x=0
const shell=make(new T.PlaneGeometry().toNonIndexed(),'#228888',0,1,1)
shell.name='skin'
shell.geometry.computeBoundingSphere()
renderer.render(scene,camera)
assert.equal(pixel()[3],Math.round(.14*255))
shell.rotation.y=Math.PI/3
renderer.render(scene,camera)
assert.equal(pixel()[3],235)
shell.position.x=10
renderer.render(scene,camera)
assert(image.data.every(n=>n===0))
renderer.setSize(2048,1440)
renderer.render(scene,camera,'motion',1024,720)
assert.equal(image.width,1024)
assert.equal(image.height,720)
renderer.render(scene,camera,'motion',2048,1440)
assert(Math.abs(image.width*image.height-1150000)<1500)
renderer.render(scene,camera,true)
assert(Math.abs(image.width*image.height-360000)<1200)
console.log('Passed coverage, shading, depth, layer order, alpha, pan, visibility, skin angle, and resolution tests.')
if (process.argv.includes('--bench')) {
  scene.clear()
  camera.position.x=0
  const ball=make(new T.SphereGeometry(.8,720,700),'#15aadd',0,3,1)
  ball.material.userData.paint.rim='#d5feff'
  renderer.setSize(1600,1000)
  for (const moving of [true,false]) {
    const times=[]
    for (let i=0;i<15;i++) {
      ball.rotation.x+=.02
      const t=performance.now()
      renderer.render(scene,camera,moving)
      if(i>3)times.push(performance.now()-t)
    }
    const median=times.sort((a,b)=>a-b)[5]
    console.log('Triangles',ball.geometry.index.count/3,'pixels',image.width*image.height,'median ms',median.toFixed(2))
  }
}
