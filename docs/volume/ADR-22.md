# ADR 22  |  Oblique MRI and CT navigation

## Decision

Use a physical plane through a selected voxel. Use voxel spacing to preserve proportions. Compute intersections with all three reference planes and keep the pivot fixed during rotation. Respect the loaded orientation and retain grid coordinates when anatomy axes are unknown.

Sample the original volume directly. Trilinear interpolation estimates intensities between samples. Use nearest neighbour sampling for categorical labels. Reject invalid padding. Keep source intensity separate from the displayed estimate. Opening the original slice snaps to the nearest viewer grid point. The reduced 3D preview provides navigation only.

## Verification

Run `node --test docs/volume/plane.test.mjs` to check basis geometry, intersections, interpolation and source lookup. The full suite passed 219 tests. Desktop Chromium retained slice 108 and intensity 124 through rotation into the initial tilted view. Chromium phone layouts at 390 × 844 and 320 × 568 covered MRI and synthetic CT. The selected MRI estimate of 215.29 opened slice 98 at source intensity 215.

These checks establish software consistency only. Physical phone testing and independent clinical validation remain outstanding. Use for research and education only.

## Rollback

Redeploy SOMA 11 at `9f5fd3bdd9bcca1735aad85d9f40de936ee44513`. No scan migration is required.
