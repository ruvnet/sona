import {readFileSync} from 'node:fs'
import {Buffer} from 'node:buffer';
const base=readFileSync(new URL('../baseline/dicom.js',import.meta.url),'utf8')
const volume=new URL('../../dist/mri/volume.js',import.meta.url);
const code=base.replace("'./volume.js'",JSON.stringify(volume.href));
export const {readSeries:baseline}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
