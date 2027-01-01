# SOMA body explorer

Accepted on 13 December 2026 for an educational prototype. Track physical device qualification and anatomical review separately.

## ADR 1. Preserve one coordinate system for the body

Use the licensed BodyParts3D reference meshes for rotation, picking, sectioning, isolation and thumbnails. Keep the model in metres with Y up and the front facing positive Z. Translate and scale quantized vertices before combining meshes by system. Keep each source ID range so picking works at either resolution. Four additional search entries group existing geometry into skull, spine, pelvis and rib cage.

There are 1,531 named meshes from 2,180 source elements. Seven systems cover skeletal structures, muscles, organs, arteries, veins, selected neural anatomy and skin. Some anatomy is absent or simplified. The surface labels are navigation aids. Independent anatomical review remains open.

The complete sets occupy 23.88 MB with 4,218,203 triangles or 8.66 MB with 1,230,689 triangles. Use the compact set on narrow screens, small memory devices and software rendering. Request muscle geometry only when needed. Retain a user override for inspection. Switch all binaries, index and source mappings together on rollback.

## ADR 2. Share rendering and selection rules

Use Three.js 0.183.2 and its node materials for WebGPU and WebGL 2. Keep the same orthographic camera and indexed meshes for a Canvas software renderer if neither API initializes. Draw each visible system in a separate depth pass and place the selected structure last so it remains visible through other systems. This prioritizes inspection over physical occlusion. Picking prefers the active system at the pointer. The cutaway discards fragments beyond a plane in body coordinates. A cut reveals open surfaces, without inventing tissue inside hollow meshes.

Render on demand. Reduce software resolution during gestures and restore antialiasing and contact shading at rest. Cap the software buffers at four megapixels and the GPU canvas at six. Use the renderer query option with value cpu for fallback verification or gl to request WebGL 2.

## ADR 3. Keep MRI coordinates separate

Use the MNI ICBM 152 nonlinear 2009a T1 population reference with its matching gray and white matter maps. Open linked axial, coronal and sagittal images with an optional rotatable view of those planes. Keep the 3D body camera and selection when switching views. Neither the reference nor a user volume has a verified alignment to the body.

Decode a single scalar NIfTI 1 file locally. Limit input and expanded size to 128 MiB each. Honor sform before qform and show storage axes for unknown orientation. Never send voxels, headers, filenames or searches to a service. Disable atlas maps for imported data. Closing the studio drops volume references. ADR 8 extends this reader with a limited DICOM profile. Clinical diagnosis and patient registration remain outside scope. To roll back, remove MRI entry points and the MRI module and data.

## ADR 4. Search on device

Use RuVector WASM 0.2.1 with 384 dimensional character features, exact cosine similarity, aliases and lexical ranking. Preserve laterality and prioritize exact names. Character matching helps with spelling. It cannot infer medical meaning. A JavaScript fallback covers WASM initialization failures. Meshoptimizer WASM separately decodes the local GLBs. The static viewer has no inference server, account linking or per query API calls.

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

## ADR 11. Load one workspace at a time

Direct CT and MRI entry defers the 3D runtime, body thumbnails and search module until the atlas opens. The entry inventory estimates 2.37 MB fewer raw asset bytes before compression, excluding common files. This is a source file comparison, not a measurement of network traffic. Closing imaging starts the atlas on demand. An already loaded atlas stays in memory when entering from the body. Read layout dimensions before writing updated pane sizes. Skip hidden images when one plane is expanded.

Read the first 352 NIfTI bytes, validate the dimensions, offsets and limits, and retain only the payload. For gzip, copy the intersection of each chunk and the payload into one destination and consume the entire stream. Truncation, excess size or a bad checksum rejects the import. The application no longer joins all gzip chunks or slices a second full copy. Runtime buffers, headers and renderer memory still contribute to peak use. Input and decoded limits remain 128 MiB each. Oversize studies receive a size notice. Do not truncate a series to fit.

On a synthetic 32 MiB NIfTI test the median raw read dropped from 48.41 to 29.97 ms. Raw p90 increased from 51.14 to 72.84 ms across 12 pairs. The compressed median dropped from 112.66 to 79.20 ms and p90 from 133.47 to 104.71 ms. The bundled T1 median fell from 34.95 to 32.43 ms. Recheck tail latency on physical devices.

## ADR 12. Preserve source data during acceleration

Use a short DICOM prefix read only when metadata and the final pixel payload can be validated against the file length. Otherwise read the complete header as before. Apply typed word decoding only for uniform calibration without padding on a compatible host. Use signed strides only for proven axis permutations. Use one 256 KiB transfer table and retain exact scalar handling for other inputs. Rebuilding the table adds first use cost. The screen can display fewer samples than the source. Measurements and mask export still use native samples.

Traverse maximal connected runs of native voxels with reusable queue blocks. The T1 test needed 16,384 queue bytes in place of 8,000,000. These counts exclude the output mask, object overhead and allocator overhead. A fragmented region can need much more space. Growth stops above two million voxels. For software 3D rendering reject only blocks conservatively outside the view or clipping region. Preserve resolution and original vertex order. All 176 software comparison frames matched every channel in v3 at both mesh qualities combined.

## ADR 13. Link intensity projections to the source

Project over inclusive display slices, excluding invalid, padded and out of bounds samples. For extrema, retain the first coordinate on a tie. An average has no single source and cannot drive navigation. A ray chart shows calibrated values before the display window. Reopen the original plane to measure. Oblique data uses the same nearest voxel grid as the viewer. A projection may hide anatomy, repeat samples and combine unrelated structures. It cannot establish a finding. The displayed grid span is the number of display slices times the displayed step. It is not acquisition slice thickness.

Process rows in batches targeting five milliseconds between yields and cancel stale work. Allow no more than 134,217,728 sample positions per projection. Keep only two work arrays per output plane. Display a completed projection only. Verify extrema, means and navigation with the independent CT and oblique MR references. All 414,531 tested rays across 81 frames met tolerance, including 77,448 empty rays. All 224,722 source jump coordinates matched. The largest absolute mean error was below 2.2 × 10⁻¹¹ in the corresponding source units.

## ADR 14. Keep performance evidence distinct from clinical evidence

The research page compares four automatic or interactive segmentation options. The first proposed evaluation is reader corrected liver volume on complete adult abdominal CT studies. These models have not been integrated or clinically validated here. Before testing, define the reference contours and acceptable volume error, oversize study policy and subgroup analysis. Device speed and numerical agreement on synthetic inputs cannot establish detection sensitivity or clinical accuracy.

The verification page uses fixed synthetic inputs in a dedicated worker. It compares geometry and scaled intensities to SimpleITK and GDCM, windowed bytes to pydicom, and native mask and axial projection depth to NumPy. Downloaded reports include a timestamp, test identifiers, counts and timing only. No clinical studies are opened by the benchmark. Restore the complete v3 release at 10827b8b8604b02038a2c95ad91c0af71c343b8e to roll back. There is no data migration.

## ADR 15. Expose nested anatomy and explain function

Keep the same anatomical frame and expand nine existing selections into independently addressable parts. Preserve saved selection IDs with groups. A group and its children never draw the same triangles twice. The brain contains 93 parts. The Brain tab has 131 selections including the overview, 36 other neural structures and the pituitary. Organs offers 95 parts and eight whole organ selections. Both tabs include the pituitary. The heart has 13 selectable parts, the lungs have five lobes and each eye has six components.

Use a separate rendering pass for the active selection. A highlight can show through surfaces and the marker uses the centre of a bounding box. Neither indicates a clinical location. Deep view makes the outer structures translucent and removes white matter from the context. Keep the original camera and scene available on return. Direct links to Brain, Organs and Functions start with only the neural and organ model files. Automatic Brain detail prefers the full neural geometry unless the browser reports reduced data use or very low memory. The manual Light setting remains available in the atlas.

The 20 guided journeys contain 102 stages at 83 distinct landmarks. Nine cover the brain and senses. Eleven cover other functions, including blood circulation, swallowing, the insulin response and urine production. Readers can jump between stages and open the supporting references. Camera travel between landmarks is a reading aid. The sequence does not trace every axon, vessel or intermediate process. Automatic playback spends about nine seconds at each step under normal frame rates. Readers can pause and inspect the geometry. The six added motions illustrate stomach mixing, esophageal transport, both ureters, bladder filling and emptying, and gallbladder contraction.

This is an educational atlas of a reference body. Some systems are incomplete. The thyroid and spinal cord lack separate meshes. The urinary and reproductive structures reflect the available male reference model. No clinical interpretation, measured brain activity, MRI registration, physiological prediction or diagnostic performance is implied.

## Atlas and function verification

The new atlas passed 136 automated tests, including 35 for learning scenes, sources, motion and integration. The study tests covered 934 selection combinations, both mesh resolutions for all 93 brain picks, 492 poses of the six new motions and exact name retrieval through RuVector WASM. These checks test coverage, consistency and software behaviour. They cannot establish anatomical or clinical accuracy.

Desktop and simulated phone and tablet layouts were inspected in Chromium using the software renderer. The headless WebGPU and WebGL 2 tests separately covered context, region highlights, stomach motion, pixel restoration, clipping and returning to the atlas. Real devices and clinical review remain outside this verification.

## Try a guided function

Select Brain and search for memory. Select Left hippocampus. Rotate the deep view, isolate the structure and restore context. Select Remembering a place. Play the five stages or move forward manually. Then open Organs, choose Stomach, animate mixing, pause and scrub. End motion and return to the 3D Atlas. The same reference anatomy should be available. To roll back, restore the prior static version with its matching viewer and models. No image or saved view transformation is required.

## ADR 16. Align a local illustration to a photograph

The mobile navigation gives the 3D atlas, brain, organs, functions and photo viewer their own destinations. Move secondary actions into Layers and Tools. Let readers change the height of the study sheet while the camera keeps the selected anatomy in the remaining space. Opening the photo route directly avoids loading the 3D and imaging engines.

A camera or selected file supplies a still image. Fit one upright person facing the camera. Decode into an oriented canvas with a maximum edge of 2,048 pixels. Reject unsupported inputs and retain the previous image if replacement fails. A disposable worker runs MoveNet SinglePose Lightning v4 on a 192 × 192 RGB thumbnail using local TensorFlow.js WASM or CPU. Its first SIMD fit requests 5,907,994 bytes of code, weights and related assets. The viewer sends no photo, filename or landmarks to a server. It clears the current image on removal, replacement, page exit or closure. The optional PNG retains the visible person. The user controls that file.

Use externally visible joints to position the six precomputed BodyParts3D projections. A plain background can support a silhouette estimate when the pose engine is unavailable. Fall back to manual placement if the estimate fails. Pinching the picture enlarges the view. In Adjust fit the same gesture resizes and turns the reference. Check the fit before interpreting the illustration. Clothing, cropping, pose, mirroring and body proportions can cause large errors.

All 28 label placements derive from the same atlas geometry. Selecting a label opens a separate reference tab with only a fixed structure name. Neither the overlays nor the labels measure the person's internal anatomy. They supply no medical findings. Keep MRI and CT independent of the photo. The example uses a generated person. BodyParts3D adaptations retain the Database Center for Life Science credit and CC BY 4.0 license. Keep the MoveNet and TensorFlow notices with the viewer.

## Photo and mobile verification

Both standard and full geometry runs passed the same 161 tests, including 25 checks for photo decoding, pose fitting, geometry, gestures and catalog links. Checksums matched all eight pose distribution files. A Chromium preview covered desktop and phone layouts at 390 × 844 and 320 × 568 CSS pixels. A browser file selection fitted the demonstration person. A cropped input opened manual fit. A damaged file left the previous image in place. Removing that image restored the example. The pelvis link opened the corresponding 3D model. These checks do not establish performance or accuracy across people. Physical camera capture and HEIC compatibility still require device testing.

## Try Photo

Choose Photo and try the example first. Select Bones, tap 3D, then open Pelvis. Return to Photo, choose a picture you have permission to edit and check the position of shoulders and feet. Tap the eye to compare. Use Adjust fit to position an upper body or head crop. Save a PNG only if you want a copy. Remove the photograph and verify the example returns.

For rollback, restore the complete previous site version at e85437f097ab0698dd6078910dcc092e3cb1e1ba including the matching launch script, navigation and study styles.

## ADR 17. Separate observed, estimated and reference geometry

Keep five model workflows distinct. The mirror presents an estimated body surface and a fitted illustration. The imaging studio presents segmented voxels linked to a source grid. An externally computed result remains identified as imported. No path establishes a diagnosis. The same origin viewer passes the current photo or a bounded sample of label boundaries directly to an embedded 3D view. The handoff uses no data in a URL, no upload and no persistent study store. Saved JSON can be identifying. Closing the embedded view returns to the original image.

InstantHMR runs locally. MoveNet checks the standing pose before SOMA requests the two commercial fit2 and MHR model files. ONNX Runtime Web executes the verified graphs in a disposable worker. These files total 95,927,585 bytes before compression. The ONNX runtime and pose check add about 21 MB. The example opens with a prepared mesh and no reconstruction download. An estimate has 70 landmarks, 18,439 vertices and 36,874 triangular faces. Scale and depth are uncalibrated. See the included Naturalpad, SAM and runtime notices.

The live mirror runs MoveNet on webcam or video frames, with 17 landmarks and no more than one inference in flight. It fits an illustrated BodyParts3D atlas to the visible pose. The full InstantHMR path runs only on a selected still or a captured frame. Both paths share a 15 transform reference rig. Two matrix influences per atlas vertex let WebGPU and WebGL 2 consume a 960 byte pose update. Software rendering has a packed array fallback. Disable the overlay on tracking loss. Occlusions, mirrored photographs and large pose changes can produce incorrect fits. A pose score is not a probability of accurate organ placement.

SAM 3D Body accepts an external fit from the supplied CUDA adapter. Meta approval is required for the ViT H or DINOv3 checkpoints. Only the interface, synthetic fixture export and actual SOMA importer were tested. No SAM 3D Body checkpoint ran in this release.

FASCIA accepts an external set of posed meshes and supports a candidate research input export containing 36 values plus the original MHR parameters. No public checkpoint was identified for this release. The ordering and normalization still require confirmation against the research implementation. SOMA's independent reference deformation is an illustration.

DeformingPointTransformer accepts an authorized external checkpoint, template and registered input via an offline adapter. The official architecture executed on CPU with random parameters for interface verification. We found no trained weights and paired template in the public release. The viewer also imports ordinary XYZ and PLY surfaces. Its example uses 57,344 points from BodyParts3D, including 16,384 on the surface. It contains no predictions.

TotalSegmentator 2.18.0 ran on a CPU for an artificial CT and the MNI152 average brain MRI. Original scan and multilabel NIfTI imports check geometry and label tables before display. Each segment links to source voxels. The new 3D preview shows at most 96,000 boundary voxels in a left, superior, anterior coordinate frame. Read volumes on the original grid. Human review of the source is essential. The synthetic CT used smaller 64 cubed tiles for memory reasons. It produced 43 labels against 30 reference classes, including 26 extra and 13 missed classes. These artificial examples test software behavior and cannot estimate patient accuracy.

## Mirror verification and rollback

The standard and full runs each passed the same 201 JavaScript tests. Thirteen Python tests and 24 file checksums passed. Thirty six rendering readbacks passed across Dawn software Vulkan and ANGLE WebGL 2. These cover seven presets, rotation, clipping, mesh selection, pose changes, exact restoration and clearing on tracking loss. Chromium preview tests exercised 390 × 844 and 320 × 568 layouts. Two browser reconstructions of the same generated person completed in 6.5 and 6.3 seconds on the test host, including pose checks. The sample has no physical ground truth. Physical iPhone camera behavior, memory pressure, battery use, speed and accuracy remain unverified.

Reproduce by opening Body Mirror, selecting Live mirror, trying the example and choosing Freeze to 3D. Build the body and toggle the landmark display. Open Scans and compare the model output to the generated labels. Inspect the labels in 3D and return to the original slices. For rollback restore the complete SOMA 6 source and static archive at 87deb54cde56b827eb1d0551f6f160d08112ab86.

## Prior imaging release verification

The previous test suite passed 101 cases plus 10 repeat cases at full mesh resolution. Offscreen WebGPU through Dawn and Mesa and WebGL 2 through ANGLE passed at both mesh resolutions. These software drivers do not measure physical GPUs.

The paired v3 and v4 benchmarks in Node 24.24 measured a CT import median of 214.57 and 49.51 ms and an MR import median of 211.36 and 30.17 ms on 512 × 512 × 64 synthetic stacks. Three CT planes took 10.048 and 1.126 ms, oblique MR took 8.401 and 3.174 ms and segmentation of the 5,785 voxel CT insert took 0.3888 and 0.0743 ms. Full detail lung views in the CPU fallback took 141.47 and 93.36 ms. Measurements exclude browser presentation.

The longer NIfTI follow up used 40 pairs. Uncompressed median and p90 went from 49.01 and 56.95 ms to 29.31 and 46.95 ms. Compressed median and p90 went from 109.20 and 124.43 ms to 84.30 and 99.64 ms. The initial tail regression did not recur. Host load and garbage collection remain possible sources of variation.

In two local browser runs, the synthetic CT three plane timing test reported medians of 1.20 and 1.25 ms and p95 values of 1.60 and 1.40 ms. The reference checks passed in both. A simulated 390 × 844 MRI view jumped to slice 99. A 900 × 768 CT view opened the earliest maximum in the left insert at slice 6 and reconstructed the expected 5,785 voxel region. Desktop controls included sagittal minimum and mean projections, direct atlas entry and deferred atlas entry. Physical phone, workstation and patient testing remain open.

## Earlier motion verification and rollback

All 30 automated cases passed across MRI, search, body measurements and motion. Ten measurement and motion cases also passed on full geometry. Every tour target resolved. The three animated meshes returned to their exact original positions and normals. WebGPU and WebGL 2 software drivers drew different heart frames during contraction and restored the original image with zero differing bytes at both mesh qualities. The CPU renderer retained about 43.5% image coverage in the lung closeup across three styles and three resolution settings.

Browser checks covered a 1,363 × 936 desktop, a 900 × 768 tablet layout and a 390 × 844 phone layout. The X ray tour was retested with and without a cutaway. An exit at 69.5% depth restored 69.5%. Physical device latency, peak memory, touch behavior and clinical accuracy remain unverified.

To roll back, restore the previous static release as a unit. It ignores the new local saved views. No volume conversion, account migration or remote deletion is needed.

## Baseline verification

The model pipeline reproduced all 13 binary meshes and the index byte for byte. Eleven MRI and four search tests passed. The atlas catalog returned all 14 expected first results in the exact name check. One Node 24 run over 1,380 entries measured 0.77 ms median and 1.45 ms p95 for 280 timed queries. Direct MRI sampling reduced median work for three aligned planes from 2.93 ms to 1.13 ms across paired Node runs. These timings exclude browser display.

WebGPU via Dawn and WebGL 2 via ANGLE passed compact and full mesh readback tests using software drivers. The midpoint sagittal section retained about 50% of drawn pixels in all four tests. CPU tests covered rotation, picking, whole groups, hiding systems, and checking that the cut side swaps when viewed from behind. Desktop browser QA used the CPU fallback. Additional 390 × 844 and 900 × 768 viewports checked responsive layouts. Physical GPU speed, touch hardware, peak phone memory and clinical accuracy remain unverified.

## Acceptance test

Select Heart and isolate it. Rotate the mesh and move the sagittal cutaway across it. Restore the body. Find Left kidney and confirm its highlighted location on the subject's left. Open Brain and use Brain MRI. Move one crosshair and check the other views, enable a tissue map, and switch to 3D slices. Close MRI and confirm that the previous body selection remains intact.

Choose X ray and start a cutaway sweep. Pause it, note the depth and open Inside the chest. Visit Right lung, pause and rotate. Exit and check that the depth and style return. Choose Heart and animate it. Scrub the cycle, then start a model measurement and check that the static heart returns. In Imaging Studio, play axial slices and select the ruler. Playback should stop. Set two points and move to a different axial slice to clear them.
