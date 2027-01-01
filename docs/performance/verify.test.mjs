import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {verifyPipeline} from '../../dist/mri/verify.js';
import {readSeries} from '../../dist/mri/dicom.js';
import {unpackPhantom} from '../../dist/mri/phantom.js';
test('Device test verifies intensity, window, mask and depth and rejects altered data',async()=>{
 const b=await readFile(new URL('../../dist/mri/phantom.bin',import.meta.url));
 const vol=await readSeries(unpackPhantom(Uint8Array.from(b).buffer));
 const v=await verifyPipeline(vol);
 assert.equal(v.depths,14336);assert.equal(v.selected,5785);
 await assert.rejects(verifyPipeline({...vol,window:{center:0,width:200}}),/window/);
 vol.values[271]+=2;
 await assert.rejects(verifyPipeline(vol),/disagree|Invalid test/);
});
