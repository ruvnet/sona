# Local photo reconstruction

Use a clear, fully clothed front view of one person you have permission to photograph. Include the head and feet. Keep the arms slightly away from the torso. The body should fill the image vertically. The example uses the AI generated SOMA reference person.

## Browser

Open Body Mirror and choose Photo to 3D. The first run loads 95,927,585 bytes of models and a 14,927,315 byte ONNX Runtime Web distribution, before HTTP compression. The prepared example opens without those downloads. The worker takes two small crops and verifies both graph hashes before using the corresponding graphs. It never receives the original filename or EXIF metadata. Processing runs locally and the worker terminates when the request finishes, is cancelled or times out. Downloaded body JSON contains estimated personal geometry. Treat saved copies as private.

## Local computer

Extract the package, change into its root directory and use Node 24, Python 3.12 and Pillow. See the [SAM license](../../dist/mirror/instant/SAM.txt) and [model notes](https://huggingface.co/momolesang/InstantHMR) before use. The first two commands need internet access. The downloader fetches only the model files and license, verifies their digests and never asks for an image.

```sh
python3 -m pip install Pillow
python3 scripts/instant/models.py weights
node scripts/instant/fit.mjs photo.jpg weights body.json
```

Open Body Mirror, choose Import, then select body.json. Use a new output filename for each run. The CLI accepts JPEG, PNG and WebP up to 25 MiB, 50 million pixels and 12,000 pixels per edge. It orients the image, fits it within 2048 × 2048 pixels and uses the entire image as a person box. For an off center person supply a tight rectangle in oriented, resized pixel coordinates after the output filename. For example, `100 30 850 1450` means left, top, right and bottom. Set the PYTHON environment variable if the Python interpreter with Pillow has a different executable name.

The CLI assumes the rectangle contains a single person. It does not check for a person before fitting. Even an empty scene can produce a plausible body. Reject an incorrect result. Check the landmarks, both sides and the rotation against the source image. Loose clothing, partial views, background clutter and atypical poses can degrade the fit. The focal length and scale are estimates.

## Model and coordinates

SOMA uses [InstantHMR](https://github.com/Naturalpad-studio/InstantHMR) by Naturalpad Studio and the InstantHMR authors. The models use Meta SAM 3D Body materials and [Momentum Human Rig](https://github.com/facebookresearch/MHR). Only the `medium-commercial` two crop fit and shared body decoder are enabled. The separate research checkpoints have additional usage restrictions. See [SAM terms](../../dist/mirror/instant/SAM.txt), [Apache terms and credits](../../dist/mirror/instant/Apache.txt) and the [pinned model distribution](https://huggingface.co/momolesang/InstantHMR/tree/fcde80ffe1181c946ef99251484c80083e8faede). The shipped binary chunks preserve the original bytes when concatenated in order.

The runtime estimates a body pose, shape, image landmarks and camera translation from two 288 × 288 RGB crops. The decoder produces an external surface with 18,439 vertices and 36,874 triangular faces. The browser uses the published `mesh_faces` metadata for topology. Each face stores three zero based indices. The `soma.body.v1` record includes 70 MHR names, 70 image points in pixels relative to the upper left, corresponding local joints and vertices in metres with X right, Y up and Z toward the camera. Add `cameraTranslation` to a local 3D point before projection with `focalPx`. The record also carries the native arrays of 204 MHR parameters and 45 shape coefficients.

A single photograph cannot establish individual organ boundaries, pathology or medical dimensions. The displayed inner structures are a separate reference atlas. Recording an apparent surface or an inferred landmark is not a diagnosis.

## Rebuild and acceptance

The runtime files are unmodified assets from [ONNX Runtime Web](https://www.npmjs.com/package/onnxruntime-web/v/1.31.1) 1.31.1, Copyright Microsoft Corporation. The files `ort.js` and `loader.js` are the upstream files `dist/ort.wasm.min.mjs` and `dist/ort-wasm-simd-threaded.mjs` with new filenames. The Wasm asset retains its original name. Keep [MIT terms](../../dist/mirror/instant/MIT.txt) and [third party notices](../../dist/mirror/instant/ThirdPartyNotices.txt) with distributions. Verify the release files from the package root using `sha256sum -c docs/instant/checksums.sha256`.

Use the following checks in the full source checkout. A reduced handoff package can omit the browser staging assets, sample photo and tests.

```sh
python3 scripts/weights.py weights
node --test docs/instant/instant.test.mjs
node scripts/instant/fit.mjs dist/photo/example.webp weights reproduction.json
python3 -m pip install numpy onnxruntime
python3 docs/instant/crosscheck.py weights
```

On Node 24.24, the CLI reproduced the 1,222,399 byte example exactly. The worker test used the smaller 128 × 192 crop of the reference fixture. It loaded all nine model blocks using a local file harness, rejected network fetches inside inference, recovered the mesh and validated the atlas import. A separate CPU check used Python 3.12, Pillow 13.0.0, NumPy 2.3.5 and ONNX Runtime 1.32.0 with an independent resampler. Topology matched exactly. Mean discrepancies between the two computations for the single example were 0.205 pixels for image landmarks, 1.06 mm for joint coordinates and 0.80 mm for surface vertices. These values measure agreement between software implementations. They supply no estimate of anatomical accuracy, generalization across people or physical phone performance.
