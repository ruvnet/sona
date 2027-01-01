"""Generate an artificial CT intensity and multilabel pair. No patient data."""
import gzip
from pathlib import Path
import json
import numpy as np
import nibabel as nib
from totalsegmentator.map_to_binary import class_map
from totalsegmentator.nifti_ext_header import add_label_map_to_nifti

root=Path(__file__).resolve().parents[2] / "dist/mri"
tasks={task:["background"]+[mapping[i] for i in range(1,len(mapping)+1)]
       for task,mapping in class_map.items() if task in ('total','total_mr')}
assert len(tasks["total"])==118 and len(tasks["total_mr"])==51
(root/'classes.js').write_text('// Adapted from TotalSegmentator 2.18.0 map_to_binary.py. Apache 2.0. See TotalSegmentator-LICENSE.txt.\nexport const classes='+json.dumps(tasks,indent=1)+';\n')

# Analytical ellipsoids, rounded torso, central tube and hoops, for display checks only.
x,y,z=np.ogrid[-80:80,-60:60,-86:86]
s=np.zeros((160,120,172), np.uint8)
v=np.full(s.shape,-1000,np.int16)
r=(x/70)**2+(y/47)**2+.045*(z/81)**2
v[r<1]=-92
v[r<.83]=44
v[(r<.93)&(r>.91)]=2
v[(r>.955)&(r<1)]=65
def solid(k,hu,m):
    m=np.broadcast_to(m,s.shape)
    s[m]=k
    v[m]=hu
def ellipsoid(k,hu,c,a,t=0):
    X,Y,Z=x-c[0],y-c[1],z-c[2]
    solid(k,hu,((X+t*Z)/a[0])**2+(Y/a[1])**2+(Z/a[2])**2<1)
for side in [-1,1]:
    a=side*(x-side*31)
    b=(a/22)**2+((y+3)/32)**2+((z-33)/46)**2
    m=(b<1)&(z>-10-a*.14)
    ids=(10,11) if side<0 else (12,14)
    solid(ids[0],-777,m&(z>32+y*.63))
    solid(ids[1],-766,m&(z<=32+y*.63))
    if side>0: solid(13,-771,m&(z<32+y*.63)&(z>18+y*.55))
ellipsoid(51,133,(-6,12,24),(20,19,20),-.4)
ellipsoid(5,89,(28,3,-16),(30,28,18),-.32)
ellipsoid(6,-44,(-17,17,-16),(15,15,17),.38)
ellipsoid(1,101,(-44,-8,-17),(12,18,15),.16)
for side,k in [(1,2),(-1,3)]: ellipsoid(k,141,(side*26,-15,-37-4*side),(10,9,17),side*.14)
solid(52,275,((x+6)/4)**2+((y+11)/4)**2<1)
solid(63,101,((x-5)/4)**2+((y+12)/4)**2<1)
for j in range(16):
    zz=-79+10*j
    ellipsoid(27+j,480,(0,-26,zz),(9,8,5))
    ellipsoid(27+j,390,(0,-34,zz),(4,6,4))
    if j>4:
        for side in [-1,1]:
            radial=((x/57)**2+((y+2)/37)**2)**.5
            v[(((radial-1)/.04)**2+((z-zz+7+.21*y)/2.6)**2<1)&(x*side>6)&(s==0)]=535
ellipsoid(116,377,(0,36,29),(5,3,25))
# Deterministic, compressible intensity variation.
v[v>-900] += np.broadcast_to(2*((x*x//4+y*y//7+3*z)%11-5),v.shape)[v>-900].astype(np.int16)
A=np.diag([2.,2.,2.,1.])
A[:3,3]=[-160,-120,-172]
for name,data in (('study',v),('labels',s)):
    img=nib.Nifti1Image(data,A)
    img.header.set_xyzt_units('mm')
    if name=='labels':
        img=add_label_map_to_nifti(img,class_map['total'])
    (root/f'segment-{name}.bin').write_bytes(gzip.compress(img.to_bytes(),compresslevel=7,mtime=0))
print([(int(k),int((s==k).sum())) for k in np.unique(s)])
