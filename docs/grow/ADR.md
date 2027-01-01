# Decision on native volume growth

Accepted for SOMA v4. The output remains the exact connected component of the finite, inclusive calibrated interval at the native seed. The speedup does not establish a clinical interpretation.

## Traversal and correctness

Visit a maximal contiguous run along native X when its first eligible member is reached. Every voxel in this run shares a face with its predecessor. A path leaving the run through a face must reach a neighbouring Y or Z row at an X coordinate within the run. Scan exactly those four overlapping intervals and expand each new run to its two ends within the same native row. This covers the same component as the v3 traversal. No diagonal or wrapped steps are possible. The input volume and bounds must remain unchanged during the traversal.

Mark each complete run on discovery. Skip already full bytes on later scans. Reject growth above two million voxels before marking the offending run. Never publish the intermediate mask. Extent warnings and determinant based volumes still refer to native voxels. Each singleton needs one queue word. Longer runs need their start and end, flagged with a high bit that cannot collide with indices below the 128 Mi sample limit. Recycle blocks of 1,024 words after reading the last element. A pathological fragmented region can need many blocks, but the total number of words enqueued cannot exceed the accepted voxel count.

The generator checks progress after approximately 4,096 processed voxels. The interface targets 4 ms of work per animation frame, previously 7 ms. This is a soft budget checked between batches. Slow devices can exceed it. Additional frames can increase elapsed completion time. All positions use the original sampled image coordinates. Overlay rendering now shares the proven signed stride mapping with the image renderer. Unproven transforms use the original inverse affine.

## Evidence

Use a checkout containing v3 commit 10827b8b8604b02038a2c95ad91c0af71c343b8e.

```sh
node --test docs/grow/*.test.mjs docs/region/*.test.mjs
node docs/grow/benchmark.mjs
```

The harness imports v3 region and volume code directly from Git. The comparison includes 512 deterministic small volumes, varied sample types, reflections, shear, singleton runs, mixed run lengths, the bundled T1, the CT test object and the exact size limit. It compares all mask bytes, metadata and three planes of RGBA results. Four new tests and ten existing tests passed.

One Node 24.24.0 x64 run alternated implementations with five warmup pairs and 21 timed pairs. Growth includes mask allocation and synchronous generator completion. Each overlay measurement includes three planes. Allocation counts are measured separately for queue buffers only. Neither input storage, the unchanged bit mask nor JavaScript metadata is included in that count.

| Input and accepted voxels | Growth median ms v3 → v4 | Growth p95 ms v3 → v4 | Overlay median ms v3 → v4 | Queue bytes v3 → v4 |
| --- | --- | --- | --- | --- |
| Bright CT insert, 5,785 | 0.3888 → 0.0743 | 1.4063 → 0.3591 | 0.3842 → 0.0299 | 1,204,224 → 4,096 |
| T1 reference, 311,679 | 27.5201 → 18.4229 | 36.4493 → 19.6736 | 0.5354 → 0.2079 | 8,000,000 → 16,384 |
| Entire CT, 301,056 | 14.6097 → 1.2065 | 14.9834 → 1.3110 | 0.4674 → 0.1098 | 1,204,224 → 8,192 |
| Solid block, 2,000,000 | 107.7067 → 8.4955 | 121.6134 → 13.7494 | 0.4190 → 0.2777 | 8,000,000 → 8,192 |

Dense rows benefit most. Highly fragmented data can reduce the advantage. These timings exclude scheduling, device latency and browser presentation. The T1 result still uses a 1,084,412 byte output mask. Roll back by restoring the v3 region module. Its original traversal and mask layout remain compatible with the study format.
