// Work in oriented image pixels. A manual fit adjusts all detected joints together.
export const bound=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
export const example={
 crown:[505,46],feet:[502,1491],left:[310,357],right:[702,357],
 shoulders:[[351,346],[664,347]],elbows:[[307,549],[708,550]],wrists:[[264,776],[745,777]],
 hips:[[430,807],[585,807]],knees:[[429,1099],[584,1099]],ankles:[[417,1411],[594,1411]]
}
export function template(w,h,mode='body'){
 const x=w/2, y=h*.055
 const length=Math.min(mode==='head'?h*5.8:mode==='torso'?h*1.84:h*.89,w*(mode==='head'?7.4:mode==='torso'?2.7:2.26))
 const top=mode==='body'?(h-length)/2:y
 const half=length*.121,sy=top+length*.192
 return {crown:[x,top],feet:[x,top+length],left:[x-half,sy],right:[x+half,sy]}
}
export const middle=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
export const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export const angle=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0])
export function mapAnchors(pts,transform){
 const out={}
 for(const [k,v] of Object.entries(pts))if(Array.isArray(v))out[k]=Array.isArray(v[0])?v.map(p=>transform(p)):transform(v)
 return out
}
export function adjustFit(base,{x=0,y=0,size=1,width=1,turn=0}={}){
 const [cx,cy]=middle(base.left,base.right),r=turn*Math.PI/180,c=Math.cos(r),s=Math.sin(r)
 return mapAnchors(base,([u,v])=>{
  const X=(u-cx)*size*width,Y=(v-cy)*size
  return [cx+x+c*X-s*Y,cy+y+c*Y+s*X]
 })
}
export function pinch(start,a,b,na,nb,hardware){
 const old=middle(a,b),next=middle(na,nb),origin=middle(hardware.left,hardware.right)
 const size=bound(start.size*dist(na,nb)/Math.max(1,dist(a,b)),.2,8)
 const rot=bound(start.turn+Math.atan2(Math.sin(angle(na,nb)-angle(a,b)),Math.cos(angle(na,nb)-angle(a,b)))*180/Math.PI,-55,55)
 const delta=(rot-start.turn)*Math.PI/180,c=Math.cos(delta),s=Math.sin(delta)
 const x=(origin[0]+start.x-old[0])*size/start.size,y=(origin[1]+start.y-old[1])*size/start.size
 return {...start,size,turn:rot,x:next[0]-origin[0]+c*x-s*y,y:next[1]-origin[1]+s*x+c*y}
}
export const neutral=()=>({x:0,y:0,size:1,width:1,turn:0})

