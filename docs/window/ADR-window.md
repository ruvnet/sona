# ADR. Calibrated display windows for the volume viewer

Accepted for educational viewing.

## Decision

Use the default LINEAR mapping in [DICOM PS3.3 section C.11.2.1.2.1](https://dicom.nema.org/medical/dicom/current/output/chtml/part03/sect_c.11.2.html). Apply the decoder's intensity slope and intercept once. The midpoint of the grayscale ramp is the level minus 0.5. Its span is the width minus 1. A width of 1 turns the midpoint into a threshold. Values up to and including that threshold map to black. Fractional widths and levels are accepted. Invert changes only the grayscale display. Empty space, nonfinite values and excluded padding stay black. Tissue map colors are composited after windowing. Coordinates, reported voxel values, measurements and source bytes remain unchanged.

A series with an accepted default window opens at that setting. Auto maps the loader's sampled low and high values to black and white. For an interval from a to b, use width b minus a plus 1 and level (a plus b plus 1) divided by 2. The sample range preset uses the extreme sampled values. Uncalibrated intensities use arbitrary units and can use the 4th to 96th percentile range for higher contrast. File units for spatial spacing do not identify intensity units.

Only the decoder's explicit HU flag enables CT display shortcuts. The values below follow [RadiAnt DICOM Viewer manual, page 57](https://www.radiantviewer.com/dicom-viewer-manual/PDF/radiantmanual469.pdf#page=57). They are adjustable examples for exploration. There is no clinical validation.

| CT preset | Width in HU | Level in HU |
| --- | ---: | ---: |
| Abdomen | 400 | 60 |
| Angio | 600 | 300 |
| Bone | 1500 | 300 |
| Brain | 80 | 40 |
| Chest | 400 | 40 |
| Lungs | 1500 | −400 |

## Interaction and limits

Drag the histogram horizontally to change level and vertically to change width. Sliders and labeled numeric controls support keyboard operation. The plot uses 96 bins with logarithmic heights and up to 65,536 regularly spaced samples. Values far outside the Auto interval accumulate in its outer bins. The sample can miss rare features. The plot is a display aid and must not be interpreted as a quantitative tissue distribution.

The imaging cache key changes with width, level and polarity. Volume identity, slice position, tissue type and opacity remain the caller's responsibility. No imported volume or histogram is persisted. Disposing the viewer aborts listeners and clears window state.

## Verification and rollback

Run `node --test docs/window/window.test.mjs` for eight checks, including DICOM thresholds, invalid pixels, input gestures, cache changes, orientation, the real T1 reference, tissue overlays and synthetic CT and MR series. Run `node docs/window/benchmark.mjs` to compare the original sampled range display with Auto on the bundled reference.

An aligned 8 bit grayscale path builds a 256 entry lookup and writes packed RGBA. The general path covers other storage types, oblique planes and tissue overlays. Three alternating Node runs each used 20 warmups and 100 measured sets of three slices. The median of run medians fell from 0.955 ms to 0.255 ms. These measurements exclude file decoding, scheduling, browser composition, canvas updates and physical device performance. Disable the packed path to use the general sampler without changing display rules.
