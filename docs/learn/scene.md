# Decision on atlas geometry reuse

The learning scene borrows the atlas camera, clipping uniforms and decoded layer geometry. The caller loads each requested layer first. It calls `show(entries)` only when a selection, palette, source quality or group changes. It animates the mesh returned by `solo()` between those changes. Restore or discard the current cycle before the next `show` or `clear`. On exit, call `clear()`, then `engine.sync` with current atlas settings.

## Drawing and picking

Batch context structures by source, material and render order. Contiguous ranges reuse typed array windows. Other combinations use compact buffers with local indices. Separate GPU attributes protect the atlas upload cache when a learning batch is disposed. The selected mesh always owns independent attributes, including positions and normals. Reuse unchanged context meshes across selections.

Each order shares a depth buffer. The renderer clears depth when moving to the next order. This allows an internal selection to remain visible above surrounding anatomy. Transparency uses the atlas surface rendering model. It does not perform volume integration.

A pointer is expressed in CSS pixels relative to the viewport. Picking rejects clipped fragments, then prioritizes the highest visible order and the nearest visible surface in that order. A batch maps triangle ranges to the submitted part IDs. Pass the 93 brain structures individually to identify a region or the whole brain group to select it as a unit.

## Checks

Run `node --test docs/learn/scene.test.mjs`. The suite covers depth, clipping, grouped and individual picking, disposal, render passes and identity reuse for 110 targets. It checks both atlas resolutions, including each of the 93 isolated brain structures and exact restoration of the software image after stomach motion.

The GPU smoke test in `docs/gpu/webgpu.mjs` exercised both resolutions under Dawn WebGPU with Mesa Vulkan and headless WebGL 2. It selected the stomach over a blue context, projected the pick, deformed the organ, checked exact pixel restoration, applied a section plane and returned to the atlas. A second pass used the actual brain entry list. The left precentral gyrus view submitted 132 structures in 19 meshes across two orders. The deep left hippocampus view submitted 130 in 18 meshes across three orders. Each produced a visible gold selection. All four configurations passed. These are software backend checks. Real device performance, touch handling and anatomical accuracy require separate validation.
