# ADR. Local anatomy retrieval with RuVector

Accepted on 13 December 2026.

## Context and decision

The catalog supplies names, systems and optional descriptions. A user may know a common name, such as collarbone, or mistype a term. Each result must retain the original object identity so the 3D scene can focus the exact selected structure.

The explorer runs the Rust implementation of RuVector in the browser. The 384 element feature vector uses signed hashing over character pairs and triples with word boundaries. The local name has the greatest influence, followed by explicit aliases and the system. Flat cosine search is exact in this feature space. RuVector returns distance, so similarity equals one minus the returned value. The top 32 vectors or four times the result limit, whichever is larger, contribute similarity scores. The query runs synchronously after initialization.

A separate lexical pass preserves exact names and word prefixes, covers descriptions and supports multiword aliases. Cosine similarity breaks ties and recovers some typos when there is no lexical match. A query naming one side excludes structures explicitly named for the other side. Earlier testing of “left lung” exposed unrelated structures sharing the word “left” and the opposite lung via a partial match. Suppressing fuzzy suggestions when a literal match exists and adding the side filter removed those suggestions. The tests cover both mechanisms.

The index stays in memory. The loader fetches only its bundled module and binary. Neither search queries nor scans are stored or sent. No scan data should be passed to this function. The alias list covers common English terms, and similarity is orthographic. These are navigation hints for an educational atlas.

## Alternatives and rollback

An exact scan has a predictable cost and no index tuning. HNSW brings approximate recall and setup overhead for small catalogs. A language model would require extra weights or a remote service. The local JavaScript fallback computes the same feature vectors and exhaustive similarity if the binary fails to load or execute. On very large result sets the ordering of items outside the vector candidate window can differ. To disable WASM, call `createSearch(items, {wasm:false})`. Call `dispose()` before retiring an index.

## Reproduce

Run from the project root with Node 24.

```
node --test docs/search/*.test.mjs
node docs/search/benchmark.mjs
```

The four tests cover both engines, empty input, local loading with a mocked asset response and recovery after a simulated fetch failure. Run the benchmark separately from the tests. One run on Linux x64, Node 24.24.0, used 16 query strings, 32 warmups and 320 timed searches per row. Catalogs above 16 use numbered variants of the same 16 names. The benchmark excludes network transfer, UI rendering and scene updates. These figures describe synthetic data on this host and make no prediction for phone hardware.

| Rows | Engine | Build ms | Median ms | P95 ms |
| ---: | :--- | ---: | ---: | ---: |
| 16 | RuVector WASM | 11.62 | 0.033 | 0.116 |
| 16 | JavaScript | 0.49 | 0.018 | 0.033 |
| 512 | RuVector WASM | 11.67 | 0.273 | 0.478 |
| 512 | JavaScript | 8.78 | 0.243 | 0.397 |
| 2048 | RuVector WASM | 44.65 | 0.955 | 1.209 |
| 2048 | JavaScript | 31.21 | 1.063 | 1.358 |

JavaScript had the lowest search latency on the smaller catalogs. RuVector had a modest advantage at 2048 items on this run. Running the module locally costs 359,618 bytes for the vendored JS and WASM before compression, about 132 KB with gzip.

## Provenance

The upstream [RuVector npm package](https://www.npmjs.com/package/@ruvector/wasm/v/0.2.1) is pinned to 0.2.1. Its binary identifies itself as 2.3.1. Both files in `dist/search` are copied unchanged from the package's `pkg` directory. The upstream MIT text is included in `dist/search/LICENSE.txt`.

```
npm pack --ignore-scripts @ruvector/wasm@0.2.1
sha256sum ruvector-wasm-0.2.1.tgz
sha256sum dist/search/ruvector_wasm.js dist/search/ruvector_wasm_bg.wasm
```

Expected SHA256 values in order.

```
b19df96a4f886f54f7e11e2f6f8946f133c30f1a9c7ba1bc77f21ee0cc508166
b04d1a6d8f3fc826bc2e92e9afdb1460d294e6dff57664889494f0103a0acf71
0f2479dd974a8eef6d667166d3f40fb1dbdd80f3dc95ffc7b5921d24cffd99d1
```
