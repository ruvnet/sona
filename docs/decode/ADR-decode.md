# DICOM import performance

## Decision

Keep the two pass local reader, all series checks and the 128 MiB limits. The first pass previously read the entire file to locate a native pixel payload. Start with 8 KiB for files larger than that. Accept the prefix only when all headers fit, Pixel Data is last and its declared length reaches the exact file boundary. If metadata, a field or trailing content extends beyond the prefix, parse the complete file. A malformed trailing element still invalidates the import. Do not search for markers in arbitrary bytes.

On little endian hosts with uniform calibration and no padding, copy complete 16 bit words in bulk or explicitly mask and sign extend shorter stored samples. The general path handles padding and varying calibration. Preserve the original global sampling positions for display percentiles and use at most 50,000 double precision entries. When sampled percentiles coincide, scan the entire series for extrema. This preserves rare values outside the sample. Individual sample values, orientation and the shape of the decoded volume are unchanged.

## Evidence

Node 24.24.0 on x64 Linux, synthetic in memory Blobs, two warmup pairs and 12 measured pairs per series. Each pair reverses the implementation order from the preceding pair. Timings cover a call to readSeries including header validation, sorting, pixel unpacking and default display statistics. Both columns use nearest rank percentiles. File generation, equality checks and rendering are excluded.

<table>
<thead><tr><th>Study</th><th>v3 median</th><th>New median</th><th>Median ratio</th><th>v3 p90</th><th>New p90</th></tr></thead>
<tbody>
<tr><td>Bundled CT phantom</td><td>7.91 ms</td><td>4.34 ms</td><td>1.82×</td><td>11.35 ms</td><td>4.68 ms</td></tr>
<tr><td>Signed 12 bit CT, 512 × 512 × 64</td><td>214.57 ms</td><td>49.51 ms</td><td>4.33×</td><td>289.90 ms</td><td>66.22 ms</td></tr>
<tr><td>Unsigned 16 bit MR, 512 × 512 × 64</td><td>211.36 ms</td><td>30.17 ms</td><td>7.01×</td><td>252.17 ms</td><td>51.16 ms</td></tr>
</tbody></table>

The signed CT test requested 34,078,720 bytes of Blob data, previously 67,149,448 bytes. The MR test requested 34,078,720 bytes, previously 67,146,248. These counts measure bytes passed to arrayBuffer across both phases. They cannot establish peak memory, disk traffic, latency in a browser, performance on a physical phone or clinical accuracy. Large metadata or trailing tags can add one 8 KiB read per file compared with v3. Padded or independently scaled slices still use the conservative pixel loop.

The paired suite compares the full decoded object and progress sequence against the v3 reader. It also tests malformed trailing content, partial headers, both transfer syntaxes, padding, rescale, uniform images and cancellation. The independent CT and MR suites checked the synthetic data against SimpleITK and GDCM. All 301,056 CT and 17,329 MR values matched, including both CT input orders.

## Reproduction

Run from the repository root with the v3 commit 10827b8 in local history. The baseline loads only the v3 DICOM module and shares the current geometry helper so the comparison isolates reader changes.

```sh
node --test docs/dicom/*.test.mjs docs/decode/*.test.mjs
node docs/decode/benchmark.mjs
node docs/interop/dicom.test.mjs /tmp/soma-ct
node docs/interop/mr.test.mjs /tmp/soma-mr
```

Create the independent fixtures using docs/interop/generate.py and docs/interop/generate_mr.py as needed. The reader can revert independently by restoring dist/mri/dicom.js from 10827b8. There is no persistent data migration.
