// Inputs and coordinate conventions follow Naturalpad Studio's InstantHMR fit2
// interface. This adapter takes one centered subject. There is no detector.
export const specs = [
  {name:'instanthmr-medium-commercial-fit2.onnx', size:83250873, sha256:'b57bfb83201f6c1a1607abd5a4f747bad5de104d7c9fcfe5c99a9266e9878459'},
  {name:'mhr-body.onnx', size:12676712, sha256:'eca2224d724f91b9e4f4bd7c86f6eafc74ab59ff0494bfb462e375cd04dac0fb'}
]
export const names = (() => {
  const pair = name => ['left_'+name,'right_'+name]
  const limb = (side,list) => list.map(part=>side+'_'+part)
  const toes = ['big_toe_tip','small_toe_tip','heel']
  const hand = ['thumb','index','middle','ring','pinky'].flatMap(finger=>
    limb(finger,['tip','first_joint','second_joint','third_joint'])).concat('wrist')
  return ['nose', ...['eye','ear','shoulder','elbow','hip','knee','ankle'].flatMap(pair),
    ...limb('left',toes), ...limb('right',toes), ...limb('right',hand), ...limb('left',hand),
    ...['olecranon','cubital_fossa','acromion'].flatMap(pair), 'neck']
})()

export function orderFiles(files){
  const list = Array.from(files||[])
  if(list.length!==2) throw Error('Select both InstantHMR ONNX files together.')
  return specs.map(item=>{
    const file=list.find(f=>f.size===item.size)
    if(!file) throw Error('Missing or incomplete weights. Check '+item.name+'.')
    return file
  })
}
async function verified(file, spec){
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!globalThis.crypto?.subtle) throw Error('Model verification requires HTTPS or localhost.')
  const digest = await crypto.subtle.digest('SHA-256',bytes)
  const sha = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  if(sha!==spec.sha256) throw Error('Unexpected model contents. Download '+spec.name+' again.')
  return bytes
}

// Two letterboxed square crops. Sample at destination pixel centers in the
// original oriented source. Black padding and bilinear interpolation match
// the upstream affine crop to within the OpenCV fractional table precision.
export function cropInput({rgba,width:w,height:h,box=[0,0,w,h]}){
  if(![w,h].every(n=>Number.isInteger(n)&&n>=16&&n<=12000)||w*h>50000000||rgba?.length!==w*h*4)
    throw Error('Invalid image dimensions for a body fit.')
  const [l,t,r,b]=box
  if(![l,t,r,b].every(Number.isFinite)||r-l<16||b-t<16||l<0||t<0||r>w||b>h)
    throw Error('Choose a valid person rectangle.')
  const cx=(l+r)/2, cy=(t+b)/2, f=Math.hypot(w,h)*1.05, n=288
  const image=new Uint8Array(n*n*6),cond=[],squares=[]
  const idx=(x,y)=>x<0||y<0||x>=w||y>=h?-4:(y*w+x)*4
  let k=0
  for(const factor of [.9,.7]){
    const size = Math.max(r-l,b-t)*factor/.866
    const x0=Math.floor(cx-size*.6),y0=Math.floor(cy-size*.6)
    const sw=Math.ceil(cx+size*.6)-x0,sh=Math.ceil(cy+size*.6)-y0
    cond.push(Math.atan((cx-w/2)/f),Math.atan((cy-h/2)/f),size/f)
    squares.push(x0,y0,sw,sh)
    for(let j=0;j<n;j++){
      const y=y0+(j+.5)*sh/n-.5, iy=Math.floor(y), dy=y-iy
      for(let i=0;i<n;i++){
        const x=x0+(i+.5)*sw/n-.5, ix=Math.floor(x), dx=x-ix
        const a=idx(ix,iy),b=idx(ix+1,iy),c=idx(ix,iy+1),d=idx(ix+1,iy+1)
        for(let z=0;z<3;z++){
          const u=(rgba[a+z]||0)*(1-dx)+(rgba[b+z]||0)*dx
          const v=(rgba[c+z]||0)*(1-dx)+(rgba[d+z]||0)*dx
          image[k++]=Math.round(u*(1-dy)+v*dy)
        }
      }
    }
  }
  return {image,cond,squares,cam:[f,w/2,h/2],width:w,height:h}
}

// Read the documented mesh_faces metadata property of the pinned MHR graph.
// ORT Web does not expose get_modelmeta(). Parse just the protobuf fields
// on the outer ModelProto and metadata string entries.
function* fields(data){
  let i=0
  function integer(){
    let n=0
    for(let mul=1; i<data.length&&mul<=2**49;mul*=128){
      const b=data[i++]
      n+=mul*(b&127)
      if(b<128)return n
    }
    throw Error('Invalid ONNX header.')
  }
  while(i<data.length){
    const tag=integer(), type=tag&7
    if(type===0){ integer(); continue }
    const len=type===2?integer():type===1?8:type===5?4:-1
    if(len<0||i+len>data.length)throw Error('Invalid ONNX metadata.')
    if(type===2) yield [tag>>>3,data.subarray(i,i+len)]
    i+=len
  }
}
function topology(bytes){
  const decode=new TextDecoder()
  for(const [index,entry] of fields(bytes)){
    if(index!==14)continue
    const kv=new Map(fields(entry))
    if(decode.decode(kv.get(1))!=='mesh_faces')continue
    const raw=atob(decode.decode(kv.get(2)))
    if(raw.length!==36874*12)break
    const view=new DataView(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
    return Array.from({length:36874},(_,i)=>[0,4,8].map(j=>{
      const v=view.getUint32(i*12+j,true)
      if(v>=18439)throw Error('Invalid MHR vertex reference.')
      return v
    }))
  }
  throw Error('Missing mesh topology in MHR body metadata.')
}

const round=n=>Math.round(n*1e6)/1e6
function xyz(a,i=0){return [round(a[i]),round(-a[i+1]),round(-a[i+2])]}
function array(tensor,length){
  if(tensor.data.length!==length||!tensor.data.every(Number.isFinite))
    throw Error('The model could not establish a finite body fit. Try another photo.')
  return tensor.data
}
export async function recover(input,files,status=()=>{}){
  const pair=orderFiles(files)
  status('Checking pose weights…')
  let model=await verified(pair[0],specs[0])
  status('Starting local ONNX runtime…')
  const ort=await import('./ort.js')
  ort.env.logLevel='error'
  ort.env.wasm.numThreads=1
  ort.env.wasm.proxy=false
  ort.env.wasm.wasmPaths={mjs:new URL('./loader.js',import.meta.url).href}
  const opts={executionProviders:['wasm'],executionMode:'sequential',enableCpuMemArena:false}
  const t=(array,dims)=>new ort.Tensor('float32',Float32Array.from(array),dims)
  const {image,width,height,squares,cond,cam}=input
  status('Estimating body shape and pose…')
  const net=await ort.InferenceSession.create(model,opts)
  model=null
  let pose
  try{
    pose=await net.run({image:new ort.Tensor('uint8',image,[2,288,288,3]),cliff_cond:t(cond,[2,3]),crop_box:t(squares,[2,4]),cam:t(cam,[1,3])})
  }finally{await net.release()}
  const mhr=Array.from(array(pose.mhr_params,204))
  const shape=Array.from(array(pose.shape_params,45))
  const keypoints=array(pose.joints_2d,140)
  const cameraTranslation=xyz(array(pose.cam_trans,3))
  status('Checking body weights…')
  const rig=await verified(pair[1],specs[1])
  const faces=topology(rig)
  status('Reconstructing the body surface…')
  const body=await ort.InferenceSession.create(rig,opts)
  let out
  try{out=await body.run({mhr_params:pose.mhr_params,shape_params:pose.shape_params})}
  finally{await body.release()}
  const positions=array(out.vertices,18439*3),landmarks=array(out.joints_3d,70*3)
  return {
    schema:'soma.body.v1',source:'InstantHMR',model:'medium-commercial-fit2',
    width,height,names,units:'m',axes:'right/up/toward camera',origin:'body local',
    focalPx:round(cam[0]),cameraTranslation,
    points:names.map((_,i)=>[round(keypoints[2*i]),round(keypoints[2*i+1])]),
    joints:names.map((_,i)=>xyz(landmarks,3*i)),
    vertices:Array.from({length:18439},(_,i)=>xyz(positions,3*i)),faces,mhr,shape,
    attribution:'InstantHMR by Naturalpad Studio. Uses Meta SAM 3D Body and Momentum Human Rig. See SAM and Apache licenses.',
    license:'https://huggingface.co/momolesang/InstantHMR/blob/main/LICENSE',
    scope:'Estimated external mesh. Uncalibrated scale. No internal observations or medical findings.'
  }
}
