import {createSearch} from '../../dist/search/index.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const wasm = readFileSync(new URL('../../dist/search/ruvector_wasm_bg.wasm', import.meta.url));
const names = ['Heart','Aorta','Left clavicle','Right clavicle','Skull','Brain','Left lung','Right lung','Pelvis','Liver','Spine','Left kidney','Right kidney','Scapula','Patella','Tibia'];
const queries = ['Heart','hea','Aorta','Aortta','clavicle','right collarbone','cranium','braim','lung','pelvis','hepatic','spine','renal','shoulder blade','kneecap','tibia'];
console.log(process.version, process.platform, process.arch);
for (const count of [16,512,2048]) {
  const items = Array.from({length:count}, (_,i)=>({name:names[i%names.length] + (i<names.length ? '' : ' ' +i), system:'Test atlas'}));
  for(const region of [wasm,false]){
    const start = performance.now();
    const index = await createSearch(items, {wasm:region});
    const build = performance.now() - start;
    const runs = [];
    let checksum = 0;
    for (let i=0; i<352; i++) {
      const query = queries[i % queries.length];
      const before = performance.now();
      const result = index.search(query);
      const elapsed = performance.now()-before;
      assert.ok(result.length);
      if (i>=32) {
        runs.push(elapsed);
        checksum += result.length;
      }
    }
    runs.sort((a,b)=>a-b);
    const percentile = p => runs[Math.ceil(p * runs.length) - 1].toFixed(3);
    assert.equal(index.engine, region ? 'RuVector WASM' : 'JavaScript');
    console.log(count, index.engine, 'init ms', build.toFixed(2), 'p50 ms',percentile(.5),'p95 ms',percentile(.95),'matches',checksum);
    index.dispose();
  }
}
