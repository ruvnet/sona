
import {statSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const sizes=JSON.parse(readFileSync(new URL('../baseline/sizes.json',import.meta.url)))
const old=path=>sizes[path]
const v3Only=['app.js','engine.js','data.js','motion.js','measure.js','icons.js','search/index.js','vendor/gltf.js','vendor/three.core.min.js','vendor/three.webgpu.min.js','vendor/three.tsl.min.js','vendor/meshopt_decoder.module.js',
...['skeleton','muscles','organs','arteries','veins','nerves','skin','style-natural','style-xray','style-atlas'].map(s=>'thumb/'+s+'.png')];
const shared=['index.html','mri/index.js','mri/transport.js','mri/window.js','mri/region.js','mri/volume.js'];
const v4Only=['launch.js','mri/slab.css'];
const sum=a=>a.reduce((a,b)=>a+b,0);
const before=sum([...v3Only,...shared].map(old)),after=sum([...shared,...v4Only].map(p=>statSync('dist/'+p).size));
console.log({v3Only:v3Only.length,before,after,rawBytesAvoided:before-after});
assert.ok(before-after>1900000);
assert.doesNotMatch(readFileSync('dist/index.html','utf8'),/<img src="thumb\//);
