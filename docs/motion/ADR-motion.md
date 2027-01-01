## ADR 5. Shade the same meshes in three styles

Atlas, Natural and X ray share the geometry, camera, clipping plane and selection. A directional key light and a second light along the edge reveal depth. Local curvature darkens creases. Correcting normals on thin surfaces reduces shading artifacts around the skull. The X ray preset changes color and opacity. It does not contain radiographic data.

The software renderer caps gesture frames at 360,000 pixels, continuous motion at 1.15 million and still frames at 4 million. It keeps the previous bitmap until it can present the next frame. Large CSS shadows are reserved for the GPU path. This fixed a blank paused view observed during a change of resolution. In one Node run at 1,400 × 1,000 with the compact body, median drawing times were 60.9 ms for gestures, 101.2 ms during playback and 175.8 ms at rest. These figures exclude browser presentation and do not predict GPU performance.

## ADR 6. Animate an isolated illustration and keep the source intact

Three tours visit 14 structures using their model bounds. The camera follows the shortest turn, eases into each stop and pulls back during long jumps. A tour pauses on manual input. Exit restores the previous view including the section plane. Explore here keeps the current selection. Reduced motion disables the opening flight, camera interpolation and automatic tour start.

Heartbeat and breathing use an isolated copy of the selected mesh. For every phase, recalculate positions and normals from the original buffers. Ending the animation restores those buffers exactly. The cycles illustrate movement. They do not simulate blood flow, ventilation, tissue mechanics or any measured physiology.

Saved views keep up to 12 sets of atlas controls in local browser storage. Store only the selected structure, camera, layer settings, label visibility, style, isolation and clipping state. Exclude imported scans, voxel values, filenames, ruler points and animation data.

## ADR 7. Keep measurement and playback in the appropriate space

The body ruler measures straight line distance between two ray intersections on the active system or isolated mesh. Starting a measurement stops organ motion. The two points remain attached to the model when the camera rotates. Clear a measurement when a cut removes either point or a replacement mesh invalidates the selection.

MRI playback traverses spatial slices, with a target of 2 to 24 slices per second. The linked planes and 3D locator follow the selected index. Stop on manual scrubbing, measurement, volume replacement, tab hiding or exit. The MRI ruler measures within one displayed plane using the volume spacing. Disable distances when imported spatial units are unknown. Only the bundled reference uses a known 1 mm spacing in the absence of declared units. An incorrect input transform can distort results. All measurements are approximate and educational.

## Motion verification and rollback

All 30 automated cases passed across MRI, search, body measurements and motion. Ten measurement and motion cases also passed on full geometry. Every tour target resolved. The three animated meshes returned to their exact original positions and normals. WebGPU and WebGL 2 software drivers drew different heart frames during contraction and restored the original image with zero differing bytes at both mesh qualities. The CPU renderer retained about 43.5% image coverage in the lung closeup across three styles and three resolution settings.

Browser checks covered a 1,363 × 936 desktop, a 900 × 768 tablet layout and a 390 × 844 phone layout. The X ray tour was retested with and without a cutaway. An exit at 69.5% depth restored 69.5%. Physical device latency, peak memory, touch behavior and clinical accuracy remain unverified.

To roll back, restore the previous static release as a unit. It ignores the new local saved views. No volume conversion, account migration or remote deletion is needed.
