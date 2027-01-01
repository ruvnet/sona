## ADR 11. Load one workspace at a time

Direct CT and MRI entry defers the 3D runtime, body thumbnails and search module until the atlas opens. The entry inventory estimates 2.37 MB fewer raw asset bytes before compression, excluding common files. This is a source file comparison, not a measurement of network traffic. Closing imaging starts the atlas on demand. An already loaded atlas stays in memory when entering from the body. Read layout dimensions before writing updated pane sizes. Skip hidden images when one plane is expanded.

Read the first 352 NIfTI bytes, validate the dimensions, offsets and limits, and retain only the payload. For gzip, copy the intersection of each chunk and the payload into one destination and consume the entire stream. Truncation, excess size or a bad checksum rejects the import. The application no longer joins all gzip chunks or slices a second full copy. Runtime buffers, headers and renderer memory still contribute to peak use. Input and decoded limits remain 128 MiB each. Oversize studies receive a size notice. Do not truncate a series to fit.

On a synthetic 32 MiB NIfTI test the median raw read dropped from 48.41 to 29.97 ms. Raw p90 increased from 51.14 to 72.84 ms across 12 pairs. The compressed median dropped from 112.66 to 79.20 ms and p90 from 133.47 to 104.71 ms. The bundled T1 median fell from 34.95 to 32.43 ms. Recheck tail latency on physical devices.

## ADR 12. Preserve source data during acceleration

Use a short DICOM prefix read only when metadata and the final pixel payload can be validated against the file length. Otherwise read the complete header as before. Apply typed word decoding only for uniform calibration without padding on a compatible host. Use signed strides only for proven axis permutations. Use one 256 KiB transfer table and retain exact scalar handling for other inputs. Rebuilding the table adds first use cost. The screen can display fewer samples than the source. Measurements and mask export still use native samples.

Traverse maximal connected runs of native voxels with reusable queue blocks. The T1 test needed 16,384 queue bytes in place of 8,000,000. These counts exclude the output mask, object overhead and allocator overhead. A fragmented region can need much more space. Growth stops above two million voxels. For software 3D rendering reject only blocks conservatively outside the view or clipping region. Preserve resolution and original vertex order. All 176 software comparison frames matched every channel in v3 at both mesh qualities combined.

## ADR 13. Link intensity projections to the source

Project over inclusive display slices, excluding invalid, padded and out of bounds samples. For extrema, retain the first coordinate on a tie. An average has no single source and cannot drive navigation. A ray chart shows calibrated values before the display window. Reopen the original plane to measure. Oblique data uses the same nearest voxel grid as the viewer. A projection may hide anatomy, repeat samples and combine unrelated structures. It cannot establish a finding. The displayed grid span is the number of display slices times the displayed step. It is not acquisition slice thickness.

Process rows in batches targeting five milliseconds between yields and cancel stale work. Allow no more than 134,217,728 sample positions per projection. Keep only two work arrays per output plane. Display a completed projection only. Verify extrema, means and navigation with the independent CT and oblique MR references. All 414,531 tested rays across 81 frames met tolerance, including 77,448 empty rays. All 224,722 source jump coordinates matched. The largest absolute mean error was below 2.2 × 10⁻¹¹ in the corresponding source units.

## ADR 14. Keep performance evidence distinct from clinical evidence

The research page compares four automatic or interactive segmentation options. The first proposed evaluation is reader corrected liver volume on complete adult abdominal CT studies. These models have not been integrated or clinically validated here. Before testing, define the reference contours and acceptable volume error, oversize study policy and subgroup analysis. Device speed and numerical agreement on synthetic inputs cannot establish detection sensitivity or clinical accuracy.

The verification page uses fixed synthetic inputs in a dedicated worker. It compares geometry and scaled intensities to SimpleITK and GDCM, windowed bytes to pydicom, and native mask and axial projection depth to NumPy. Downloaded reports include a timestamp, test identifiers, counts and timing only. No clinical studies are opened by the benchmark. Restore the complete v3 release at 10827b8b8604b02038a2c95ad91c0af71c343b8e to roll back. There is no data migration.

## Release verification

The final test suite passed 101 cases plus 10 repeat cases at full mesh resolution. Offscreen WebGPU through Dawn and Mesa and WebGL 2 through ANGLE passed at both mesh resolutions. These software drivers do not measure physical GPUs.

The paired v3 and v4 benchmarks in Node 24.24 measured a CT import median of 214.57 and 49.51 ms and an MR import median of 211.36 and 30.17 ms on 512 × 512 × 64 synthetic stacks. Three CT planes took 10.048 and 1.126 ms, oblique MR took 8.401 and 3.174 ms and segmentation of the 5,785 voxel CT insert took 0.3888 and 0.0743 ms. Full detail lung views in the CPU fallback took 141.47 and 93.36 ms. Measurements exclude browser presentation.

The longer NIfTI follow up used 40 pairs. Uncompressed median and p90 went from 49.01 and 56.95 ms to 29.31 and 46.95 ms. Compressed median and p90 went from 109.20 and 124.43 ms to 84.30 and 99.64 ms. The initial tail regression did not recur. Host load and garbage collection remain possible sources of variation.

In two local browser runs, the synthetic CT three plane timing test reported medians of 1.20 and 1.25 ms and p95 values of 1.60 and 1.40 ms. The reference checks passed in both. A simulated 390 × 844 MRI view jumped to slice 99. A 900 × 768 CT view opened the earliest maximum in the left insert at slice 6 and reconstructed the expected 5,785 voxel region. Desktop controls included sagittal minimum and mean projections, direct atlas entry and deferred atlas entry. Physical phone, workstation and patient testing remain open.
