# ADR 19. Local study analysis and separate sensor context

Open [Study lab](https://soma-ruv-atlas.ruv.chatgpt.site/#lab) or choose Lab from an active Imaging Studio study. This is a research interface. The Twin tab is an axial study summary. The independent Body Mirror does not receive study geometry, identifiers or CSI. No biometric matching, diagnostic assessment, physiology estimation or image registration is performed.

## Decisions

1. Keep original images separate. Selecting a search result changes a preview. Open slice moves the original crosshair to its depth. The orientation follows Imaging Studio. K plane indicates a storage axis. Measure in the source viewer only.
2. Compare local snapshots rather than infer disease progression. A and B show reduced JPEG images with display settings and summaries of up to four recent study measurements. Timestamps are local save times. Up to 24 snapshots remain in memory across study changes until cleared or Imaging Studio closes. Locate is available only for the same loaded volume. Exported previews may contain identifying marks. The JSON bundle is unencrypted. SHA256 detects accidental changes and does not authenticate an author. Imported images are unverified. The bundle contains the last active RVF index if built. Imported previews do not replace the active volume or its index. Rebuild from source to search. Raw recordings and phone movement are excluded.
3. Use the unmodified MIT @ruvector/rvf-wasm 0.1.13 module. Each slice uses a bounded 96 by 96 sampling grid and 64 normalized cell means. Skip uniform samples. Store one based display slice IDs. Search the current volume after exporting and reopening the store. Exclude the source and a configurable neighborhood. Changing window settings does not change features. This is appearance retrieval only. A nearby match can represent unrelated anatomy.
4. Use the baseline and motion proxy functions from [RuField](https://github.com/ruvnet/rufield/blob/main/crates/rufield-adapters/src/csi_replay.rs) with a bounded browser adapter. The included Rust file preserves the extracted computation and adds two ABI functions. Process CSI amplitudes separately from images. No signed FieldEvent, fusion, radar or ultrasonic integration. The default example is simulated. Imported files are unverified even if originally exported from the simulator. Baseline length is configurable. Playback follows timestamps. The chart uses frame order.
5. Optional device acceleration requires manual activation. Request OS permission when available. Stop on panel exit, hiding the page, closing the viewer or after 30 seconds. No camera or microphone. A phone reading cannot establish patient motion.

## Reproduce

From site root with Node 24 and rustc 1.91.1 plus wasm32-unknown-unknown installed, run

```sh
rustc --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=s -C panic=abort -C strip=symbols docs/lab/field.rs -o dist/lab/field.wasm
node --test docs/lab/lab.test.mjs
node --test docs/*/*.test.mjs
```

The field binary SHA256 is e430d95242482ac613fe43a5703811a8e7c72b3122f87a63b0b04cba3c2a7a7b. The RVF module SHA256 is 3a600199e80e2554fe0711201a51cccb1a82c07701a66d1786b38c9718b8b298. See dist/lab/NOTICE.txt for attribution.

## Acceptance

207 JavaScript tests passed. Chromium preview at 390 × 844 showed a T1 reference, indexed 155 of 189 slices in 41,098 bytes, and returned slices 92, 91, 98, 90, 99 and 89 for slice 95 with two neighbors excluded on each side. A and B showed 92 and 95. The 320 × 568 CT layout exposed Lab. Full page tests exported an indexed session, verified reimport and replayed a 300 frame simulated CSI file. Physical iPhone permission, accelerometer behavior, radio recordings and clinical accuracy remain unverified. Roll back to SOMA 8 at 6cbe837265160b04f6fcfe653a66f1b5823548d8.
