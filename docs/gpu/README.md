# Native rendering smoke tests

The harness loads SOMA's vendored Three.js build, shader graph, scene and packed GLB assets. It supplies a native offscreen texture for WebGPU and a native ANGLE context for the WebGL2 fallback. The WebGL2 adapter wraps numeric framebuffer handles as objects and maps the browser API for partial buffer updates to ANGLE's three argument binding. A frame callback advances Three.js between test poses.

Run with Node 22.15 or newer, a working Vulkan adapter, and both native test packages. The dependencies are test only and stay outside the served directory. For example, on Linux with Mesa lavapipe installed:

```sh
DEPS=$(mktemp -d)
npm install --prefix "$DEPS" webgpu@0.6.2 node-gles-webgl2@0.5.2
export DAWN_MODULE="$DEPS/node_modules/webgpu/index.js"
export GLES_MODULE="$DEPS/node_modules/node-gles-webgl2/dist/index.js"
node docs/gpu/webgpu.mjs
node docs/gpu/webgpu.mjs --full
node docs/gpu/webgpu.mjs --gl
node docs/gpu/webgpu.mjs --gl --full
```

The headless run used Node 24.24, Mesa 25.0.7 software Vulkan for Dawn, and ANGLE 2.1.29183 for native OpenGL ES 3. Both paths passed the initial draw, projected heart location, picking, midpoint cutaway, restoration, isolated heart, rotated skull, muscle visibility and empty scene checks. Both used a 768 by 896 layout. WebGPU used the automatic render scale. The ANGLE test selected a 1x drawing buffer to match its fixed offscreen surface. Mesh fidelity was independently varied for both.

| API | Meshes | Buffer | Initial nonempty pixels | Midpoint cutaway |
| --- | --- | --- | ---: | ---: |
| WebGPU | Compact | 1229 by 1434 | 721258 | 362450 |
| WebGPU | Full | 1229 by 1434 | 721271 | 362467 |
| WebGL2 | Compact | 768 by 896 | 282202 | 141607 |
| WebGL2 | Full | 768 by 896 | 282205 | 141610 |

The acceptance criterion allows a midpoint cutaway to retain 40% to 60% of the initial pixel coverage. Pixel counts vary with rasterization and display settings. These runs exercise native rendering and texture readback. Device performance, browser compositing and touch interactions require separate testing.

## Material regression tests

All four cases verified Atlas, Natural and Xray shading on the same geometry. Natural increased the count of warm pixels by at least 50 percent. Xray suppressed red hues and increased the number of cool pixels. Returning to Atlas restored the original pixel coverage and red and blue counts. Xray is a display preset for the existing mesh, not radiographic data. Edge based cavity shading enhances local surface detail without inferring geometry or patient anatomy.

## Original heart motion readback

The harness captures the isolated heart at rest, applies the app's createCycle at phase 0.32 and captures again without moving the camera. The peak frame must change at least 10 percent as many pixels as the resting silhouette covers, with a 5 to 35 percent reduction in coverage. After restore(), every RGBA byte of the rendered frame must equal the starting frame. These are visual regression checks for an illustrative animation.

| Backend | Geometry | Rest pixels | Peak pixels | Changed pixels | Restored differences |
| --- | --- | ---: | ---: | ---: | ---: |
| WebGPU | Compact | 18304 | 15795 | 18237 | 0 |
| WebGPU | Full | 18295 | 15787 | 18234 | 0 |
| WebGL 2 | Compact | 7203 | 6219 | 7164 | 0 |
| WebGL 2 | Full | 7204 | 6218 | 7174 | 0 |

## SOMA 5

See [verification results](verification-v5.md) for the new atlas. The same harness now also checks independent neural highlights, stomach deformation, byte exact restoration, returning to the body scene and the section plane in the learning view.
