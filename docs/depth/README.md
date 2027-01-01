# Local surface and DeformingPointTransformer workflow

SOMA reads XYZ, PLY and grouped 3D points in the browser. The installed example is a BodyParts3D reference with 16,384 front surface samples and 2,048 points for each of 20 internal structures. The atlas supplies every position. No predictions are included. The source and groups travel together when the example is exported.

## Research status

Atici and colleagues trained a [DeformingPointTransformer](https://proceedings.mlr.press/v315/atici26a.html) on surface points simulated from MRI. They reported study results for that setting. Those numbers do not establish accuracy for a phone camera, a clothed person, a raw depth cloud or this application. The example is in a standing pose, outside the study setting. A camera photo cannot locate an individual’s organs.

We examined the public [MIT source revision](https://github.com/multimodallearning/DeformingPointTransformer/tree/1eae62535f6ff7101449117a450b0b1a96d4a529), its README and release listing. They include the network and training code. We found no released trained checkpoint, paired mean shape or registration data there. The optional local inference adapter requires those inputs from an authorized model provider. It does not train a clinical model. See [upstream license](DPT-LICENSE.txt).

## Import a surface

Use one point per line for XYZ with three whitespace separated decimal coordinates. In PLY the first element must be vertex with named scalar x, y and z fields. ASCII and both binary byte orders work. Other properties and faces are ignored. The browser accepts 3 through 120,000 vertices in at most 12 MiB. Use the correct input units. SOMA coordinates are metres with x to the viewer's right, y up, and z toward the viewer. Geometry may identify a person. Use authorized inputs and keep exports local.

The command line adapter accepts raw XYZ or a SOMA JSON surface exported from the viewer after loading a PLY or XYZ file. A prepared surface needs at least 16,384 distinct points. The adapter chooses the point farthest from the centroid, then uses exact farthest point sampling in metres. The distance to the most remote remaining point bounds each search in a spatial index. Samples are deterministic, including across permutations of the input rows. No trained model is needed to view or resample a surface.

```sh
python -m pip install numpy scipy
python scripts/depth/dpt.py preview surface.xyz preview.json
python scripts/depth/dpt.py preview surface-mm.xyz preview.json --mm
```

## Registered data and optional local inference

The prepare step requires a registered affine. Supply a JSON array containing four rows of four numbers mapping unflipped voxel indices in the model’s 319 × 259 × 315 frame to the same SOMA metre coordinates as the external points. This matrix must come from an independent registration and calibration. Choosing an arbitrary scale to force a fit invalidates the result. The adapter applies the inverse of the published conversion in [evaluation_functions.py](https://github.com/multimodallearning/DeformingPointTransformer/blob/1eae62535f6ff7101449117a450b0b1a96d4a529/util/evaluation_functions.py#L8-L45), including the first two axis reversals and endpoint convention. It rejects out of field points. The generated NPZ stores the normalized 16,384 × 3 float32 sample, affine and binding checksum. The checksum detects accidental pair mismatches and conveys no proof of identity or accuracy.

```sh
python scripts/depth/dpt.py prepare surface.xyz registered-affine.json prepared.npz
python scripts/depth/dpt.py export prepared.npz roundtrip.json
```

For the optional model run, install a current supported PyTorch release with weights only loading. Use only a trusted copy of the exact upstream source, including its dependencies and an approved state dictionary. The adapter verifies the pinned network and point operator hashes. The Python import still executes local code. The CPU implementation substitutes single sample SciPy nearest neighbors, farthest sampling, inverse distance interpolation and CPU integer offsets for CUDA calls. CUDA users may omit `--cpu` with a working build of the upstream pointops extension. CPU and CUDA numerical parity is unverified.

The official network dimensions require 20,480 selected template points per pass. Supply an NPZ with normalized `mean_pc_np` and matching integer `mean_label_np`, plus a JSON dictionary mapping label numbers to structure names for the checkpoint. The adapter accepts 5 classes of 4,096 points or 20 classes of 1,024. It preserves template row order and disables training jitter. A checkpoint, label set, preprocessing and template must belong to the same trained model.

```sh
python scripts/depth/dpt.py infer --cpu prepared.npz /path/to/DeformingPointTransformer model_weights_best.pth mean.npz labels.json prediction.npz
python scripts/depth/dpt.py export prepared.npz estimate.json prediction.npz
```

For offline predictions use up to four NPZ files following the output path, with unique labels totaling at most 20. Each contains `names` as a Unicode vector, `points` as a normalized numeric array of shape [label count, 1024 or 4096, 3] in the same DPT frame and `surface_sha256` copied from the corresponding prepared file. No pickle objects are loaded. The export step converts points back to SOMA metres and distinguishes raw surfaces from estimated structures. Open the resulting JSON in SOMA. Do not substitute unregistered or synthetic predictions for a person's scan.

## Reproduce and verify

The included reference adapts BodyParts3D, © The Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). We projected the frontal skin on a 3.5 mm orthographic depth grid, selected 16,384 of 44,059 foreground samples and sampled internal triangles in proportion to their area. The names correspond to Table 1 of the paper. The geometry belongs to the reference atlas. See [credits](../../dist/models/CREDITS.txt).

```sh
node scripts/depth/example.mjs /tmp/soma-atlas.xyz
python scripts/depth/dpt.py preview /tmp/soma-atlas.xyz /tmp/soma-atlas.json --bodyparts-demo
node scripts/depth/structures.mjs /tmp/soma-atlas.json
node --test docs/depth/import.test.mjs
python -B docs/depth/test_dpt.py
python -B docs/depth/check_arch.py /path/to/DeformingPointTransformer
```

Six browser module tests verify the input parser and demonstration geometry. Six Python tests cover the published coordinate convention, numeric round trip, malformed geometry, sampling equivalence to brute force, model dimensions and result matching. We ran the official 16,457,965 parameter architecture on CPU with PyTorch 2.8.0 and generated arrays. A separate temporary checkpoint test loaded random parameters, ran the adapter, exported five groups, verified the expected dimensions and discarded the temporary files. Both runs used synthetic inputs. Neither establishes model performance, anatomical accuracy or clinical utility.
