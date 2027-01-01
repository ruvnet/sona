# Live pose tracking

The photo and live views share one MoveNet SinglePose Lightning v4 graph, a TensorFlow.js classic worker and local WASM binaries. The live view reuses its graph while the current source is active. The single photo workflow still disposes the model immediately. See [source, licenses and rebuild](../photo/suggest.md) and [distribution notice](../../dist/photo/pose/NOTICE.txt).

## Contract

`await createTracker(videoOrCanvas, {onPose, onError, fps: 30})` from `dist/mirror/tracker/index.js` returns a controller with `stop()`. This call schedules loading and allows the owner to stop it immediately. The first pose arrives after graph initialization and a valid frame. The video must already be playing. The owner must stop its MediaStream tracks and clear its own canvas when closing, replacing the source, leaving the page or handling a tracker error.

Each result contains the following values.

| Field | Meaning |
| --- | --- |
| points | 17 COCO landmarks in model order, each [x, y, score], normalized to unmirrored source dimensions |
| filtered | Same order with adaptive smoothing. A confidence score always belongs to the current input |
| anchors | Screen ordered pairs and four approximate atlas controls in source pixels. Null hides the overlay on tracking loss |
| width, height | Unmirrored source size captured for this result |
| partial | Placement uses only part of the person, such as a torso crop |
| visible | Number of observed landmarks with a model score of at least 0.32 |
| score | Sum of scores for those landmarks divided by 17. A coverage heuristic without probability calibration |
| ms | Elapsed time from thumbnail creation to the filtered result. It excludes graph startup, camera exposure and display |
| backend | wasm or cpu |

Do not mirror the input before inference. A mirrored preview should reflect the underlying picture and the drawing layer together. Do not pass normalized keypoints directly to a view measured in CSS pixels. First account for fit, crop, device scaling and visual mirroring.

## Performance and privacy

Only one inference can be active at a time. A canvas is sampled on animation frames subject to a rate cap. Video skips repeated media timestamps. Hidden documents stop sampling. A frame fits into a 192 × 192 square with black padding. The only payload to the inference worker is a 110,592 byte transferable RGB buffer. After inference the worker clears and returns that buffer for reuse. The worker never receives the original file, a media handle or a file name. The controller terminates it and clears the private thumbnail on stop, error or page exit. The worker has a 20 second initialization deadline and a 5 second inference deadline.

The model assumes one person. The placement gate requires visible shoulders in frontal order with a plausible face or hips. A partially visible person may still get a reference pose. It cannot identify people or establish correct placement of internal anatomy. Severe rotation, crossed limbs, crowds and loose clothing can misalign the illustration. The underlying photo warp deliberately rejects joint offsets that would fold its surface. Raw and smoothed joint coordinates are kept independently for displaying bent or crossed limbs.

## Reproduction

Run these commands from the site root with Node 24.

```sh
sha256sum -c docs/photo/suggest-build/checksums.sha256
node --test docs/tracker/stream.test.mjs docs/photo/suggest.test.mjs
node docs/tracker/bench.mjs
```

Eight streaming checks and five existing photo checks passed. The streaming test uses the shipped graph, weight file and WASM with a thumbnail of the generated example. It resamples that thumbnail into two upper body crops, checks that a blank frame removes the fit and that reacquisition resets the filter. The controlled source tests substitute a canvas and video clock to test scheduling and cancellation.

One run on Node 24.24.0, AMD EPYC 9V74, using local files and one WASM worker recorded 337.49 ms for initialization and 108.06 ms for the first inference. Over 120 subsequent transfers of the same RGB fixture, median latency was 25.06 ms and p95 was 39.21 ms. This loop includes worker messaging and filtering. It excludes network, device camera, thumbnail extraction, display, browser animation pacing and GPU rendering. No iPhone speed or accuracy claim follows from these results.

On a physical phone, grant camera permission to the active view, face the camera, extend an arm, crop to the chest, leave the frame, then return. Verify the reference disappears during loss, follows the next visible pose and stops accessing the camera when the view closes.
