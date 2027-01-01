# SOMA 7 mirror GPU checks

The [native test harness](gpu.mjs) imports the deployed stage, shader code, record validator and InstantHMR example. The GLB loader reads the compact meshes from disk. A native texture or ANGLE framebuffer supplies the 390 × 760 drawing surface. The test checks rendering by reading the RGBA output after every change. It fails on a GPU validation error, an unexpected backend or a missed image check. The 2D overlay context is a stub.

## Reproduce

Follow the [native backend setup](../gpu/README.md) to configure DAWN_MODULE and GLES_MODULE. The Dawn host also needs a Vulkan driver. Run from the project root.

```sh
node docs/mirror/gpu.mjs
node docs/mirror/gpu.mjs --gl
```

## Results on 13 December 2026

Both backends passed all 18 readbacks. The development environment used Node 24.24, Dawn webgpu 0.6.2 with Mesa 25.0.7 software Vulkan and node-gles-webgl2 0.5.2 with ANGLE 2.1.29183. Values below count pixels with nonzero alpha unless otherwise specified.

| Check | WebGPU | WebGL 2 |
|---|---:|---:|
| Composite | 89056 | 89078 |
| Skin | 87835 | 87850 |
| Muscles | 89505 | 89541 |
| Organs | 88438 | 88464 |
| Neural | 87835 | 87850 |
| Vessels | 89268 | 89283 |
| Skeleton with surface | 88808 | 88827 |
| Slice at 38 percent | 75447 | 75446 |
| Two synthetic mesh groups | 21242 | 21168 |
| One selected group | 10584 | 10547 |
| Live pose without surface | 28443 | 28459 |
| Arm movement, changed pixels | 4972 | 4970 |
| Wrist target region before motion | 0 | 0 |
| Wrist target region after motion | 299 | 300 |
| After losing the pose | 0 | 0 |

The initial skeleton was restored byte for byte after clearing the cutaway, resetting rotation and replacing the synthetic imported triangles with the original record. Moving an elbow and wrist changed the rendered pose. The lifted wrist appeared inside a 21 × 21 pixel region centred at the expected image location. Restoring the original landmarks reproduced every live pose pixel.

These checks cover geometry rendering and shader updates. The synthetic triangles only exercise the external mesh interface. The live motion uses supplied landmark arrays. Neither the camera nor the tracking model is invoked here. Browser performance, thermal behaviour, camera permission handling and real phone compatibility require separate verification.
