import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createSearch} from '../../dist/search/index.js';
const wasmURL = new URL('../../dist/search/ruvector_wasm_bg.wasm',import.meta.url);
const items = [{name:'Liver'},{name:'Aorta'}];
test('failed asset fetch recovers, then default loader reads only the bundled WASM', async t => {
  let ok = false;
  const fetch = t.mock.method(globalThis,'fetch', async url => {
    assert.equal(url.href,wasmURL.href);
    if (!ok) throw new Error('Offline');
    return new Response(readFileSync(wasmURL),{headers:{'Content-Type':'application/wasm'}});
  });
  const plain = await createSearch(items);
  assert.equal(plain.engine,'JavaScript');
  assert.equal(plain.search('hepatic')[0],items[0]);
  plain.dispose();
  ok = true;
  const full = await createSearch(items);
  assert.equal(full.engine,'RuVector WASM');
  assert.equal(full.search('aortta')[0],items[1]);
  assert.equal(full.engine,'RuVector WASM');
  full.dispose();
  assert.equal(fetch.mock.callCount(),2);
});
