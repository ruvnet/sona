// Projections are for navigation. Source arrays and review data stay immutable.
// Iterate display slices in order. Equal extrema resolve to the earliest sample.
import {planes,locate,rasterLayout} from './volume.js';
export function* slabs(vol,plane,first,last,mode){
 if(![0,1,2].includes(plane)||!['max','min','mean'].includes(mode))throw RangeError('Invalid projection.');
 const [u,v,w]=planes[plane].axes;
 const width=vol.dim[u],height=vol.dim[v],size=width*height;
 if(!Number.isInteger(first)||!Number.isInteger(last)||first<0||last<first||last>=vol.dim[w])throw RangeError('Invalid slice range.');
 const avg=mode==='mean',bright=mode==='max';
 const values=new Float64Array(size),depth=new Int16Array(size).fill(-1);
 const stride=rasterLayout(vol),source=vol.values,slope=vol.slope??1,bias=vol.bias??0;
 const padding=vol.padding,point=[0,0,0];
 const rows=(last+1-first)*height;
 // Use depth as the running count for means. This saves a third scratch array.
 if(!avg)values.fill(bright?-Infinity:Infinity);
 else depth.fill(0);
 const dx=stride?.[u],dy=stride?.[v],dz=stride?.[w];
 const every=Math.max(1,Math.floor((stride?65536:16384)/width));
 let tick=0;
 for(let z=first;z<=last;z++){
   point[w]=z;
   const slice=stride?(stride[3]??0)+z*dz:0;
   for(let y=height-1,j=0;y>=0;y--){
     point[v]=y;
     let index=stride?slice+y*dy:0;
     for(let x=0;x<width;x++,j++){
       let raw;
       if(stride){raw=source[index];index+=dx}
       else {
         point[u]=x;
         const i=locate(vol,point[0],point[1],point[2]);
         if(i<0)continue;
         raw=source[i];
       }
       const n=raw*slope+bias;
       if(raw===padding||!Number.isFinite(n))continue;
       if(avg){
         const count=++depth[j],prev=values[j],delta=n-prev;
         values[j]=Number.isFinite(delta)?prev+delta/count:prev*((count-1)/count)+n/count;
       }else if(bright?n>values[j]:n<values[j]){values[j]=n;depth[j]=z}
     }
     if(++tick%every===0)yield tick/rows;
   }
 }
 for(let j=0;j<size;j++){
   if(avg?depth[j]===0:depth[j]===-1)values[j]=NaN;
   if(avg)depth[j]=-1;
 }
 return {width,height,values,depth};
}
export function project(...args){
 const task=slabs(...args);
 let result;
 do {result=task.next()}while(!result.done);
 return result.value;
}
// A single current job. No scan copy, no speculative values, no network.
export async function progressive(args,signal,report){
 const task=slabs(...args);
 try{
   while(!signal.aborted){
     const start=performance.now();
     let result;
     do{
       result=task.next();
       if(result.done)return result.value;
     }while(performance.now()-start<5);
     report(result.value);
     if(globalThis.scheduler?.yield)await scheduler.yield();
     else await new Promise(resolve=>setTimeout(resolve,0));
   }
   return null;
 }finally{task.return()}
}
export function targetAt(slab,plane,x,row){
 const [u,v,w]=planes[plane].axes;
 if(!Number.isInteger(x)||!Number.isInteger(row)||x<0||row<0||x>=slab.width||row>=slab.height)return null;
 const index=x+row*slab.width;
 if(slab.depth[index]===-1)return null;
 const pos=[];
 pos[u]=x;pos[v]=slab.height-row-1;pos[w]=slab.depth[index];
 return pos;
}
