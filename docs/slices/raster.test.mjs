import {test} from 'node:test'
import assert from 'node:assert/strict'
import {v3,legacy} from './v3.mjs'
import {geometry,pixels,planes,rasterLayout,locate} from '../../dist/mri/volume.js'
import {paintWindow,windowModel} from '../../dist/mri/window.js'

const I=[[1,0,0],[0,1,0],[0,0,1]]
const window={width:129.5,center:12.125,invert:true}
function volume(T,matrix=I,native=[17,19,11]){
  const values=T.from({length:native.reduce((a,b)=>a*b)},(_,i)=>i*371+29)
  return {values,native,...geometry(native,matrix,[-5,4,13]),slope:-1.25,bias:760.5,padding:29}
}
function compare(vol,fields=window,map=null,alpha=.6,offset=4){
  for(let k=0;k<3;k++){
    const [u,v,w]=planes[k].axes
    for(const z of [0,Math.floor(vol.dim[w]/2),vol.dim[w]-1]){
      const pos=[0,0,0];pos[w]=z
      const size=vol.dim[u]*vol.dim[v]*4
      const buffer=new Uint8ClampedArray(size+offset+4).fill(13),out=buffer.subarray(offset,offset+size)
      const expected=v3.paintWindow(vol,k,pos,map,alpha,null,fields)
      assert.equal(paintWindow(vol,k,pos,map,alpha,out,fields),out)
      assert.deepEqual(out,expected)
      assert.equal(buffer[offset-1],13);assert.equal(buffer.at(-1),13)
    }
  }
}

test('All 48 signed permutations preserve native addresses and rendered bytes',()=>{
  for(const order of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]])for(let bits=0;bits<8;bits++){
    const mat=order.map((axis,r)=>I[axis].map(v=>v*(bits&(1<<r)?-1:1)*[.9,1.25,2.1][r]))
    const vol={...volume(Int16Array,mat),low:-3000,high:2000}
    const stride=rasterLayout(vol)
    assert(stride)
    for(let z=0;z<vol.dim[2];z++)for(let y=0;y<vol.dim[1];y++)for(let x=0;x<vol.dim[0];x++)
      assert.equal((stride[3]??0)+stride[0]*x+stride[1]*y+stride[2]*z,locate(vol,x,y,z))
    compare(vol)
    for(let k=0;k<3;k++)assert.deepEqual(pixels(vol,k,[2,1,3],0,1),legacy.pixels(vol,k,[2,1,3],0,1))
  }
})
test('Oblique and half voxel samples preserve outside black, polarity and rounding',()=>{
  const mat=[[-.6,.66,-.94],[-.45,-.88,1.26],[0,.825,2.1]]
  for(const T of [Uint8Array,Int16Array,Uint16Array,Float32Array]){
    const v=volume(T,mat)
    assert.equal(rasterLayout(v),null)
    compare(v)
    compare({...v,coord:[[.5,0,0,-.5],[0,1,0,1],[0,0,1,-1]],resampled:false})
    compare(v,window,null,0,1)
  }
})
test('All 16 bit codes match v3 under padding, window changes, inversion and threshold',()=>{
  for(const T of [Int16Array,Uint16Array]){
    const v=volume(T,I,[256,256,2])
    for(const settings of [window,{width:1,center:760.5,invert:false},{width:72003,center:-21000,invert:false},window]){
      compare(v,settings)
      compare({...v,bias:93.25,slope:.5,padding:0},settings)
    }
  }
})
test('Byte atlas blend uses unrounded gray, opacity and palette in transfer state',()=>{
  const v=volume(Uint8Array,I,[256,256,2])
  const values=Uint8Array.from(v.values,(_,i)=>i>>>8)
  for(const key of ['gm','wm'])for(const alpha of [0,.63,1]){
    const settings={width:380.5,center:570,invert:key==='gm'}
    compare(v,settings,{key,values},alpha)
    compare(v,settings)
  }
})
test('Sampled window choices retain quantiles, histograms, exclusions and units',()=>{
  for(const T of [Int16Array,Uint16Array,Uint8Array,Float64Array]){
    const v=volume(T,I,[256,256,3])
    if(T===Float64Array){v.values[1]=NaN;v.values[4]=Infinity}
    assert.deepEqual(windowModel(v),v3.windowModel(v))
  }
})
