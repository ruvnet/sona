# Reduce work on the software renderer

Keep the mesh, resolution, draw order, lighting and depth calculations intact. Group indexed anatomy triangles in blocks of 96 adjacent faces. Cache each block’s bounds and vertex span against the geometry and the versions of its position and index attributes. Project the bounds with a spare pixel on every side. Skip a block only when its projected bounds lie completely outside the viewport.

Use the prefix sum of visible spans to transform only referenced groups of 128 vertices. Keep original index order within and between visible runs so depth ties remain stable. Reject back faces, triangles spanning no sample rows, and empty single row spans before interpolating lighting. Partial draw ranges, small selections and unbatched geometry bypass the block cache.

The first draw builds the index. Per mesh the arrays use 72 bytes per 96 triangles and 4 bytes per 128 vertices, rounding both counts up, plus 4 bytes for the terminal span. Weak references allow replaced geometry to be collected. Attribute modifications must signal needsUpdate, as in Three.js. Camera motion requires no index rebuild.

## Evidence

Run from a checkout with version 10827b8 in Git history.

```sh
node --test docs/raster/*.test.mjs
node docs/raster/compare.mjs
node docs/raster/compare.mjs --full
```

Node 24.24, software path, 1400 × 1000 CSS viewport, approximately 360,000 gesture pixels. Six active systems and a heart highlight. The compact systems contained 914,425 triangles and the full systems contained 2,964,656 before highlighting. Alternate baseline and candidate order for identical camera poses. After four warmups, measure 21 poses per view and compare every output byte outside the timer. Times in milliseconds include orientation and software drawing into a memory buffer.

| Mesh | View | v3 median | New median | v3 p95 | New p95 |
| --- | --- | ---: | ---: | ---: | ---: |
| Compact | Body | 50.22 | 39.12 | 54.02 | 53.70 |
| Compact | Torso | 59.34 | 48.06 | 67.66 | 61.99 |
| Compact | Lung | 65.57 | 51.27 | 98.39 | 54.09 |
| Full | Body | 121.02 | 91.61 | 128.67 | 110.47 |
| Full | Torso | 140.53 | 100.59 | 179.74 | 116.03 |
| Full | Lung | 141.47 | 93.36 | 168.50 | 111.80 |

All 176 pairs matched every color and alpha byte. The comparison includes cutaways, three styles, settled and moving frames, position changes, partial ranges and isolation. Separate fixtures compare the block schedule with full scans after mirroring, clipping and attribute version updates.

These timings exclude first use, canvas transfer, presentation and GPU rendering. High percentiles from 21 poses are sensitive to host load. Physical device performance is unknown. Restore dist/cpu.js from 10827b8 to roll back this optimization.
