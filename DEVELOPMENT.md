# SOMA development notes

Serve dist as the web root on HTTPS or localhost. No application build, third party asset server or API key is needed. Run `python3 scripts/prepare.py` to restore the bundled runtime. Only the static directory is deployed.

Read docs/ADR-SOMA.md, docs/models, docs/gpu, docs/cpu, docs/mri and docs/search for the design and tests. Retain dist/models/CREDITS.txt, dist/models/sources.json, dist/mri/credit.txt and all vendor notices in distributions. The anatomy is an educational reference. The images are independent population averages. There is no clinical registration.

## SOMA 7

Open mirror.html for the fitted body. Use #live, #points, #build or #import on that page for the four starting views. Open /#segments for label review. A detailed [guide to the five adapter workflows](docs/mirror/START.md) and [render verification](docs/mirror/gpu.md) accompany ADR 17. Each third party asset remains subject to its original terms. The site bundles the commercial training variant of InstantHMR fit2 and the MHR body model in verified chunks. See dist/mirror/instant/SAM.txt. Rebuild with python scripts/weights.py WEIGHTS_DIRECTORY and run python scripts/architecture.py and python scripts/adapters.py when packaging a release. No external models are needed to serve the committed static site.

## SOMA 6 on phones and desktop

Open `/#photo` for the local photograph viewer. The example person was generated for this release. Use Choose photo or Camera with permission and a clear front view. Tap 3D to visit a matching atlas structure, or Adjust fit to place a reference on a cropped picture. A saved PNG includes the person. An illustration cannot reveal personal anatomy or diagnose a condition.

See [mobile controls](docs/learn/mobile.md), [file handling](docs/photo/decode.md), [pose model and rebuild](docs/photo/suggest.md), [projection](docs/photo/renders.md) and [alignment](docs/photo/warp.md). Preserve all distribution notices in dist/photo/pose. Verify the model bundle using `sha256sum -c docs/photo/suggest-build/checksums.sha256`. The synthetic test thumbnail is unrelated to any user file.

## Nested anatomy and functions

Open `/#brain`, `/#organs`, `/#functions/vision` or `/#functions/memory`. The study browser filters names, roles and details locally. Tap its title to open the list on smaller screens. In Functions, use the arrow keys to move by stage or the playback controls to follow the sequence. The full body search still uses RuVector WASM. The imaging viewer remains independent.

See [model provenance](docs/models/ADR-models.md), [brain cards](docs/learn/neuro.md), [organ cards](docs/learn/organs.md), [guided functions](docs/learn/paths.md), [motions](docs/learn/cycles.md), [rendering](docs/learn/scene.md) and [regression evidence](docs/gpu/verification-v5.md). After changing groups, regenerate the browser mirror in dist/learn/groups.js from dist/models/groups.json using the small script below. The integration test checks equality.

```sh
python scripts/groups.py
node --test $(find docs -name '*.test.mjs' | grep -vE '/(interop|projectqa)/' | sort)
```

## Checks

Use Node 24. See the model and GPU readmes for optional additional dependencies.

```sh
node --test docs/mri/*.test.mjs docs/search/*.test.mjs docs/motion/*.test.mjs docs/measure/*.test.mjs docs/window/*.test.mjs docs/dicom/*.test.mjs docs/region/*.test.mjs docs/review/*.test.mjs
SOMA_FULL=1 node --test docs/motion/*.test.mjs docs/measure/*.test.mjs
node docs/search/catalog.mjs
node docs/cpu/test.mjs
node docs/cpu/engine.mjs
node docs/cpu/engine.mjs --full
node docs/mri/benchmark.mjs
node docs/search/benchmark.mjs
```

Runtime assets include Three.js 0.183.2, Meshoptimizer, RuVector WASM 0.2.1, Lucide 1.91.0, Space Grotesk, Inter and IBM Plex Mono. The icons script can be run with Lucide installed to regenerate dist/icons.js. Use scripts/architecture.py after changing decisions.

Regenerate the tour and style illustrations with `node docs/motion/illustrations.mjs`. The images use the same full meshes as the viewer. The motion decisions in docs/motion/ADR-motion.md are also included in the combined architecture document.

## Imaging Studio

Use /#imaging to open the MNI brain or /#phantom to check the synthetic CT directly. Use deidentified research data only. The strict reader profile and supported platforms are described in docs/dicom/ADR-DICOM.md. The synthetic evidence does not support patient care.

See docs/review/ADR-review.md and docs/interop/README.md. Generate the independent CT using docs/interop/generate.py and run node docs/interop/dicom.test.mjs. The bundled study is packed with python docs/review/pack.py from /tmp/soma-ct/valid. The packer only accepts the pinned synthetic bytes. To check the downloaded bright sphere mask, run python docs/review/mask-qa.py SOMA-mask.nii /tmp/soma-ct/reference.i16 in an environment containing NumPy and SimpleITK. No test files from user scans belong in this repository.

## SOMA 4

Use /research.html for the synthetic browser benchmark and model research. Test the projection from /#phantom. Choose Projection, then All slices. Tap the center of the bright left sphere and open source slice 6. Check for 2,976 HU. Under 3D segmentation choose Use exact seed value and Segment. Expect 5,785 voxels and approximately 20,563.9 cubic millimetres. The earliest tie occurs at slice 6 near the sphere center. Off center points may resolve to other slices.

The differential tests now use docs/baseline. Run in Bash with Node 24. For the two independent projection checks, use the synthetic studies and environment described in docs/projectqa/README.md.

```sh
node --test docs/{measure,mri,search,motion,dicom,window,region,review,slices,grow,decode,raster,projection,performance}/*.test.mjs
SOMA_FULL=1 node --test docs/{measure,motion}/*.test.mjs
node docs/performance/entry.mjs
node docs/performance/nifti.mjs --long
node docs/decode/benchmark.mjs
node docs/slices/bench.mjs
node docs/grow/benchmark.mjs
node docs/raster/compare.mjs
node docs/raster/compare.mjs --full
node docs/projectqa/projection.test.mjs /tmp/soma-ct
node docs/projectqa/projection.test.mjs /tmp/soma-mr
python scripts/research.py
python scripts/architecture.py
```

Keep docs/performance/ADR.md synchronized with the imaging decisions in docs/ADR-SOMA.md. The browser verification uses SHA256 of the independent CT reference.u8 file and NumPy masks (reference.i16 reshaped to 21,128,112, equality with 2976 as bytes, and argmax along axis zero as little endian signed 16 bit integers). No user input is required.

## Study lab

Open /#lab or use Lab in Imaging Studio. See [ADR 19](docs/lab/ADR-19.md) for the RVF index, session format, RuField replay, device motion and verification.

## Volume viewer

Use /#volume or /#volumeCT to open the new study preview. See [ADR 21](docs/volume/ADR-21.md) for the renderer, source navigation, validation and limitations.

## SOMA 12  |  Oblique slices

Open [MRI](https://soma-ruv-atlas.ruv.chatgpt.site/#oblique) or [synthetic CT](https://soma-ruv-atlas.ruv.chatgpt.site/#obliqueCT). Drag to rotate the slice, tap to sample, then choose Set pivot to rotate around that point. Play sweep moves through parallel slices. Open slice takes you to the nearest point in the source viewer. See [ADR 22](docs/volume/ADR-22.md) for sampling and validation limits.

## SOMA 13 | Signals

Open [Field](https://soma-ruv-atlas.ruv.chatgpt.site/#signals). Select phone motion, camera brightness, a Bluetooth heart monitor or a USB CSI receiver. Choose CSI settings before connecting a receiver. Each line must contain timestamp in seconds and subcarriers as a numeric amplitude array. File replay is unverified. See [ADR 23](docs/lab/ADR-23.md) for validation limits.
