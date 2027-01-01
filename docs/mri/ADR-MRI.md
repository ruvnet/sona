# ADR MRI 01. Keep the MRI workspace independent from body coordinates

Accepted for the educational explorer.

## Context

A body mesh and an imported MRI have unrelated frames of reference. A valid transformation between them would require registration and independent evaluation. An overlay inferred from screen position could suggest false anatomical correspondence.

## Decision

Open a separate viewer with linked axial, coronal and sagittal planes. The 3D locator renders those same sections at their current physical positions, with a common scale constrained by the diagonal of the volume. Clicking its title enlarges it while retaining all three slice controls. Its texture updates only after a slice changes. No extra WebGL context is needed. These are intersecting planes. No surface is inferred from the MRI.

The default sample is the McGill ICBM 152 nonlinear 2009a T1 population reference as packaged by Nilearn 0.14.1. A user can enable either the corresponding gray or white matter map. Each map is fetched only when selected, and shape, spacing, origin and direction must match the supplied T1. Color strength follows map intensity. Loading an external volume disables these overlays.

## Sources and reproducibility

The [McGill atlas](https://www.bic.mni.mcgill.ca/ServicesAtlases/ICBM152NLin2009) provides descriptions, references and license terms. Copyright (C) 1993–2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University. See [distributed credits](../../dist/mri/credit.txt). The three unchanged gzip streams are copied from the [Nilearn wheel](https://pypi.org/project/nilearn/0.14.1/) whose SHA256 is `725206484e9fb3f6691f9c2d20204a068759d5072f12055324702ee0cb2bbe8a`. The tests pin each file checksum. Nilearn's documentation and filenames differ on symmetry, so the UI deliberately identifies the atlas without that qualifier.

## Data controls

Read a single scalar NIfTI 1 file through the browser File API. No filename, header text or extension data is displayed or stored. Never send imported data over the network. File bytes and expanded bytes each have a 128 MiB limit. Each axis must contain 2 through 1024 samples. Gzip requires a browser with DecompressionStream. Memory peaks can exceed twice the file size when reading a large compressed input. Prefer smaller files on constrained phones. Close the studio to release viewer references.

Follow [NiBabel's spatial transform precedence](https://nipy.org/nibabel/nifti_images.html) for sform and qform. If neither is present, label storage axes I, J and K instead of assuming anatomy. Orthogonal display of oblique inputs uses nearest neighbor resampling into RAS coordinates. The display grid is limited to 1024 samples on each axis. Values reflect slope and intercept. Intensity display starts at approximate 0.1 and 99.9 percentiles. ADR 8 adds a limited DICOM reader. Dynamic studies, diagnostic interpretation and registration remain outside scope.

## Tests and benchmark

Run from the project root with Node 24.

```sh
node --test docs/mri/volume.test.mjs
node docs/mri/benchmark.mjs
```

The 11 tests cover byte order, gzip, scaling, orientation, coordinate mapping, unsupported inputs, sample integrity, linked texture geometry and equivalence of the optimized path. A browser check should also open MRI Studio, select the gray matter layer, switch to 3D slices, expand the locator, rotate it and verify that each slider moves its plane. Confirm that a local volume clears tissue controls and an invalid import leaves the previous volume usable.

In three paired runs on the development machine with Node 24.24.0, the median of run medians for resampling the three sample planes fell from 2.93 ms to 1.13 ms using direct offsets on aligned grids. Each run had 20 warmup and 100 timed pairs, alternating order. The general affine sampler handles all other orientations. Timings exclude canvas upload, layout, user interaction, network transfer and GPU work. They do not establish a browser frame rate.

## Rollback

Disable the studio entry point and omit its lazy module and sample directory. To roll back only the sampling optimization, force the parsed strides to null and rerun the equivalence check after adjusting the assertion that the fast path is available.

# ADR MRI 02. Spatial playback, local ruler and 3D visibility

Accepted for the educational viewer on 13 December 2026.

## Decision

Traverse the existing scalar volume on the chosen plane. Start paused. Advance by one grid position per tick, reverse at each end, and expose 2, 4, 8, 12, 16 and 24 frames per second as target rates. When rendering falls behind, allow the display rate to drop to preserve each sample. The linked planes, 3D locator and coordinate readout use the same integer position. Manual scrubbing, measuring, changing volumes, leaving the tab and closing the viewer interrupt playback. No physiological motion is inferred.

Compute a straight line distance in one displayed plane. A tap snaps to a displayed sample centre. Reject positions outside the sampled volume and nonfinite voxels. Use the Euclidean distance between endpoints after multiplying each axis by its own display spacing and converting metres or micrometres to millimetres. On oblique inputs the display grid is resampled, so distances are approximate. The ruler clears on a change to its slice. The controls and line are local and transient.

A user volume must declare recognized spatial units for the ruler. The supplied MNI reference has a blank units field. Use millimetres for this known 1 mm reference only. The viewer distinguishes this case by the built in sample loading path. Uploaded files never inherit that assumption, even if they share the same dimensions. A plausible but incorrect transform or spacing in an uploaded file can still produce an incorrect distance. This is an educational tool without clinical calibration.

For the reference 3D locator only, make exact zero samples transparent to expose the intersections. Read the raw T1 values before windowing or tissue overlays. Neither the source voxels nor the 2D views are modified. Keep uploaded volumes opaque because a zero value may encode valid information.

## Verification

Run `node --test docs/mri/*.test.mjs` from the checkout. The suite includes the 11 initial cases plus 5 playback, measurement and texture cases. The playback tests exercise endpoint reversals, slow clocks, speed changes, duplicate starts and cancellation. Ruler cases verify anisotropic measurements on all three planes, spatial units, unknown units, viewport alignment and invalid endpoints. The locator case checks the 3D mask in every plane across brightness and contrast changes using the bundled atlas.

In the viewer choose a playback plane and enable 3D slices. Start playback and confirm that only the chosen depth index advances and its plane moves through the other two. Scrub to stop. Measure two points on a plane. Switch to a different slice in that plane and check that no stale measurement remains. Close and reopen the viewer to confirm it opens paused.

## Rollback

Restore the previous versions of the MRI viewer, locator and stylesheet together and remove the transport and motion modules. There are no data migrations or persisted measurements.

## ADR 18. Keep the primary slice visible during phone inspection

For viewports up to 660 CSS pixels wide and at least 500 high, use the bottom controls to switch between linked views, display adjustment, measurement, labels when available and study details. Short landscape windows retain the scrolling layout. Active tools use the existing slice renderer, units, transform and measurement record. Leaving measurement mode cancels unfinished gestures. Changing studies clears the ledger. The displayed zoom is relative to the fitted image. The interface remains for research.

Acceptance checks in Chromium used the synthetic CT at 390 × 844 and the average brain at 320 × 568. Check the label browser for 43 entries, open the window preset selector, and confirm ruler endpoints create a row on the same slice. Return to Views to recover linked planes. No physical device or clinical evaluation. Rollback by restoring the Imaging Studio module at 159e7c354db1d65ab07b45a6f53bafba5674855a and removing phone.css.
