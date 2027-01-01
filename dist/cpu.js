import {surface} from './surface.js'
// Orthographic fallback for machines without WebGPU and WebGL2.
// The normal table keeps the fragment loop small. Project the visible hemisphere
// with r² = 1 - nz to retain precision along silhouettes, then interpolate per pixel.
const srgb = new Uint8Array(4097)
for (let i=0; i<srgb.length; i++) {
  const v=i/4096
  srgb[i]=Math.round(255*(v<=.0031308 ? 12.92*v : 1.055*v**(1/2.4)-.055))
}
const broad=new Float32Array(65536),tight=new Float32Array(65536),fill=new Float32Array(65536)
const shade = new Float32Array(65536), edge = new Float32Array(65536), shell = new Float32Array(65536)
for (let i=0; i<65536; i++) {
  const a=((i&255)-127.5)/127.5, b=((i>>>8)-127.5)/127.5
  const z=Math.max(0, 1-a*a-b*b), x=a*Math.sqrt(1+z), y=b*Math.sqrt(1+z)
  const normalLight=(-.53*x+.72*y+.55*z)/Math.hypot(.53,.72,.55)
  const normalSpec=(-.25*x+.38*y+.91*z)/Math.hypot(.25,.38,.91)
  const strip=(.88*x+.22*y-.14*z)/Math.hypot(.88,.22,.14)
  shell[i]=.14+3.9*(1-z)**2.2
  shade[i]=4096*(.052+.98*Math.max(normalLight,0)+.055*z)
  edge[i]=4096*(1.16*(1-z)**2.6+.33*Math.max(strip,0)**3)
  broad[i]=4096*Math.max(normalSpec,0)**22
  tight[i]=4096*Math.max(normalSpec,0)**105
  fill[i]=4096*Math.max(0,(.58*x-.68*y+.45*z)/Math.hypot(.58,.68,.45))
}

const linear=n=>n<11 ? n/(255*12.92) : ((n/255+.055)/1.055)**2.4
function channels(color) {
  const v=typeof color==='number'?color:parseInt(String(color).replace('#',''),16)
  return [linear((v>>>16)&255), linear((v>>>8)&255), linear(v&255)]
}

let shellSource,shellAlpha
const shellTable=new Uint32Array(65536)
function skinOpacity(table,alpha) {
  if (shellSource!==table || shellAlpha!==alpha) {
    shellSource=table
    shellAlpha=alpha
    for (let i=0;i<65536;i++) {
      shellTable[i]=table[i] | (Math.round(Math.min(.92,shell[i]*alpha)*255)<<24)
    }
  }
  return shellTable
}

const tables=new Map()
function materialTable(base,rim,look='atlas',profile) {
  const key=base+'|'+rim+'|'+look+'|'+profile
  if (tables.has(key)) return tables.get(key)
  const [r,g,b]=channels(base), [rr,rg,rb]=channels(rim)
  const halo=look==='natural'?.29:look==='xray'?1.52:1
  const gloss=look==='natural'?.35:look==='xray'?.72:1
  const [bounce,soft,peak,edgeGain]=surface(profile,look)
  const table=new Uint32Array(65536)
  for (let i=0; i<table.length; i++) {
    const k=shade[i]+fill[i]*bounce, l=edge[i]*halo*edgeGain+Math.fround(broad[i]*soft+tight[i]*peak)*gloss
    table[i]=srgb[Math.min(4096,r*k+rr*l)|0] |
            (srgb[Math.min(4096,g*k+rg*l)|0]<<8) |
            (srgb[Math.min(4096,b*k+rb*l)|0]<<16)
  }
  if (tables.size>=64) tables.delete(tables.keys().next().value)
  tables.set(key,table)
  return table
}

// Accept standard, interleaved, and quantized normalized Three attributes.
function unpack(attribute,cache) {
  if (!attribute) return null
  if (attribute.array instanceof Float32Array && !attribute.isInterleavedBufferAttribute) return attribute.array
  let entry=cache.get(attribute)
  if (entry && entry.version===attribute.version) return entry.array
  const array=new Float32Array(attribute.count*3)
  for (let i=0; i<attribute.count; i++) {
    array[3*i]=attribute.getX(i)
    array[3*i+1]=attribute.getY(i)
    array[3*i+2]=attribute.getZ(i)
  }
  cache.set(attribute,{array,version:attribute.version})
  return array
}

// Ordered blocks preserve depth ties and the original alpha blending order.
// Only build for indexed, static atlas geometry. Each block stores a conservative
// bounding box and the span of referenced vertices, including shared vertices.
const block=3*96, group=128
const boxes=new WeakMap()
function schedule(geometry,p,w,h,m0,m4,m8,m12,m1,m5,m9,m13) {
  const {index,attributes:{position},drawRange}=geometry
  if (!index || index.count<4096 || !geometry.userData.ranges ||
      drawRange.start!==0 || drawRange.count<index.count) return null
  let batches=boxes.get(geometry)
  if (!batches || batches.index!==index || batches.position!==position ||
      batches.ix!==index.version || batches.pos!==position.version) {
    const src=index.array, n=Math.ceil(index.count/block)
    const bounds=new Float64Array(n*8)
    for (let b=0; b<n; b++) {
      const end=Math.min((b+1)*block,index.count)
      let x0=Infinity,y0=Infinity,z0=Infinity,i0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity,i1=0
      for (let j=b*block;j<end;j++) {
        const v=src[j],i=v*3,x=p[i],y=p[i+1],z=p[i+2]
        x0=Math.min(x0,x);x1=Math.max(x1,x)
        y0=Math.min(y0,y);y1=Math.max(y1,y)
        z0=Math.min(z0,z);z1=Math.max(z1,z)
        i0=Math.min(i0,v);i1=Math.max(i1,v)
      }
      const i=b*8
      bounds[i]=(x0+x1)*.5;bounds[i+1]=(y0+y1)*.5;bounds[i+2]=(z0+z1)*.5
      bounds[i+3]=(x1-x0)*.5;bounds[i+4]=(y1-y0)*.5;bounds[i+5]=(z1-z0)*.5
      bounds[i+6]=Math.floor(i0/group);bounds[i+7]=Math.floor(i1/group)+1
    }
    batches={index,position,ix:index.version,pos:position.version,
      bounds,runs:new Int32Array(n*2),active:new Int32Array(Math.ceil(position.count/group)+1)}
    boxes.set(geometry,batches)
  }
  // Test each projected box against the viewport with a spare pixel of
  // margin for rounding. A difference array marks all vertex groups needed
  // by any visible block. Neighboring blocks share one index run.
  const {bounds,runs,active}=batches
  active.fill(0)
  let size=0,inside=false
  for (let j=0,b=0;j<bounds.length;j+=8,b+=block) {
    const x=bounds[j],y=bounds[j+1],z=bounds[j+2],a=bounds[j+3],c=bounds[j+4],d=bounds[j+5]
    if (Math.abs(m0*x+m4*y+m8*z+m12-w*.5)>w*.5+Math.abs(m0)*a+Math.abs(m4)*c+Math.abs(m8)*d+1 ||
        Math.abs(m1*x+m5*y+m9*z+m13-h*.5)>h*.5+Math.abs(m1)*a+Math.abs(m5)*c+Math.abs(m9)*d+1) {
      inside=false
      continue
    }
    if(!inside){runs[size]=b;size+=2;inside=true}
    runs[size-1]=Math.min(index.count,b+block)
    active[bounds[j+6]]++
    active[bounds[j+7]]--
  }
  batches.size=size
  return batches
}

// Transform into pixel coordinates with centers at integers and z increasing
// toward the viewer. Translation of the orthographic projection supports pan.
function transform(mesh,camera,w,h,out,cache,target) {
  mesh.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld)
  const m=mesh.modelViewMatrix.elements,q=camera.projectionMatrix.elements
  const sphere=mesh.geometry.boundingSphere
  if (mesh.frustumCulled && sphere) {
    const {x,y,z}=sphere.center
    const radius=sphere.radius*mesh.modelViewMatrix.getMaxScaleOnAxis()
    const cx=m[0]*x+m[4]*y+m[8]*z+m[12]
    const cy=m[1]*x+m[5]*y+m[9]*z+m[13]
    const cz=m[2]*x+m[6]*y+m[10]*z+m[14]
    if (Math.abs(cx*q[0]+q[12])>1+Math.abs(radius*q[0]) ||
        Math.abs(cy*q[5]+q[13])>1+Math.abs(radius*q[5]) ||
        cz-radius>-camera.near || cz+radius < -camera.far) return false
  }
  const {position,normal}=mesh.geometry.attributes
  const p=unpack(position,cache), n=unpack(normal,cache)
  const t=mesh.normalMatrix.getNormalMatrix(mesh.modelViewMatrix).elements
  const sx=q[0]*w*.5,sy=-q[5]*h*.5
  const m0=sx*m[0],m4=sx*m[4],m8=sx*m[8],m12=sx*m[12]+(1+q[12])*w*.5-.5
  const m1=sy*m[1],m5=sy*m[5],m9=sy*m[9],m13=sy*m[13]+(1-q[13])*h*.5-.5
  const m2=m[2],m6=m[6],m10=m[10],m14=m[14]
  const t0=t[0],t3=t[3],t6=t[6],t1=t[1],t4=t[4],t7=t[7],t2=t[2],t5=t[5],t8=t[8]
  const batches=target.batches=schedule(mesh.geometry,p,w,h,m0,m4,m8,m12,m1,m5,m9,m13)
  if (batches && !batches.size) return false
  let needed=0
  for (let k=0;k*group*3<p.length;k++){
    if (batches) {
      needed+=batches.active[k]
      if (!needed) continue
    }
    const end=Math.min((k+1)*group*3,p.length)
    for (let i=k*group*3,j=k*group*5;i<end;i+=3,j+=5) {
      const x=p[i],y=p[i+1],z=p[i+2]
      out[j]=m0*x+m4*y+m8*z+m12
      out[j+1]=m1*x+m5*y+m9*z+m13
      out[j+2]=m2*x+m6*y+m10*z+m14
      if (!n) { out[j+3]=128; out[j+4]=128; continue }
      const a=n[i],b=n[i+1],c=n[i+2]
      const nx=t0*a+t3*b+t6*c, ny=t1*a+t4*b+t7*c, nz=t2*a+t5*b+t8*c
      const len2=nx*nx+ny*ny+nz*nz
      const scale=127.5/Math.sqrt((len2+Math.abs(nz)*Math.sqrt(len2)) || 1)
      out[j+3]=128+nx*scale
      out[j+4]=128+ny*scale
    }
  }
  return true
}

function rasterize(target,mesh,paint) {
  const {width:w,height:h,depth,front,covered,vertices:p}=target
  const cut=target.plane
  const skin=mesh.name==='skin'
  const lut=materialTable(paint.base,paint.rim,paint.look,paint.profile)
  const table=skin?skinOpacity(lut,paint.alpha):lut
  const opacity=skin?0:Math.min(255,Math.round(paint.alpha*255))<<24
  const {index,drawRange,attributes}=mesh.geometry
  const cavity=attributes.cavity?.array
  const idx=index?.array
  const last=Math.min(idx?idx.length:attributes.position.count,drawRange.start+drawRange.count)
  const side=mesh.material.side
  const cull=side===2 ? 0 : (side===1 ? -1 : 1)*(mesh.matrixWorld.determinant()<0?-1:1)
  let count=target.count
  const batches=target.batches
  for (let run=0;run<(batches?batches.size:2);run+=2){
    const stopAt=batches?batches.runs[run+1]:last
    for (let i=batches?batches.runs[run]:drawRange.start; i+2<stopAt; i+=3) {
      let a=5*(idx?idx[i]:i), b=5*(idx?idx[i+1]:i+1), c=5*(idx?idx[i+2]:i+2)
      const x0=p[a],y0=p[a+1],x1=p[b],y1=p[b+1],x2=p[c],y2=p[c+1]
      const det=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
      if (det*cull>0 || Math.abs(det)<1e-8) continue
      if ((x0<0&&x1<0&&x2<0)||(x0>=w&&x1>=w&&x2>=w)) continue
      const start=Math.max(0,Math.ceil(Math.min(y0,y1,y2))),end=Math.min(h,Math.ceil(Math.max(y0,y1,y2)))
      if (start>=end) continue
      // Scan the long edge and the two short edges. Exclude bottom and right
      // boundaries, so adjacent triangles share exactly one owner per pixel.
      if (p[a+1]>p[b+1]) { const t=a; a=b; b=t }
      if (p[b+1]>p[c+1]) { const t=b; b=c; c=t }
      if (p[a+1]>p[b+1]) { const t=a; a=b; b=t }
      const ya=p[a+1],yb=p[b+1],yc=p[c+1]
      const xa=p[a], xb=p[b], xc=p[c]
      const ab=yb===ya?0:(xb-xa)/(yb-ya), ac=(xc-xa)/(yc-ya), bc=yc===yb?0:(xc-xb)/(yc-yb)
      // Reject subpixel faces without any covered samples before loading
      // depth, material and normals or dividing by the projected area.
      if (end===start+1) {
        const dy=start-ya
        const left=xa+ac*dy, right=start<yb?xa+ab*dy:xb+bc*(start-yb)
        if (Math.ceil(left)===Math.ceil(right))continue
      }
      const inv=1/((xb-xa)*(yc-ya)-(xc-xa)*(yb-ya))
      const da=(yc-ya)*inv, db=(yb-ya)*inv,dc=(xb-xa)*inv,dd=(xc-xa)*inv
      const za=p[a+2],zb=p[b+2]-za,zc=p[c+2]-za
      const shade=cavity?(cavity[a/5]+cavity[b/5]+cavity[c/5])/3:1
      const ua=p[a+3],ub=p[b+3]-ua,uc=p[c+3]-ua
      const va=p[a+4],vb=p[b+4]-va,vc=p[c+4]-va
      const dz=zb*da-zc*db,du=ub*da-uc*db,dv=vb*da-vc*db
      const dzy=zc*dc-zb*dd,duy=uc*dc-ub*dd,dvy=vc*dc-vb*dd
      for (let y=start; y<end; y++) {
        const dy=y-ya
        const left=xa+ac*dy, right=y<yb?xa+ab*dy:xb+bc*(y-yb)
        const x=Math.max(0,Math.ceil(Math.min(left,right)))
        const stop=Math.min(w,Math.ceil(Math.max(left,right)))
        if (x>=stop) continue
        const dx=x-xa
        let z=za+dz*dx+dzy*dy, u=ua+du*dx+duy*dy,v=va+dv*dx+dvy*dy
        const offset=y*w
        for (let k=offset+x; k<offset+stop; k++,z+=dz,u+=du,v+=dv) {
          if (z<=depth[k] || (cut && cut[0]*(k-offset)+cut[1]*y+cut[2]*z>cut[3])) continue
          if (depth[k]===-Infinity) covered[count++]=k
          depth[k]=z
          const raw=table[(u|0)+((v|0)<<8)]
          if(!cavity){front[k]=raw|opacity;continue}
          const f=128*Math.sqrt(Math.min(1,shade*Math.min(1.13,Math.max(.46,.91+(z+4)*2.9))))|0
          front[k]=((((raw&0xff00ff)*f)>>>7)&0xff00ff)|((((raw&0xff00)*f)>>>7)&0xff00)|(raw&0xff000000)|opacity
        }
      }
    }
  }
  target.count=count
}

function composite(target) {
  target.beforeComposite?.(target)
  const {pixels,front,covered,depth,count}=target
  for (let j=0; j<count; j++) {
    const i=covered[j],src=front[i],dst=pixels[i]
    depth[i]=-Infinity
    const alpha=src>>>24
    if (alpha===255 || dst===0) {pixels[i]=src; continue}
    const back=(dst>>>24)*(1-alpha/255),sum=alpha+back
    const s=alpha/sum,d=1-s
    pixels[i]=Math.round((src&255)*s+(dst&255)*d) |
      (Math.round(((src>>>8)&255)*s+((dst>>>8)&255)*d)<<8) |
      (Math.round(((src>>>16)&255)*s+((dst>>>16)&255)*d)<<16) |
      (Math.round(sum)<<24)
  }
  target.count=0
}

export class SoftwareRenderer {
  constructor({canvas}) {
    this.domElement=canvas
    this.ctx=canvas.getContext('2d',{alpha:true})
    this.cache=new WeakMap()
    this.count=0
    this.vertices=new Float32Array(0)
    this.setSize(canvas.width||1,canvas.height||1)
  }
  setSize(w,h) {
    const size=Math.min(1,Math.sqrt(4_000_000/(w*h)))
    this.fullW=Math.max(1,Math.round(w*size))
    this.fullH=Math.max(1,Math.round(h*size))
  }
  resize(w,h) {
    if (this.width===w&&this.height===h) return
    this.width=w
    this.height=h
    this.frame=this.ctx.createImageData(w,h)
    this.pixels=new Uint32Array(this.frame.data.buffer)
    const size=w*h
    if (!this.depth || size>this.depth.length) {
      this.depth=new Float32Array(size).fill(-Infinity)
      this.front=new Uint32Array(size)
      this.covered=new Uint32Array(size)
    }
  }
  render(scene,camera,interactive=false,cssW=this.fullW,cssH=this.fullH) {
    const pixels=this.fullW*this.fullH
    const factor=interactive==='motion'
      ? Math.min(1,cssW/this.fullW,cssH/this.fullH,Math.sqrt(1150000/pixels))
      : interactive ? Math.min(.6,Math.sqrt(360000/pixels)) : 1
    this.resize(Math.max(1,Math.round(this.fullW*factor)),Math.max(1,Math.round(this.fullH*factor)))
    this.pixels.fill(0)
    scene.updateMatrixWorld()
    if (!camera.parent) camera.updateMatrixWorld()
    this.plane=null
    if(this.clip){
      // Orthographic inverse of pixel centers, then camera space to world.
      const j="xyz".indexOf(this.clip.axis),m=camera.matrixWorld.elements
      const a=(camera.right-camera.left)/this.width,b=(camera.bottom-camera.top)/this.height
      this.plane=[a*m[j],b*m[j+4],m[j+8],this.clip.value-m[j+12]-(camera.left+a/2)*m[j]-(camera.top+b/2)*m[j+4]]
    }
    const meshes=[]
    scene.traverseVisible(mesh=>{
      if (mesh.isMesh && mesh.material.visible && mesh.material.userData.paint?.alpha>0 && mesh.layers.test(camera.layers)) meshes.push(mesh)
    })
    meshes.sort((a,b)=>a.renderOrder-b.renderOrder)
    let order
    for (const mesh of meshes) {
      if (order!==mesh.renderOrder && this.count) composite(this)
      order=mesh.renderOrder
      const n=mesh.geometry.attributes.position.count*5
      if (n>this.vertices.length) this.vertices=new Float32Array(n)
      if (transform(mesh,camera,this.width,this.height,this.vertices,this.cache,this)) {
        rasterize(this,mesh,mesh.material.userData.paint)
      }
    }
    composite(this)
    this.batches=null
    // Changing canvas dimensions clears the displayed bitmap. Keep the old
    // frame visible while rasterizing the next one, including quality changes.
    if(this.domElement.width!==this.width)this.domElement.width=this.width
    if(this.domElement.height!==this.height)this.domElement.height=this.height
    this.ctx.putImageData(this.frame,0,0)
  }
  dispose() {
    this.batches=this.depth=this.front=this.covered=this.frame=this.pixels=this.vertices=null
    this.cache=new WeakMap()
  }
}
