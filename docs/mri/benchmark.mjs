import {readBlob,pixels} from '../../dist/mri/volume.js';
import {readFileSync} from 'node:fs';
const bytes=readFileSync(new URL('../../dist/mri/t1.bin',import.meta.url));
const start=performance.now();
const vol=await readBlob(new Blob([bytes]));
const elapsed=performance.now()-start;
const generic={...vol,strides:null,resampled:true};
const position=[98,116,94];
const out=[0,1,2].map(i=>pixels(vol,i,position,0,1,null,0));
const timings={affine:[],direct:[]};
for(let j=0;j<120;j++){
  for(const data of j%2?[vol,generic]:[generic,vol]){
    const t=performance.now();
    for(let k=0;k<3;k++){
      position[k]=j+20;
      pixels(data,k,position,0,1,null,0,out[k]);
    }
    if(j>=20)timings[data.strides?'direct':'affine'].push(performance.now()-t);
  }
}
console.log({node:process.version,compressed:bytes.length,voxels:vol.values.length,readMs:elapsed});
for(const mode of Object.keys(timings)){
  const times=timings[mode].sort((a,b)=>a-b);
  console.log({mode,threePaneMsMedian:(times[49]+times[50])/2,threePaneMsP95:times[94]});
}
