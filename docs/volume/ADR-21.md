# ADR 21. Interactive volume preview with source navigation

[Reference MRI](https://soma-ruv-atlas.ruv.chatgpt.site/#volume) · [Synthetic CT labels](https://soma-ruv-atlas.ruv.chatgpt.site/#volumeCT)

Use Lab, Twin, Explore 3D volume on an open study. The viewer samples the loaded display grid at up to 208 points on each axis. It uses the existing display to native mapping and physical spacing. Storage order data uses neutral view names. No study data is sent to a service.

A local Rust WASM module traces orthographic rays. Surface displays the first sample meeting the threshold. Maximum selects the brightest quantized sample and favors the nearest on ties. Labels selects the nearest matching nonzero label. The clip slider removes high anterior coordinates in RAS or high Y in storage order. Selected structures are framed using all sampled components. Downsampling and intensity quantization can hide structures. Depth shading and smoothing are for display. Never use this view to measure or diagnose. The artificial CT contains known model errors.

The renderer writes sample IDs separately from color. Selection redraws at rest quality and resolves the corresponding display coordinate and native array entry. Open slice positions the three linked crosshairs. The active view uses a 152 pixel square while rotating, then 368 on phones or 448 on larger screens. A separate instance is released when the dialog closes. No GPU is required by this path.

## Verification

Rebuild with Rust 1.91.1 and the wasm32 target. The module SHA256 is 63188b89ca701cfc33284a8510c5c886a0e1bc11fde477740c70135fc08b0834.

```sh
rustc --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C panic=abort -C strip=symbols docs/volume/cast.rs -o dist/volume/cast.wasm
node --test docs/volume/cast.test.mjs
node --test docs/*/*.test.mjs
```

All 213 tests passed, including known front and back samples, clipping, maximum selection, label isolation at four rotations, and source index checks on CT and MRI. Chromium phone layouts at 390 × 844 and 320 × 568 confirmed that selecting a cut MRI point opened axial 103 with intensity 149. After fitting the full synthetic liver label, tapping a sample opened axial 77 with intensity 83. This verifies source navigation, not segmentation accuracy. Physical device performance remains unverified.

Rollback by restoring SOMA 10 at eaad4b6677ae14ed401d2851ea7b5b5be528972f.
