import {locate} from './volume.js';

// These bytes contain a generated geometric test object, no human inputs.
// The comparison digest covers every RAS voxel independently decoded by ITK.
const digest='191004d4afaa7b9a6164d58a86cf0bb3fcfddff2687747f5c557e0bf96aeaa0e';
export function unpackPhantom(bytes){
 const view=new DataView(bytes),slices=[];
 let offset=0;
 while(offset<bytes.byteLength){
   if(slices.length>=21||offset+4>bytes.byteLength)throw Error('Invalid test object.');
   const n=view.getUint32(offset,true);offset+=4;
   if(n<132||offset+n>bytes.byteLength)throw Error('Invalid test slice.');
   slices.push(new Blob([bytes.slice(offset,offset+n)],{type:'application/dicom'}));
   offset+=n;
 }
 if(slices.length!==21)throw Error('Incomplete test stack.');
 return slices;
}
export async function verifyPhantom(v){
 const match=(a,b)=>a.length===b.length&&a.every((x,i)=>Math.abs(x-b[i])<1e-6);
 if(v.modality!=='CT'||v.intensityUnit!=='HU'||v.unit!=='mm'||!match(v.dim,[112,128,21])||
    !match(v.step,[1.25,.875,3.25])||!match(v.offset,[-65,-56.375,-32.5]))
   throw Error('Test geometry disagrees with the independent reference.');
 const decoded=new DataView(new ArrayBuffer(301056*2));
 let k=0;
 for(let z=0;z<21;z++)for(let y=0;y<128;y++)for(let x=0;x<112;x++){
   const i=locate(v,x,y,z), value=v.values[i]*v.slope+v.bias;
   if(i<0||!Number.isInteger(value)||value< -1024||value>2976)throw Error('Invalid test voxel.');
   decoded.setInt16(k,value,true);k+=2;
 }
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',decoded.buffer));
 if(Array.from(hash,b=>b.toString(16).padStart(2,'0')).join('')!==digest)
   throw Error('Test intensities disagree with the independent reference.');
 return {voxels:k/2,reference:'SimpleITK / GDCM',sha256:digest};
}
