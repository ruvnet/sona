import glob,json,os,re,sys,collections
import numpy as np,fast_simplification as simpl
def getgeo(f):
 x=open('isa_BP3D_4.0_obj_99/'+f+'.obj','rb').read().replace(b'\r',b'')
 if f.startswith('FMA'):
  lines=x.splitlines()
  x=b'\n'+b'\n'.join(l for k in [b'v ',b'vn ',b'f '] for l in lines if l.startswith(k))
 x=x[x.index(b'\nv ')+3:]
 vert,rem=x.split(b'\nvn ',1)
 norm,faces=rem.split(b'\nf ',1)
 pos=np.fromstring(vert.replace(b'\nv ',b' '),sep=' ',dtype=np.float32).reshape(-1,3)
 normals=np.fromstring(norm.split(b'\ng ')[0].replace(b'\nvn ',b' '),sep=' ',dtype=np.float32).reshape(-1,3)
 ind=np.fromstring(faces.replace(b'\nf ',b' ').replace(b'//',b' '),sep=' ',dtype=np.int32).reshape(-1,3,2)-1
 assert pos.shape==normals.shape and (ind[:,:,0]==ind[:,:,1]).all() and ind.min()>=0 and ind.max()<len(pos)
 ind=ind[:,:,0].copy()
 if f in ['FJ1340','FJ1368','FJ1595']:
  keep=pos[:,0]<0
  ind=ind[keep[ind].all(1)]
  ind=np.cumsum(keep,dtype=np.int32)[ind]-1
  pos,normals=pos[keep],normals[keep]
 # Determine winding from signed volume of closed parts
 a,b,c=pos[ind].transpose(1,0,2).astype(np.float64)
 signs=np.cross(b-a,c-a)
 align=np.sum(signs*normals[ind].mean(1))
 volume=np.sum(signs*a)/6
 if volume < -0.1:
  print('negative',f,round(volume,2),round(align,2))
  if align<0: ind=ind[:,::-1].copy()
 if align<0 and volume>=-0.1: normals*=-1
 pos=pos[:,[0,2,1]]*[.001,.001,-.001]+[0,.0781112,-.1]
 normals=normals[:,[0,2,1]]*[1,1,-1]
 return pos,normals,ind
def combine(fs):
 V,N,I=[],[],[]
 k=0
 for f in fs:
  v,n,i=getgeo(f)
  V.append(v); N.append(n); I.append(i+k)
  k+=len(v)
 return np.concatenate(V),np.concatenate(N),np.concatenate(I)
def decimate(v,n,i,ratio):
 target=max(100,round(len(i)*ratio))
 if target>=len(i):return v,n,i
 v2,i2=simpl.simplify(v,i,target_count=target)
 if len(i2)==0:return v,n,i
 # Preserve original vertex shading by nearest vertex
 from scipy.spatial import cKDTree
 idx=cKDTree(v).query(v2,k=1)[1]
 return v2,n[idx],i2
def generate(l,parts,low):
 out=[]
 with open('raw/'+l+low+'.bin','wb') as h:
  for p in parts:
   if p['layer']!=l:continue
   v,n,i=combine(p['files'])
   ratio=({'muscles':.11,'nerves':.14,'arteries':.155,'veins':.15,'skeleton':.27,'organs':.30,'skin':.34} if low else {'muscles':.47,'arteries':.67,'veins':.65,'nerves':.62}).get(l,1)
   if ratio<1:v,n,i=decimate(v,n,i,ratio)
   id=p.get('id',p['files'][0])
   out.append(dict(id=id,layer=l,name=p['name'],group=p['name'],min=v.min(0).round(6).tolist(),max=v.max(0).round(6).tolist(),triangles=len(i),verts=len(v)))
   v.astype('<f4').tofile(h)
   n.astype('<f4').tofile(h)
   i.astype('<u4').tofile(h)
 json.dump(out,open('raw/'+l+low+'.json','w'))
 print(l,len(out),sum(x['triangles'] for x in out),flush=True)
if __name__=='__main__':
 parts=json.load(open('source.json'))
 for l in sys.argv[1:]: generate(l,parts,os.getenv('LOW',''))
