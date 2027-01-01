# Independent CT interoperability test

This test uses only generated geometry. The script takes no scanner files and creates no clinical or personal records. Its 21 files represent a test object with a ring, two distinct spheres, a bar and a square.

## Reproduce

Use Python with NumPy 2.4.6, pydicom 3.0.2 and SimpleITK 2.5.5 or compatible versions. The verification run used the Python environment in Slicer 5.12.4 and Node 24.24. Choose an empty output directory outside the source tree.

```sh
OUT=$(mktemp -d)
python docs/interop/generate.py "$OUT"
node docs/interop/dicom.test.mjs "$OUT"
```

To inspect the result manually, select all 21 files under the generated `valid` directory together. In the central axial view the bright sphere should be on the left, the dark sphere on the right, the vertical bar above the center and the square below. The orthogonal display volume is 112 by 128 by 21 samples, with spacings of 1.25, 0.875 and 3.25 mm. The center of the first displayed grid voxel is at RAS coordinates (−65, −56.375, −32.5) mm. The file window has center 160 HU and width 1800 HU.

## Why this fixture catches integration errors

1. The input uses explicit VR little endian Part 10, a 90 degree in plane rotation, unequal pixel pitches, and slice thickness 2.5 mm differing from center spacing 3.25 mm. The file names are shuffled and instance numbering runs backward. Geometry must come from spatial tags.
2. Each signed 12 bit sample occupies a 16 bit slot with the unused upper bits clear. Sign extension must use the stored sign bit. Rescaling by 2 and adding −24 gives a range from −1024 to 2976 HU.
3. The writer checks its own data with pydicom. SimpleITK uses GDCM to independently decode the series, checks all values against the analytic construction, then reorients it to RAS. The Node test compares the app against those reference arrays. The file window uses pydicom's separate VOI implementation.
4. Each negative test replaces just the middle slice. The replacements change its lateral position, pixel spacing or study UID. All must fail as inconsistent acquisitions.

## Results

Both source orders matched all 301,056 values and the reference geometry. All 19,376 grayscale samples across three central planes matched the expected orientation and full range mapping. All 301,056 file window output pixels matched pydicom exactly. All three inconsistent series were rejected. DCMTK also confirmed the middle file's bit depth, signedness, spacing, orientation and rescale tags.

This synthetic test exercises one supported CT encoding and orientation. It cannot establish scanner compatibility, clinical accuracy, diagnostic suitability or DICOM conformance across transfer syntaxes.
