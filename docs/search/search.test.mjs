import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSearch} from '../../dist/search/index.js';
const wasm = readFileSync(new URL('../../dist/search/ruvector_wasm_bg.wasm', import.meta.url));
const catalog = [
  {name:'Heart',system:'Cardiovascular',description:'Pumps blood'},
  {name:'Liver',system:'Digestive'},
  {name:'Left clavicle',system:'Skeletal'},
  {name:'Right clavicle',system:'Skeletal'},
  {name:'Sternum',system:'Skeletal'},
  {name:'Aorta',system:'Cardiovascular'},
  {name:'Brain',system:'Nervous'},
  {name:'Left lung',system:'Respiratory'}
];
for (const engine of ['RuVector WASM','JavaScript']) {
  test(engine+' ranks exact, prefix, alias, description, fuzzy and multipart queries', async () => {
    const index = await createSearch(catalog, {wasm: engine === 'JavaScript' ? false : wasm});
    assert.equal(index.engine, engine);
    for (const [query, id] of [[' HEART ',0],['héa',0],['cardiac',0],['pumps blood',0],['clavicle right',3],['left collarbone',2],['stérnum',4],['hepatic',1],['breastbone',4],['aortta',5],['braim',6],['left lung',7]]) {
      assert.equal(index.search(query)[0],catalog[id],query);
    }
    assert.deepEqual(index.search('cardiovascular').map(r=>r.name).sort(),['Aorta','Heart']);
    assert.deepEqual(index.search('left collarbone'), [catalog[2]]);
    assert.deepEqual(index.search('right clavicle'), [catalog[3]]);
    assert.equal(index.search(' ', 3).length,3);
    assert.equal(index.search('clavicle', 1).length,1);
    assert.equal(index.search('clavicle', 0).length,0);
    assert.deepEqual(index.search('zzzzz'), []);
    assert.equal(index.engine, engine);
    index.dispose();
  });
}
test('empty atlas',async () => {
  const index = await createSearch([], {wasm});
  assert.deepEqual(index.search('heart'),[]);
  index.dispose();
});
