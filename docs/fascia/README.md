# Posed anatomy and external mesh import

The viewer accepts two independent kinds of geometry. A SOMA body record drives an illustration of atlas anatomy. A SOMA anatomy record carries posed triangles produced elsewhere. Neither workflow measures what is inside a photographed person. Predicted contents are unsuitable for clinical decisions.

## Evidence and availability

The [FASCIA preprint](https://arxiv.org/abs/2611.29970) describes a learned population template with 290 structures. Its forward method uses a 36 component input combining the first 20 MHR shape coefficients and 16 skeletal scales. The paper reports a subject separated evaluation on 82 CT scans and 33 MRI scans. The authors identify limitations including anatomical variation at the same body shape, sparse hand detail and the absence of upright organ shifts from the training data. These results do not establish accuracy for an arbitrary phone photograph.

On 13 December 2026, the [paper](https://arxiv.org/pdf/2611.29970), [lab repositories](https://github.com/orgs/IntelligentSensingAndRehabilitation/repositories), [GitHub repository search](https://github.com/search?q=FASCIA+MHR&type=repositories) and [Hugging Face models](https://huggingface.co/models?search=fascia) did not identify an official public checkpoint or runnable implementation. The arXiv record lists CC BY NC SA 4.0 for the manuscript. No model distribution licence was established. SOMA contains no FASCIA training data, model or claimed FASCIA inference results.

## Prepare research input

Run the following conversion on an InstantHMR or SAM 3D Body export. The supplied demo works as an input.

```sh
node scripts/fascia/prepare.mjs dist/mirror/instant/example.json input.json
```

The resulting `soma.fascia-input.v1` file carries a 36 element candidate body code plus the original 204 rig and 45 identity parameters for independent interpretation. The [Meta MHR identity description](https://github.com/facebookresearch/MHR#model-parameters) specifies the first 20 entries as body shape. The [v1.2.2 rig](https://github.com/facebookresearch/MHR/releases/tag/v1.2.2) lists 16 nonhand scales at zero based parameter indices 136 through 143 and 146 through 153. Verify these names against the parameter_names array inside rig.npz in mhr-assets-v1-common.zip, SHA256 e8fa874ccdaa12a87ee830d5aac84581c68bde6dceb919836d75c39671c05724. The body code follows that order with raw parameters. The paper specifies dimensions and composition but a matching FASCIA training order and normalization could not be verified. An operator with access to the model must verify those before use.

The record excludes the photo, mesh and filenames. Its body parameters still describe an individual and should remain private. The next stage, trained FASCIA inference, requires external model access. The converter cannot fill that gap.

## External mesh conversion

If you have authorized FASCIA outputs, export each posed surface as an OBJ containing triangle faces. Use the same scale and origin for all groups, with X pointing right, Y up and positive Z towards the viewer. Supply anatomical labels only. Convert any different axis convention before import. OBJ is an interchange choice for SOMA. The preprint describes posed meshes without prescribing a file format.

The converter requires Python 3.10 or later. Use the SHA256 digest of the authorized checkpoint that produced the surfaces. An example command follows.

```sh
python3 scripts/fascia/export_surfaces.py \
  --checkpoint-sha256 "$CHECKPOINT_SHA256" --units mm \
  --surface 'Liver=./posed/liver.obj' --surface 'Spleen=./posed/spleen.obj' \
  --output anatomy.json
```

Open the resulting JSON in the mirror import control. It contains schema `soma.anatomy.v1`, declared source `FASCIA`, named groups with metre coordinates and zero based triangle indices, and provenance with the declared model digest and calculated input digests. This data cannot authenticate the model or verify that inference happened. Group names and geometry remain sensitive. The converter drops comments, file paths, textures, normals and material metadata. It refuses to overwrite an existing file.

Limits cover 290 groups, 500,000 vertices, 1,000,000 faces, 128 MiB of OBJ input, 48 MiB of JSON output and a single body spanning less than 6 metres in each direction. Inputs outside those limits require local simplification. The CLI validates topology references, finite coordinates and degenerate triangles. It cannot verify anatomical correctness or alignment.

## Independent BodyParts3D fit

`dist/mirror/fit.js` uses 15 transforms. Two define the trunk, one defines the head, and each side has six limb segments. The local reference frame comes from the neutral [BodyParts3D atlas](../../dist/models/CREDITS.txt) in metres. Binding assigns at most two influences per vertex. The trunk scales to shoulder and hip widths independently. Each arm and leg segment turns toward its observed axis and scales along its length. A common transverse scale keeps a limb from collapsing to the width suggested by a single projected line. The head is positioned by the nose and uses the eye axis when available.

`fitAtlas(body)` uses named 3D landmarks in metres. `fitPose(points, width, height)` maps the 17 MoveNet points into an orthographic illustration with horizontal coordinate x times image aspect ratio and vertical coordinate one minus y. This second path keeps depth from the reference and has no depth measurements. Both return a point function, a packed column major matrix array, a fallback landmark list and an `applyTo(binding, output)` method. Call `bindAtlas` once per packed neutral XYZ array and use a separate output buffer.

This interpolation is independent of FASCIA. It follows visible landmarks, with neutral extensions for missing endpoints. It can stretch tissues, fold triangles, produce intersections or distort the neck and hips, especially under unusual poses. Inputs with missing shoulders, missing hips or a collapsed trunk fail. A precise landmark round trip tests the coordinate convention only.

## Validation

Run from the project root using Node 24 and Python 3.10 or later.

```sh
node --test docs/fascia/fit.test.mjs
node docs/fascia/bench.mjs
```

Eight tests cover neutral geometry, rigid transformations with scale, joint flexion, pixel placement, invalid geometry, a synthetic OBJ round trip through the viewer validator the bundled InstantHMR result and research input preparation. The synthetic fixture only tests interchange. The InstantHMR result placed the 17 supported anchor positions within the test tolerance of 0.000002 metres relative to the provided joints. This checks interpolation against its own inputs.

The geometry benchmark alternates the order of two kernels, discards six warmup pairs and measures 40 pairs per layer. The baseline computes both transforms for all points. The optimized path skips zero weight contributions and expands the coordinate loop. It verifies each output coordinate against the baseline to within 0.000001 metres. A Node 24.24 run in the development environment gave the following times, in milliseconds. These timings exclude binding, inference, GPU transfers, drawing and file operations.

| Layer | Vertices | Baseline median | Optimized median | Optimized P95 |
|---|---:|---:|---:|---:|
| Skeleton | 107660 | 1.712 | 1.173 | 1.229 |
| Muscles | 233092 | 3.742 | 2.674 | 2.977 |
| Organs | 120684 | 1.931 | 1.354 | 1.583 |
| Nerves | 43526 | 0.707 | 0.349 | 0.399 |
| Arteries | 93354 | 1.333 | 1.046 | 1.652 |
| Veins | 78674 | 1.105 | 0.892 | 1.088 |
| Skin | 106481 | 1.553 | 1.127 | 1.485 |

Before any future inference integration, verify the checkpoint source, licence, rig order, output axes, tissue vocabulary and evaluation on paired scans collected independently of the model's training set.
