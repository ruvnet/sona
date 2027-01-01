# Display sampling and window transfer

## Decision

Compute a signed row increment for each display axis when the source transform is a signed permutation. For every native axis require a unique display axis of matching size. Bound the total coefficient and translation error over the entire image below 0.00001 voxel. A rejected mapping uses the original inverse affine order with nearest voxel rounding. No native image, measurement or geometry is modified.

Use one 256 KiB RGBA table for unsigned byte, signed word and unsigned word intensities or for a byte atlas with a byte tissue map. The key includes calibration, padding, threshold, range, polarity, palette and opacity. The lookup preserves clamped byte rounding, with blending before rounding. The table holds transfer colors only. Study reset and close invalidate its key. Oblique sampling keeps out of bounds values black even under inversion. Floating point data, uncommon overlays and unaligned output retain the scalar path. The histogram sorts at most 65,536 samples in a numeric typed array.

Changing the window rebuilds the table. Tiny slices may cost more on the first paint. Reusing a previous window avoids that cost. No source volume is transposed or duplicated. For a rollback restore the whole previous release including all consumers of the stride helper.

## Reproduction

Use a checkout containing the published v3 commit 10827b8b8604b02038a2c95ad91c0af71c343b8e. The tests read its two display modules directly from Git. No source files are overwritten.

```sh
node --test docs/slices/*.test.mjs
node docs/slices/bench.mjs
```

The differential cases cover 48 signed permutations, every signed and unsigned 16 bit code, half voxel ties, oblique sampling, inversion, padding, palette and opacity changes, output offsets and sampled histograms. The independent CT phantom additionally matched all 301,056 file window samples from pydicom.

## Local results

Node 24.24.0. Each timed raster pass writes all three planes to reusable buffers. Each case uses 15 warmups followed by 60 paired repetitions in alternating order. The histogram uses 30 measured pairs. The CT array is synthetic 512 × 512 × 96 with two axes reversed. The axis permuted MR array is synthetic 256 × 256 × 160. The oblique MR source is synthetic 192 × 192 × 96. MNI uses the bundled atlas, with the gray matter map at 65 percent opacity for the overlay test. This times CPU work only. It excludes file decoding, browser painting, GPU uploads and clinical interpretation.

| Case | v3 median ms | New median ms | v3 p95 ms | New p95 ms | Median ratio |
| --- | ---: | ---: | ---: | ---: | ---: |
| CT | 10.048 | 1.126 | 10.509 | 1.194 | 8.93× |
| CT with window changing every pass | 10.037 | 1.704 | 11.163 | 1.930 | 5.89× |
| MR | 3.692 | 0.673 | 4.002 | 0.763 | 5.49× |
| MNI | 0.248 | 0.222 | 0.301 | 0.274 | 1.12× |
| MNI with tissue map | 2.052 | 0.574 | 2.352 | 0.856 | 3.58× |
| Oblique MR | 8.401 | 3.174 | 11.421 | 4.847 | 2.65× |
| CT histogram and window model | 11.406 | 6.603 | 12.243 | 7.729 | 1.73× |
