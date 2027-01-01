# ADR DICOM 01. Import one conventional CT or MR series locally

Accepted for the educational viewer. This extends the earlier MRI decision to support a restricted DICOM profile. The body mesh remains independent from all scans.

## Why this profile

The explorer needs the scalar values, patient axes and physical spacing from a conventional image series. The deployed code has no general purpose DICOM library. A bounded reader in [dicom.js](../../dist/mri/dicom.js) reads known top level attributes and skips unrelated fields with defined lengths. It does not follow references, decode private protocols, recurse through sequences or load remote data. This intentionally excludes many valid clinical files. Reevaluate a maintained clinical imaging toolkit before adding compressed pixels or functional groups.

## Input and safeguards

Select 2 to 1024 local files for one acquisition. The total selection and the decoded array are each limited to 128 MiB. One file can be at most 8 MiB. The reader limits the file metadata to 64 KiB, the number of parsed top level elements to 16,384 per file and each image axis to 2 through 1024 samples. These are implementation limits. Peak browser memory can exceed the decoded size.

The first pass checks descriptors, then the second reads each sorted pixel range directly into its output position. The reader checks cancellation before and after asynchronous reads, yields between batches and reports progress. It has no network calls or persistent storage. It compares identifiers in memory without including them, filenames or free text in the returned object or errors. Images explicitly marked with burned in annotations are rejected. This check cannot establish that images are anonymous. Use authorized, appropriately deidentified files.

## Accepted subset

1. [DICOM Part 10 files](https://dicom.nema.org/medical/dicom/current/output/chtml/part10/chapter_7.html) with the DICM prefix, bounded metadata, consistent file and data set SOP identifiers and [registered](https://dicom.nema.org/medical/dicom/current/output/chtml/part06/chapter_A.html) conventional CT Image Storage or MR Image Storage classes. Only native [implicit](https://dicom.nema.org/medical/dicom/current/output/chtml/part05/chapter_A.html) and [explicit](https://dicom.nema.org/medical/dicom/current/output/chtml/part05/sect_A.2.html) VR Little Endian are supported. Top level [elements](https://dicom.nema.org/medical/dicom/current/output/chtml/part05/chapter_7.html) must be ordered, unique and have defined, even lengths. Skipped nested content is not validated.
2. Original primary [CT](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.8.2.html) axial type images or conventional [MR](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.8.3.html) images with absent, empty, M, MAGNITUDE or OTHER third image type. One sample, MONOCHROME2, 16 bits allocated. Stored depth must be 12 through 16 bits for CT or 8 through 16 bits for MR. High Bit must equal stored depth minus one. Decode the [stored bits](https://dicom.nema.org/medical/dicom/current/output/chtml/part05/chapter_8.html) before sign extension. Enhanced, compressed, multiframe, color, localizer, flagged multienergy, flagged lossy, nonidentity presentation, nonstandard LUT and declared dynamic series are outside the profile.
3. Same study, series, frame of reference, modality, acquisition parameters, orientation, pixel pitch, calibration type and pixel representation. Every instance UID and number must be unique. Instance numbers must form a contiguous set, irrespective of spatial order. Declared counts must match the selection when present. This is stricter than the standard. No reader can detect every omitted endpoint or uniform subsampling without independent metadata. No missing slices are fabricated.

## Geometry and intensity

Follow the [Image Plane Module](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.6.2.html). Pixel Spacing lists row pitch first, column pitch second. The first orientation vector points along increasing column index. The second points along increasing row index. Sort by projection of the patient position onto their normalized cross product. Compute actual plane separation from projected locations. Thickness is not center spacing. Refuse repeats, irregular intervals, in plane drift, conflicting reported spacing and declared gantry tilt beyond 0.001 degrees. Position tolerance is the smaller of 0.01 mm or 0.5 percent of the estimated separation. Reverse X and Y to convert DICOM LPS to the same RAS grid used by the NIfTI reader.

For each voxel the display value is `values[i] * slope + bias`. Honor [pixel padding](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.7.5.html) and its inclusive limit in stored space, then mark those samples NaN. Uniform calibration retains signed or unsigned 16 bit samples, promoted to 32 bit float for padding. Varying calibration is applied per slice into 64 bit floats with downstream slope 1 and bias 0. CT requires a valid positive rescale slope and intercept. Units are HU only under the original, axial, conventional CT criteria in PS3.3 C.8.2.1. Explicitly contradictory units are refused. MR intensity has no assigned physical unit. Return the first [linear window](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_C.11.2.html) only if all slices agree.

## Verification and rollback

Run these checks from the project root.

```sh
node --test docs/dicom/dicom.test.mjs
```

The 15 tests cover both encodings, both modalities, anisotropic, oblique and sagittal geometry, varying rescale, padding, unsupported profiles, invalid headers, cancellation and data minimization. [Independent interoperability checks](../interop/README.md) use synthetic CT fixtures. These do not establish clinical suitability, complete conformance or compatibility with a given scanner.

For rollback, remove the DICOM file chooser and its import. The existing NIfTI and bundled reference workflows do not require DICOM.
