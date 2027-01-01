import {planes,locate} from '../mri/volume.js'
const unit=k=>[0,1,2].map(i=>Number(i===k))
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const combine=(a,b,x,y)=>a.map((v,i)=>v*x+b[i]*y)
const rad=Math.PI/180
export function basis(axis,tilt,turn){
 const [x,y,z]=planes[axis].axes.map(unit)
 const c=Math.cos(tilt*rad),s=Math.sin(tilt*rad),u=Math.cos(turn*rad),t=Math.sin(turn*rad)
 const up=combine(y,z,c,s),normal=combine(z,y,c,-s)
 return {up,right:combine(x,normal,u,t),normal:combine(normal,x,u,-t)}
}
export function bounds(vol,pivot,normal){
 let min=-Infinity,max=Infinity
 for(let k=0;k<3;k++){
  if(Math.abs(normal[k])<1e-10)continue
  const lo=-pivot[k]*vol.step[k]/normal[k],hi=(vol.dim[k]-1-pivot[k])*vol.step[k]/normal[k]
  min=Math.max(min,Math.min(lo,hi));max=Math.min(max,Math.max(lo,hi))
 }
 return [min,max]
}
export function orientation(axis,known){
 const i=axis.map((v,i)=>[Math.abs(v),known?(v>0?'RAS':'LPI')[i]:(v>0?'+':'−')+'IJK'[i]])
 return i.sort((a,b)=>b[0]-a[0]).filter(([v])=>v>.22).map(([,s])=>s).join('')
}
export function layout(vol,pivot,{axis,tilt,turn,offset,zoom},n){
 const {right,up,normal}=basis(axis,tilt,turn)
 const center=pivot.map((p,i)=>p+normal[i]*offset/vol.step[i])
 const pitch=Math.max(...vol.dim.map((d,k)=>d*vol.step[k]))/(n*.94*zoom)
 const dx=right.map((v,i)=>v*pitch/vol.step[i]),dy=up.map((v,i)=>-v*pitch/vol.step[i])
 const corner=center.map((p,i)=>p-(n-1)*.5*(dx[i]+dy[i]))
 const point=(x,y)=>corner.map((p,i)=>p+x*dx[i]+y*dy[i])
 return {right,up,normal,center,pitch,dx,dy,point,n}
}
export function intersection(ref,plane,step){
 const physical=a=>a.map((v,i)=>v*step[i])
 const at=dot(physical(ref.point(0,0).map((v,i)=>v-plane.center[i])),plane.normal)
 const dx=dot(physical(ref.dx),plane.normal),dy=dot(physical(ref.dy),plane.normal)
 if(Math.hypot(dx,dy)<ref.pitch*1e-8)return Math.abs(at)<ref.pitch*.01?'same':null
 const last=ref.n-1,pts=[]
 for(const p of [0,last]){
  if(Math.abs(dy)>ref.pitch*1e-10)pts.push([p,-(at+dx*p)/dy])
  if(Math.abs(dx)>ref.pitch*1e-10)pts.push([-(at+dy*p)/dx,p])
 }
 const hits=pts.filter(a=>a.every(v=>v>=-1e-6&&v<last+1e-6))
 if(hits.length<2)return null
 return [hits[0],hits.find(([x,y])=>Math.hypot(x-hits[0][0],y-hits[0][1])>1e-6)||hits[0]]
}
export function scalar(v,x,y,z,linear){
 const [w,h,d]=v.native,a=v.values
 if(x<-.00001||y<-.00001||z<-.00001||x>w-1+.00001||y>h-1+.00001||z>d-1+.00001)return NaN
 x=Math.max(0,Math.min(w-1,x));y=Math.max(0,Math.min(h-1,y));z=Math.max(0,Math.min(d-1,z))
 if(!linear){
  const r=a[Math.round(x)+w*(Math.round(y)+h*Math.round(z))]
  return r===v.padding?NaN:r*v.slope+v.bias
 }
 const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),u=x-X,t=y-Y,s=z-Z
 let sum=0
 for(let k=0;k<2;k++)for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const weight=(i?u:1-u)*(j?t:1-t)*(k?s:1-s)
  if(weight===0)continue
  const r=a[X+i+w*(Y+j+h*(Z+k))]
  if(r===v.padding)return NaN
  sum+=r*weight
 }
 return sum*v.slope+v.bias
}
export function raster(vol,p,win,linear=true,overlay=false){
 const {n,dx,dy}=p,start=p.point(0,0)
 const A=vol.coord.map(row=>dot(row,start)+row[3]),X=vol.coord.map(row=>dot(row,dx)),Y=vol.coord.map(row=>dot(row,dy))
 const pixels=new Uint8ClampedArray(n*n*4),colors=[]
 if(overlay)for(const r of vol.segments?.rows||[])colors[r.id]=r.rgb
 const min=win.center-win.width/2,span=win.width-1,vox=vol.segments?.values,[w,h]=vol.native
 for(let j=0,q=0;j<n;j++){
  const a=A[0]+j*Y[0],b=A[1]+j*Y[1],c=A[2]+j*Y[2]
  for(let i=0;i<n;i++,q+=4){
   const x=a+i*X[0],y=b+i*X[1],z=c+i*X[2]
   const val=scalar(vol,x,y,z,linear)
   pixels[q+3]=255
   if(!Number.isFinite(val))continue
   let g=val<=min?0:val>=min+span?255:Math.round(255*(val-min)/span)
   if(win.invert)g=255-g
   const color=overlay&&vox&&colors[vox[Math.round(x)+w*(Math.round(y)+h*Math.round(z))]]
   if(color)for(let k=0;k<3;k++)pixels[q+k]=.45*g+.55*color[k]
   else pixels[q]=pixels[q+1]=pixels[q+2]=g
  }
 }
 return pixels
}
export function pick(vol,plane,x,y,linear){
 const display=plane.point(x,y),point=display.map(Math.round)
 if(point.some((v,k)=>v<0||v>=vol.dim[k]))return null
 const native=vol.coord.map(row=>dot(row,display)+row[3])
 const value=scalar(vol,...native,linear),index=locate(vol,...point)
 if(index<0||!Number.isFinite(value)||vol.values[index]===vol.padding)return null
 const source=vol.values[index]*vol.slope+vol.bias
 if(!Number.isFinite(source))return null
 return {point,index,value,source}
}
