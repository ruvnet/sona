# ADR · Keep 3D interaction available without GPU acceleration

Accepted for the educational atlas.

## Decision

Use a Canvas 2D software renderer only when hardware initialization fails or software mode is selected. Reuse the same Three.js orthographic camera, meshes, material settings and object IDs. This preserves camera movement, selection and system visibility without maintaining a separate image atlas.

Each system has a separate depth pass. Within one pass the closest visible surface wins. Successive passes blend over the previous passes in render order. This deliberate transparency reveals inner structures. Occlusion between systems does not represent physical depth. The renderer evaluates lighting from a normal lookup table, with additional angle dependent opacity for the skin. Stationary frames add short range contact shading from eight depth samples. Camera depth and a cavity factor based on neighboring surface normals supplement these cues. A consistency check against area weighted face normals corrects reversed shading on thin surfaces without moving vertices. Each rendered pixel is in straight alpha sRGB.

Limit the software buffers to 4 million pixels when stationary and approximately 360,000 during gestures. The intermediate animation mode uses at most one pixel per CSS pixel with a 1.15 megapixel cap, omitting the contact pass. The four principal pixel arrays require about 64 MB at the maximum. Motion reuses the depth, coverage and color buffers. Favor the compact mesh set on this path. Pixel coverage can alias at the silhouettes of thin vessels, especially during motion. The program supports the atlas’s orthographic projection, rigid geometry and shared material conventions. It does not implement arbitrary Three.js shader graphs, perspective or general triangle clipping beyond the aligned section plane.

## Reproduction and validation

Run from the project root with Node 22.15 or a newer release supporting module registration hooks.

1. Run `node docs/cpu/test.mjs --bench` to test pixel coverage, depth, visibility, orthographic pan, layer order, color and alpha on simple fixtures. The synthetic benchmark rotates a sphere.
2. Run `node docs/cpu/models.mjs --lite` and `node docs/cpu/models.mjs` to decode all shipped layers, retaining separate source meshes. Each pass asserts that the output contains visible pixels.
3. Run `node docs/cpu/engine.mjs` and `node docs/cpu/engine.mjs --full` to batch the meshes with the actual engine and test projection, cutaway, ray selection, isolated structures, groups and hiding every system. This is the closest CPU timing to the default viewer.
4. To regenerate all thumbnails, run `node docs/cpu/thumbnails.mjs`. The script uses the full detail anatomy meshes, a separate contact shading pass and four samples per axis before producing 300 pixel transparent PNGs. The skin thumbnail includes eyes to fill the openings. The muscle thumbnail emphasizes the chest because the muscle set has limited facial coverage. Source model credits and terms apply to these renders.

## Measurement

A Node 24.24 run on the development host used a 1400 by 1000 pixel output, six active systems and a highlighted heart. Medians exclude the first three of twelve camera poses. The compact mesh set measured 59.2 ms during gestures, 87.7 ms in the intermediate animation mode and 139.8 ms at the settled resolution. The full mesh set measured 144.0 ms, 178.2 ms and 246.2 ms respectively. These values cover engine orientation and software drawing into an in memory pixel array. Browser presentation, page loads, user input and GPU rendering are outside the measurement. Physical device latency remains unverified.
