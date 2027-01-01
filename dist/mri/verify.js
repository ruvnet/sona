// Fixtures are fixed, synthetic and bundled. No current study is accessible here.
import {verifyPhantom} from './phantom.js';
import {locate,planes,geometry} from './volume.js';
import {paintWindow,windowModel} from './window.js';
import {growRegion} from './region.js';
import {project,targetAt} from './projection.js';

const check=(truth,why)=>{if(!truth)throw Error(why)};
async function digest(data,expected,why){
 const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),v=>v.toString(16).padStart(2,'0')).join('');
 check(actual===expected,why);
}
export async function verifyPipeline(vol){
 const {voxels}=await verifyPhantom(vol);
 const [w,h,n]=vol.dim;
 const {state}=windowModel(vol);
 const mask=new Uint8Array(voxels),intensity=new Uint8Array(voxels);
 const depth=new DataView(new ArrayBuffer(w*h*2));
 const frame=project(vol,0,0,n-1,'max');
 const point=targetAt(frame,0,30,h-1-76);
 check(point?.[2]===5,'Source slice mismatch.');
 const it=growRegion(vol,point,2976,2976);
 let result;
 do{result=it.next()}while(!result.done);
 const m=result.value;
 check(m.stats.voxelCount===5785&&m.stats.volume===20563.8671875,'Region volume mismatch.');
 for(let z=0,p=0;z<n;z++){
   const rgba=paintWindow(vol,0,[0,0,z],null,0,null,state);
   for(let y=0;y<h;y++)for(let x=0;x<w;x++,p++){
     const i=locate(vol,x,y,z),j=x+w*(h-1-y),r=j*4;
     if(z===0)depth.setInt16(p*2,frame.depth[j],true);
     mask[p]=(m.mask[i>>>3]>>>(i&7))&1;
     intensity[p]=rgba[r];
     check(rgba[r+3]===255&&rgba[r]===rgba[r+1]&&rgba[r]===rgba[r+2],'Color mismatch.');
   }
 }
 await digest(intensity,'8b7bd9bb415dc2420eeef908130e41e748d083f0203b36fa734dd874c3d50f6f','CT window mismatch.');
 await digest(mask,'9ef510ce08de41e849f725b4c028da3e01991ca2ac4550ade4cd1d50b1786071','Mask mismatch.');
 await digest(depth.buffer,'b6031fe6b9d5a778c1909ed1d197748cc1ee29fa2178b059b2a4373117d1e472','Projection depth mismatch.');
 return {voxels,pixels:intensity.length,depths:w*h,maskCells:mask.length,selected:m.stats.voxelCount,volumeMm3:m.stats.volume};
}
export function benchmark(){
 const native=[512,512,96];
 const values=new Int16Array(512*512*96);
 for(let i=0;i<values.length;i++)values[i]=((i*83+(i>>>7)*619)&4095)-2048;
 const vol={native,values,slope:1,bias:-20,...geometry(native,[[-.75,0,0],[0,-.75,0],[0,0,2.5]],[11,-24,87])};
 const buffers=planes.map(({axes:[u,v]})=>new Uint8ClampedArray(vol.dim[u]*vol.dim[v]*4));
 const win={center:40,width:400,invert:false};
 const pos=[0,0,0],times=[];
 const sets=4;
 let sum=0;
 for(let i=0;i<35;i++){
   const start=performance.now();
   for(let j=0;j<sets;j++){
     for(let k=0;k<3;k++)pos[k]=Math.floor((.1+.8*(((i*sets+j)*17)%101)/101)*vol.dim[k]);
     for(let k=0;k<3;k++)paintWindow(vol,k,pos,null,0,buffers[k],win);
     sum+=buffers[0][4*(i*sets+j)];
   }
   if(i>=5)times.push((performance.now()-start)/sets);
 }
 times.sort((a,b)=>a-b);
 return {batch:sets,rounds:times.length,checksum:sum,median:(times[14]+times[15])/2,p95:times[28]};
}
