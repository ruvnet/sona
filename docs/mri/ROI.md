# ADR MRI 03. Measure one displayed slice and keep a local ledger

Accepted for the educational viewer on 13 December 2026. This extends ADR MRI 02.

## Decision

Keep measurements in the displayed grid of the current study. Playback stops when a measurement tool is selected. Only one annotation is visible at a time, leaving the image clear when comparing records. Each completed measurement adds an entry in the sidebar. Selecting an entry opens its plane and slice, places the crosshair near the centre of its bounding box and restores the annotation. The trash button removes that entry.

1. Select Ruler, then drag or tap two points. The result is a distance in millimetres when spatial units are known.
2. Select Angle and tap three points. The second point is the vertex. Each arm must have positive length. The smaller angle ranges from 0° to 180°.
3. Select ROI and drag or tap two opposite corners of an ellipse's bounding box. Select the list button to read the result. Increase the ellipse size if no valid sample centre is inside it.

For keyboard input, activate a tool and tab to a slice. The arrow keys move the crosshair by one cell. Hold Shift to move ten cells. Press Enter or Space to place each point.

Results survive view resets and changes to the display window, zoom or tissue map. Opening another study clears the ledger when loading begins, even if the new study fails to open. Closing the studio also clears it.

## Sampling and limits

Distances and angles use the spacing of each displayed axis independently. Angle calculations use the absolute determinant and dot product of the two scaled vectors. A common spatial unit cancels. With unknown units, distances are disabled, area is unavailable and angle estimates still depend on the supplied spacing ratio. The bundled MNI reference uses millimetres.

Sample the centres of displayed cells inside or on the ellipse. The box must fit within the displayed grid. Corners can fall on padding. Exclude missing native coordinates, nonfinite values and padding marked by the decoder. Zero remains valid. Read native scalar values with slope and intercept applied before any brightness, contrast, overlay or colour mapping. Report HU only when explicitly identified by the decoder.

Each distinct native voxel contributes once to the mean, minimum, maximum and population standard deviation. A running mean and second moment avoid a second pass. The variance divisor is the number of distinct valid native voxels. Oblique reformats can address the same voxel more than once. A temporary bitset allocates 512 bytes for each touched group of 4096 native indices on the affine path. The direct path has a unique native index per displayed cell and needs no bitset.

Estimated area equals the number of valid displayed cells times their two spacings in millimetres. Repeated native voxels still cover multiple displayed cells. The count can therefore differ from the sample count. The area measures raster coverage, excluding invalid cells. It can be sensitive to rounding for small ellipses. Oblique resampling, missing slices and incorrect geometry can bias results. These are educational estimates on one plane. They cannot establish anatomy, pathology or volume.

## Report interface and privacy

`cine.records()` supplies a detached JSON array in newest first order. Each entry contains a study local `id`, `type`, `plane`, one based `slice` and `points`. Each point is a pair of zero based display grid indices, increasing to the right and upwards. Plane names follow the displayed orientation. Unoriented data uses I, J or K plane labels.

* `distance` adds `distanceMm`.
* `angle` adds `angleDeg`.
* `roi` adds `stats` with `n`, `mean`, `sd`, `min`, `max`, `unit`, `areaMm2`, `validCells` and `excludedCells`. Unknown area is `null`. Intensity units are `HU` or `intensity`.

The ledger holds no names, file paths, headers or source arrays. It makes no network calls and uses no persistent storage. Treat exported coordinates and derived statistics as sensitive. Exports saved by the user remain after the studio closes.

## Acceptance

Run from the repository root with Node 24.

```sh
node --test docs/mri/*.test.mjs
```

The synthetic CT fixture checks an axial ROI on slice 2 from [0, 0] to [3, 2]. Four samples give a mean of −918.5 HU, population SD of √1.25 HU, range of −920 through −917 HU and estimated coverage of 4.5 mm². The ledger test exercises pointer events with a DOM fixture. For a visual check, draw an ellipse, change the window, scrub to another slice and select the saved entry. Verify that the original slice, ellipse and numerical result return. Delete the entry and confirm it disappears from a newly generated report.
