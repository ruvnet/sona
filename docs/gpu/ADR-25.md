# ADR 25 | Material lighting and adaptive motion resolution

## Decision

Adapt two ideas from Kawabe at [c6d7887](https://github.com/ruvnet/kawabe/tree/c6d78872003c46994efac496e47acf3b90572e92). Its [frame clock](https://github.com/ruvnet/kawabe/blob/c6d78872003c46994efac496e47acf3b90572e92/docs/adr/0046-the-frame-clock-asks-the-chip.md) distinguishes rendering pressure from frame cadence. Its [materials](https://github.com/ruvnet/kawabe/blob/c6d78872003c46994efac496e47acf3b90572e92/docs/adr/0075-what-things-are-made-of.md) distinguish broad reflections from surface detail. SOMA implements its own controls and shading. No game assets, textures or geometry are used.

## Light

Bone has a subdued sharp highlight. Organs receive a stronger broad reflection, and muscles receive diffuse fill. A second light lifts the side facing away from the key. The GPU shader and CPU lookup table share the same coefficients. These are artistic cues for reading shape. No synthetic surface detail, scan filters or tissue properties are inferred. Selection, learning colors, skin opacity and Xray retain the classic profile.

![Classic lighting on the left and material lighting on the right](../art/materials.jpg)

The columns use identical Natural view geometry and cameras. The left column uses classic light. The right column uses material light. BodyParts3D, © The Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See [credits](../../dist/models/CREDITS.txt).

## Motion

In Auto mode only, sample every eighth active GPU frame with at most one outstanding completion request. WebGPU measures time until previously submitted work completes. This includes queue backlog and scheduling. WebGL 2 polls a fence without blocking. Completion by the next poll counts as headroom. Neither method measures precise shader execution time.

After three consecutive samples above 24 ms, or two slow samples with the latest above 80 ms, step from 100% to 85% to 70% linear resolution. Ten consecutive samples below 12 ms recover one tier. On stopping, immediately render at the configured full size. Ignore outstanding callbacks after a reset. A motion frame at the floor uses about 49% of the original pixels. Geometry, CSS coordinates, raycasts and the independent Imaging Studio remain unchanged.

## Verification

Run the [native harness](README.md) with `node docs/gpu/webgpu.mjs --budget` for the paired test. It alternates the order of the two forced scales at six matching camera poses after warmup. Each sample includes buffer changes, draw submission and a queue completion wait. It compares picks and verifies the full resolution coverage and color counts on return to rest. This experiment isolates the cost of the tiers. It does not measure automatic switching during a user session.

Run `node docs/cpu/light.mjs` and repeat with `--full` to check silhouette invariance at both geometry levels. All six comparisons preserved every alpha value. Use SOMA_RENDER_DIR to save the raw RGBA buffers in an existing directory. The samples are 960 by 960. The classic raster regression harness matched 34 paired frames in all channels with N=3.

## Limits and rollback

Real phone thermals, browser scheduling and resize costs can outweigh the benefit. Physical device timings remain open. In Viewer settings, disable Material lighting and Adaptive resolution in Auto for the original appearance and fixed GPU resolution. The CPU renderer retains its existing motion resolution policy. The original release is 1f035b81aabcd5b98b0a0d2140283d1402989e53.

## Reference run

Node 24.24, Dawn WebGPU on SwiftShader 5.0.0, 4 sample MSAA, 942,862 triangles. Six poses at 0 through 20 degrees yaw in four degree increments. All six picks matched. On return to full resolution, coverage returned to 721,257 pixels with the original red and blue counts. ANGLE WebGL 2 passed the fixed size smoke suite separately.

| Linear scale | Buffer | Elapsed milliseconds per pose | Median |
| --- | --- | --- | --- |
| 100% | 1229 × 1434 | 2690.51, 2698.21, 2383.61, 2591.43, 2418.64, 2250.65 | 2505.04 |
| 70% | 860 × 1004 | 1535.24, 1383.26, 1480.19, 1409.46, 1359.53, 1288.91 | 1396.36 |

The forced lower tier reduced median elapsed time by 44.3% on this software adapter. Both tiers were too slow for interactive use on that adapter. Test on a physical phone and desktop before attributing any speedup to user sessions.
