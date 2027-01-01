# SOMA 5 regression results

13 December 2026. All 101 existing unit tests passed in both runs, with zero skips. Setting `SOMA_FULL=1` changes the geometry used by 10 motion and measurement tests. The separate learning suite is outside this count. No assertions or tolerances changed.

## Rendered pixels

Node 24.24.0 ran the [native harness](README.md) using Dawn with Mesa 25.0.7 software Vulkan and ANGLE 2.1.29183. Both APIs used four samples. WebGPU rendered at 1229 × 1434 and WebGL 2 at 768 × 896.

| API | Geometry | Default coverage | Cutaway coverage | Heart at rest | Heart at peak | Changed pixels |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| WebGPU | Compact | 721,258 | 362,446 | 18,305 | 15,785 | 18,231 |
| WebGPU | Full | 721,271 | 362,468 | 18,295 | 15,787 | 18,234 |
| WebGL 2 | Compact | 282,202 | 141,607 | 7,204 | 6,215 | 7,169 |
| WebGL 2 | Full | 282,205 | 141,610 | 7,205 | 6,218 | 7,175 |

All four cases passed material switching, organ picking, midpoint clipping, isolated heart animation, rotated skull selection, muscle visibility and empty scene checks. Restoring the heart reproduced every original pixel. Dawn reported two uniform and storage buffer limit adjustments. No validation errors occurred.

## Additional checks

* CPU fixtures, all layers and batched engine checks passed at both mesh resolutions. The software rasterizer matched all channels in 88 paired frames per resolution against the renderer from `10827b8`, both using current meshes.
* RuVector WASM returned the expected first result for all 14 catalog samples across 1,544 entries.
* Synthetic CT and MR imports passed the [interoperability tests](../interop/README.md). The [projection comparison](../projectqa/README.md) checked 414,531 rays across 81 frames. Entry size and NIfTI equivalence checks passed.

These runs exercise offscreen rendering and synthetic imaging fixtures. Browser presentation, touch interaction, physical device performance and clinical accuracy require separate evaluation.

## Repeat the core checks

From the project root, configure the native dependencies in the [harness instructions](README.md), then run the following.

```sh
tests=$(find docs -name '*.test.mjs' | grep -vE '/(learn|interop|projectqa)/' | sort)
node --test $tests
SOMA_FULL=1 node --test $tests
node docs/gpu/webgpu.mjs
node docs/gpu/webgpu.mjs --gl
node docs/gpu/webgpu.mjs --full
node docs/gpu/webgpu.mjs --gl --full
```
