import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {unpackPhantom,verifyPhantom} from '../../dist/mri/phantom.js';
import {readSeries} from '../../dist/mri/dicom.js';
import {decode} from '../../dist/mri/decode.js';
import {locate,readBlob,parseVolume} from '../../dist/mri/volume.js';
import {measurement} from '../../dist/mri/motion.js';
import {reportText,review} from '../../dist/mri/review.js';
import {growRegion} from '../../dist/mri/region.js';
import {encodeMask,canExport} from '../../dist/mri/mask.js';
const bytes=await readFile(new URL('../../dist/mri/phantom.bin',import.meta.url));
const stack=unpackPhantom(await new Blob([bytes]).arrayBuffer());
const vol=await decode('dicom',stack);
const pos=[30,76,10],it=growRegion(vol,pos,2976,2976);
let result;
do{result=it.next()}while(!result.done);
const {stats,mask}=result.value;
test('Bundled phantom and shuffled import reproduce all GDCM samples and native geometry',async()=>{
 assert.equal((await verifyPhantom(vol)).voxels,301056);
 const reversed=await readSeries([...stack].reverse());
 assert.deepEqual(await verifyPhantom(vol),await verifyPhantom(reversed));
 assert.equal(vol.values[locate(vol,56,64,10)]*vol.slope+vol.bias,40);
 assert.equal(vol.resampled,false);
 assert.equal(stats.voxelCount,5785);
 assert.equal(stats.volume,20563.8671875);
 assert.equal(stats.touchesBoundary,false);
});
test('Self check rejects a modified sample, altered spacing, truncation or foreign format',async()=>{
 const v={...vol,values:vol.values.slice()};v.values[501]+=1;
 await assert.rejects(verifyPhantom(v));
 await assert.rejects(verifyPhantom({...vol,step:[1,1,1]}));
 assert.throws(()=>unpackPhantom(Uint8Array.from(bytes.slice(0,20000)).buffer));
 await assert.rejects(decode('unsafe',stack));
});
test('Exported binary mask keeps native orientation, spacing, volume and no source header',async()=>{
 const data=encodeMask(vol,mask);
 const restored=parseVolume(data.buffer);
 assert.equal(restored.values.reduce((n,v)=>n+v,0),5785);
 assert.deepEqual(restored.matrix,vol.matrix.map(r=>r.map(Math.fround)));
 assert.deepEqual(restored.origin,vol.origin);assert.deepEqual(restored.step,vol.step);
 assert.equal(restored.voxelVolume*stats.voxelCount,stats.volume);
 assert.equal(restored.values[locate(restored,...pos)],1);
 assert.equal(restored.values[locate(restored,81,76,10)],0);
 assert.ok(data.subarray(148,252).every(x=>x===0));
 assert.equal(canExport({...vol,transform:'storage'}),false);
 assert.equal(canExport({...vol,unit:''}),false);
 assert.throws(()=>encodeMask(vol,mask.slice(1)));
});
test('Worksheet includes only measurements and geometry, omitting IDs and pixel arrays',()=>{
 const rec=[measurement(vol,'angle',0,10,[[55,101],[55,63],[81,63]]),
  measurement(vol,'roi',0,10,[[24,82],[36,67]]),measurement(vol,'distance',0,10,[[17,63],[44,63]])];
 const sheet=review({...vol,name:'NEVER INCLUDE',header:'NEVER INCLUDE',studyUID:'NEVER INCLUDE'},'dicom',pos,rec,vol.window,stats,null);
 const text=reportText(sheet);
 assert.match(text,/90°/);assert.match(text,/33.75 mm/);assert.match(text,/Mean 2976 HU/);
 assert.match(text,/148.75 mm²/);assert.match(text,/5785 voxels/);
 assert.doesNotMatch(JSON.stringify(sheet),/NEVER INCLUDE|SYNTHETIC|studyUID|"values"|\.dcm|syntheticReference/);
});
test('Local NIfTI can decode while offline and never inherits the reference calibration',async()=>{
 const source=new Blob([await readFile(new URL('../../dist/mri/t1.bin',import.meta.url))]);
 const v=await decode('nifti',[source]);
 assert.equal(v.unit,'');assert.equal(v.reference,undefined);
 assert.equal(v.values.buffer.byteLength,v.values.byteLength);
 assert.ok(!canExport(v));
 assert.equal(measurement(v,'distance',0,94,[[30,40],[60,70]]),null);
 await assert.rejects(decode('nifti',[source,source]));
});
test('Scale bars follow the display axis, spacing, magnification and known units',async()=>{
 const {scaleBar}=await import('../../dist/mri/review.js');
 assert.deepEqual(scaleBar(vol,0,560,600),{label:'20 mm',width:80});
 assert.deepEqual(scaleBar(vol,0,1120,600),{label:'10 mm',width:80});
 assert.deepEqual(scaleBar(vol,1,448,600),{label:'20 mm',width:80});
 assert.equal(scaleBar({...vol,unit:''},0,560,600),null);
 assert.equal(scaleBar(vol,0,560,110),null);
});
