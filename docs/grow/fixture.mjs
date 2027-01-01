
import {readFileSync} from 'node:fs';
import {geometry, readBlob} from '../../dist/mri/volume.js';
import {unpackPhantom} from '../../dist/mri/phantom.js';
import {readSeries} from '../../dist/mri/dicom.js';
const root=new URL('../../',import.meta.url);
const base='10827b8b8604b02038a2c95ad91c0af71c343b8e';
const url=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
const v3=name=>readFileSync(new URL('../baseline/'+name+'.js',import.meta.url),'utf8')
export const baseline=await import(url(v3('region').replace('./volume.js',url(v3('volume')))));
export function run({growRegion},args){
 const iter=growRegion(...args);
 let r;
 do r=iter.next();while(!r.done);
 return r.value;
}
export function fixture(native,matrix=[[1,0,0],[0,1,0],[0,0,1]],T=Int16Array) {
 return {native,...geometry(native,matrix,[3,-5,7]),unit:'mm',slope:1,bias:0,
    values:new T(native.reduce((a,b)=>a*b))};
}
export async function cases(){
 const bytes=name=>readFileSync(new URL('dist/mri/'+name+'.bin',root));
 const raw=bytes('phantom');
 const ct=await readSeries(unpackPhantom(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length)));
 const t1=await readBlob(new Blob([bytes('t1')]));
 return {
  'CT insert': [ct,[44,76,10],2976,2976],
  'MRI': [t1,[98,116,94],190,210],
  'CT': [ct,[56,64,10],-1024,2976],
  'Dense': [fixture([200,100,100]),[100,50,50],0,0]
 };
}
