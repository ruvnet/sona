## ADR 8. Accept one verified image series at a time

This release adds Imaging Studio to SOMA. It supports technical image review on deidentified research data. It does not detect disease, rule out pathology, provide a diagnosis or recommend treatment.

Use a local worker to decode one scalar NIfTI 1 volume or one conventional DICOM series. Support a strict subset of Part 10 original primary CT and MR images. Accept native, defined length, Little Endian, 16 bit allocated, single frame MONOCHROME2 pixels. Require 2 through 1,024 files for DICOM. Bound each slice file at 8 MiB and the selection and decoded array at 128 MiB each. Peak memory can be higher. Compressed DICOM, enhanced multiframe objects, color, mixed acquisitions and dynamic studies remain outside the profile.

Check instance identity, orientation, spacing, series consistency and position. Sort slices by projected patient position. Convert DICOM coordinates to a right, anterior, superior grid. Axial and coronal views show the subject’s left on the left. The sagittal view places posterior on the left. Use center spacing between slices. Resampled displays use nearest native voxels. A consistent series can still omit end slices. Check completeness against the original acquisition.

Replace the study, measurement list and region together. A rejected import leaves no active study. Do not store filenames, headers or volume data in local storage or upload the files. Source pixels can contain identifying information. This software does not anonymize images or establish a compliant clinical environment.

## ADR 9. Separate measurement from display

Use Hounsfield units only for accepted conventional CT inputs with a supported rescale transform. Treat MR and NIfTI intensity as image values. The display window follows the DICOM LINEAR rule. Histogram counts are sampled for speed and may miss rare values. Polarity, window, tissue maps and overlays never alter measured source values.

Measure distance and angles on the physical display grid. Estimate the area of an ellipse from valid display cells. Count each contributing native voxel once for mean, population standard deviation, extrema and sample count. Display scale bars describe the data spacing, independent of monitor calibration. Hide length and area estimates when spatial units are unknown. Retain point coordinates, slice, source geometry and display settings in a local worksheet.

Build a connected region on the native grid from a user selected seed and an inclusive intensity interval. Visit the six face neighbors. Compute the volume using the absolute determinant of the native affine. Stop above two million voxels without emitting a partial region. Flag regions that reach the image edge. Similar intensity does not establish tissue type or disease. Check the overlay before interpreting the estimate. Binary NIfTI exports preserve the native grid with a newly constructed header. Unknown units or unrecognized orientation disable this export. Store all exports as sensitive research data.

## ADR 10. Compare output with independent software

Use a generated CT test object whose names, instance numbers and physical ordering differ. The 21 slices include unequal sample spacing, a 90 degree in plane rotation and signed 12 bit samples. On every built in CT test, compare the RAS origin, dimensions, spacing and digest of all 301,056 scaled values with the independent SimpleITK and GDCM reference. A mismatch prevents display as a verified test. Imported studies cannot inherit this status.

The independent CT comparison matched every scaled value in both input orders and every displayed pixel at the file window against pydicom. Three inconsistent inputs were rejected. SimpleITK reopened the browser exported mask and matched every cell. The bright sphere occupied 5,785 native voxels, or 20,563.8671875 cubic millimetres. These results establish properties of this test object only.

For a separate synthetic MR series acquired at an oblique angle, all 17,329 native signal values, 30 landmark transformations and 1,950 sampled display positions matched the independent reference. The viewer identified resampling, reported arbitrary signal units and kept CT presets unavailable.

The automated suite passed 78 tests plus 10 repeat cases at full mesh resolution. Browser checks covered desktop and simulated tablet and phone layouts, the local DICOM and NIfTI file choosers, a failed import, a 90 degree angle, ellipse statistics, mask and worksheet downloads, view expansion and return to the 3D atlas. No physical phone, diagnostic workstation, calibrated monitor or clinical cohort was tested.

## Try the synthetic check

Open CT & MRI, then Open study and CT test phantom. Confirm 301,056 voxels verified. At slice 11 the bright sphere should be on the left and the dark sphere on the right. Click inside the bright sphere with all measurement tools off. Open 3D segmentation, choose Use exact seed value and select Segment. Expect 2,976 HU at the seed, 5,785 selected voxels and approximately 20,563.9 cubic millimetres. Compare the pink overlay across the three planes. The mask and worksheet are saved separately.

## Clinical qualification remains open

Specify one indication, clinical user, acquisition protocol and target market. Set acceptance limits before evaluation. Use independent readers and representative data from other sites and scanners. Evaluate incorrect measurements and missed or false findings, display characteristics, usability, privacy and regulatory requirements. No disease sensitivity, specificity or clinical performance claim follows from these technical checks.

Roll back by restoring the complete previous static release. No remote study migration is needed.
