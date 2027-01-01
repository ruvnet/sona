// Use the nearest angular path. Pull back slightly between distant structures
// so a transition between two close views also shows their relative positions.
export const ease=t=>t*t*t*(10+t*(-15+6*t))
export const nearest=(from,to)=>from+(((to-from+180)%360+360)%360)-180
export function flight(a,b,t){
 const v=ease(t),k=1-v
 const d=a.target.distanceTo(b.target)*Math.min(a.zoom,b.zoom)
 const arc=Math.log1p(Math.max(0,d-.2))*.85*4*v*k
 return {
  target:a.target.clone().lerp(b.target,v),
  yaw:a.yaw+(nearest(a.yaw,b.yaw)-a.yaw)*v,
  pitch:a.pitch*k+b.pitch*v,panX:a.panX*k+b.panX*v,panY:a.panY*k+b.panY*v,
  zoom:Math.exp(Math.log(a.zoom)*k+Math.log(b.zoom)*v-arc)
 }
}
export const tours=[
 {title:'Inside the chest',thumb:'organs',summary:'From the rib cage to the heart and lungs',steps:[
  ['Rib cage',-24,9,'The ribs curve from the spine toward the sternum. Follow the lower edges around the chest.'],
  ['Right lung',-38,5,'The subject’s right lung appears on your left in a front view. Notice its border against the heart.'],
  ['Bronchial tree',14,-8,'Follow the branching airways as the central passage divides toward each lung.'],
  ['Heart',21,5,'The tip of the heart points toward the subject’s left. Compare its position with the outline of the ribs.'],
  ['Arch of aorta',51,17,'The aorta bends over the heart. Rotate the view to follow the curve toward the back.']
 ]},
 {title:'Head and mind',thumb:'nerves',summary:'Explore the skull, jaw, eye and brain',steps:[
  ['Skull',-32,5,'Find the two eye sockets, the nasal opening, and the dome that surrounds the brain.'],
  ['Mandible',31,-13,'Trace the jaw from the chin to the joints just in front of the ears.'],
  ['Left eye',22,3,'Look into the left orbit. The bones of the skull form a protective pocket around the eye.'],
  ['Brain',-56,23,'Follow the folds of the cerebral surface. Imaging Studio shows a separate reference brain in cross section.']
 ]},
 {title:'Through the abdomen',thumb:'liver',summary:'See how the liver, stomach and kidneys fit together',steps:[
  ['Liver',-20,11,'The larger part of the liver lies under the right side of the rib cage. Its upper edge curves beneath the chest.'],
  ['Stomach',25,8,'The stomach sits on the subject’s left, partly behind the liver. Turn the view to see the overlap.'],
  ['Left kidney',139,8,'Look at the back of the abdomen. The two kidneys sit on either side of the spine.'],
  ['Right kidney',205,5,'Compare the two kidneys. In this reference body, the right kidney sits slightly lower.'],
  ['Pelvis',338,24,'The hip bones and sacrum form a ring. Look down through the opening at the base of the abdomen.']
 ]}
]
// Illustrative deformation of an isolated educational mesh. Phase is a fraction
// of an animation loop, never a measured time, scan, or estimate of physiology.
export function envelope(type,t){
 t=t-Math.floor(t)
 const peak=type==='Heart'?.32:.45, end=type==='Heart'?.86:1
 return t<peak?ease(t/peak):t<end?1-ease((t-peak)/(end-peak)):0
}
export function createCycle(mesh,part){
 const geo=mesh.geometry,p=geo.attributes.position,n=geo.attributes.normal
 const base=p.array.slice(),norm=n.array.slice(),[cx,cy,cz]=part.center
 const heart=part.name==='Heart',height=part.max[1]-part.min[1]
 const sign=cx>0?1:-1, top=part.max[1]
 const refresh=()=>{p.needsUpdate=true;n.needsUpdate=true}
 return {
  update(t){
   const f=envelope(part.name,t)
   const sy=1+(heart?-.068:.1)*f
   for(let i=0;i<base.length;i+=3){
    const x=base[i]-cx,y=base[i+1]-top,z=base[i+2]-cz
    const d=-y/height
    const k=heart?-.093:.069
    const r=1+k*f*(.42+.58*d),dr=-k*f*.58/height
    const a=heart?f*(d-.18)*.132:0,da=heart?-f*.132/height:0
    const c=Math.cos(a),s=Math.sin(a)
    const ox=c*x-s*z,oz=s*x+c*z
    const sx=heart?0:sign*.008*f,sz=heart?0:.009*f
    p.array[i]=cx+ox*r+sx*d
    p.array[i+1]=top+y*sy
    p.array[i+2]=cz+oz*r+sz*d
    // Analytic inverse transpose of the twist and tapered radial scale.
    const nx=(c*norm[i]-s*norm[i+2])/r,nz=(s*norm[i]+c*norm[i+2])/r
    const ny=(norm[i+1]-nx*(ox*dr-r*oz*da-sx/height)-nz*(oz*dr+r*ox*da-sz/height))/sy
    const inv=1/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
    n.array[i]=nx*inv;n.array[i+1]=ny*inv;n.array[i+2]=nz*inv
   }
   refresh()
  },
  restore(){p.array.set(base);n.array.set(norm);refresh()}
 }
}
