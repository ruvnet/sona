# Frontal reference overlays

Each WebP is an orthographic rendering of the full resolution BodyParts3D geometry shipped with SOMA. These educational illustrations share the same coordinate system. No photographs, uploaded files, segmentations or MRI data enter the build. The photographed person’s actual bone positions, tissue boundaries and organ locations are unknown.

## Rebuild

Run `node docs/photo/renders.mjs` at the repository root with Node 24 and ImageMagick 7 with WebP support. The script uses the bundled Three.js, Meshoptimizer decoder, software renderer and study color map. It reads six full resolution GLBs and regenerates the six WebP files under `dist/photo/layers`. It requires no downloads or sample photo. The original build used Node 24.24 and ImageMagick 7.1.1. Byte output can vary across encoder versions.

Each transparent image is 1080 × 2520 pixels. The front camera faces down the negative Z axis with zero roll, pitch, yaw and pan. The model target is (0, 0.86, 0) metres. Project atlas coordinates in metres to image pixels with `u = 540 + 1400 * x` and `v = 2464 - 1400 * y`. Positive X on screen corresponds to the subject’s anatomical left. An image registration or crop should transform the entire overlay consistently. The mesh extent is smaller than the transparent canvas. The script checks three projection landmarks, nonempty opaque interiors and clear margins.

## Rendering

The build uses the same software rasterizer and depth cues as the 3D view. It samples each axis at twice the output resolution and averages premultiplied color and opacity. It supplies straight RGBA to the WebP encoder at quality 92. Vessels share a depth buffer to distinguish the visible branches. The organ layer uses eight organ groups and their independently named neighbors. The brain layer includes selected cranial nerves. The muscle layer has limited facial anatomy. The combined atlas uses an illustrative composition of bones, vessels, organs and neural structures, giving the heart display priority over intervening structures. It omits the muscle layer so internal structures remain visible.

## Attribution

BodyParts3D, © The Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted through mesh selection, preparation, shading, projection, compositing and compression. See the [source credits](../../dist/models/CREDITS.txt) and [source IDs](../../dist/models/sources.json). Preserve the attribution with copies or exports of the illustrations.
