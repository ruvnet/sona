import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from '../../dist/vendor/three.core.min.js'
import { SoftwareRenderer } from '../../dist/cpu.js'

// Omitting the batched mesh marker routes the same geometry through a full scan.
function setup() {
  const renderer=new SoftwareRenderer({canvas:{getContext:()=>({
    createImageData:(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}),
    putImageData(){}
  })}})
  renderer.setSize(227,173)
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,100)
  camera.position.z=4
  const geometry=new T.SphereGeometry(.87,86,75)
  const material=new T.MeshBasicMaterial()
  material.userData.paint={base:'#b81d24',rim:'#fafacc',alpha:.6}
  const mesh=new T.Mesh(geometry,material)
  mesh.frustumCulled=false
  scene.add(mesh)
  function compare(){
    geometry.userData.ranges=[]
    renderer.render(scene,camera,true)
    const fast=renderer.pixels.slice()
    delete geometry.userData.ranges
    renderer.render(scene,camera,true)
    assert.deepEqual(fast,renderer.pixels)
    return fast.some(Boolean)
  }
  return {compare,geometry,mesh,renderer}
}
test('Ordered block culling agrees on moving, mirrored and clipped edges',()=>{
  const {mesh,compare,renderer}=setup()
  for(let i=0;i<18;i++){
    mesh.position.set(.3*i-2.6,Math.sin(i)*.45,0)
    mesh.scale.set(i%2?-.85:1,1,.78)
    mesh.rotation.set(i*.25,i*.16,i*.18)
    renderer.clip=i%3?{axis:'x',value:.3}:null
    const visible=compare()
    if(i===0||i===17)assert(!visible)
    if(i===8||i===10)assert(visible)
  }
})
test('Position and index updates invalidate bounds and incomplete ranges use a full scan',()=>{
  const {geometry:g,compare}=setup()
  assert(compare())
  g.translate(3,0,0)
  assert(!compare())
  g.translate(-3,0,0)
  assert(compare())
  const src=g.index.array
  const original=src.slice()
  src.fill(0)
  g.index.needsUpdate=true
  assert(!compare())
  src.set(original)
  g.index.needsUpdate=true
  assert(compare())
  g.setDrawRange(24,4521)
  compare()
  g.setDrawRange(24,0)
  assert(!compare())
})
