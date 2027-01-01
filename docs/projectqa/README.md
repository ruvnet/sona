# Projection and source navigation verification

This test compares the SOMA projection kernel against NumPy. The synthetic inputs are the CT and oblique MR test objects from the interoperability suite. The test reads DICOM instances with the SOMA decoder while the reference reads independent SimpleITK and GDCM output. The two implementations share no sampling, intensity or projection code.

## Reproduce

Use Node 24 and a Python environment with NumPy, SimpleITK and pydicom. Run from the project root. The `PYTHON` variable selects a specific Python executable when necessary. Generated studies stay outside the project.

```sh
export PYTHON=python3
CT=$(mktemp -d)
MR=$(mktemp -d)
"$PYTHON" docs/interop/generate.py "$CT"
"$PYTHON" docs/interop/generate_mr.py "$MR"
node docs/projectqa/projection.test.mjs "$CT"
node docs/projectqa/projection.test.mjs "$MR"
```

## Checks

For each of three planes the reference projects the full stack, a partial interval and one slice. The CT suite repeats with three further conditions. It marks the background as padding, injects nonfinite values and negates calibration in separate cases. Those variants modify only the decoded test arrays or calibration in memory. They test projection behavior, not support for extra DICOM encodings.

The oblique MR reference transforms the eight image corners into RAS coordinates with the ITK direction and spacing. It constructs the expected 65 × 59 × 28 display grid and independently solves for native voxel indices. Samples outside the acquisition are excluded. The fixture contains no ambiguous nearest neighbor ties.

For every pixel the test requires exact extrema and exact absolute slice indices. Repeated extrema select the first contributing slice in ascending display order. Means use absolute tolerance 1e−10 in the source intensity unit. Empty rays must yield NaN. The test checks each jump target against the reference coordinates, including the vertical screen flip. Means and empty rays must have no target.

## Observed results

| Synthetic study | Frames | Rays | Empty rays | Valid jump targets | Largest absolute mean error |
| --- | ---: | ---: | ---: | ---: | ---: |
| CT including variants | 54 | 348,768 | 48,894 | 199,916 | 1.14e−12 HU |
| Oblique MR | 27 | 65,763 | 28,554 | 24,806 | 2.19e−11 arbitrary units |

All 414,531 rays met tolerance. Every depth, valid jump target and missing target matched. Results were reproduced with Node 24.24 and NumPy 2.3.5 and 2.4.6. These checks cover synchronous numerical projection and screen coordinate mapping. They do not establish browser performance, clinical sensitivity or diagnostic accuracy.
