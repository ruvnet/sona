# SAM 3D Body for SOMA

This optional adapter runs on a local CUDA workstation. It converts one authorized photograph into a SOMA body file. The browser reads that file locally. The photograph is never included in the file. A body mesh and its pose and shape coefficients may still identify a person. Store the result privately.

**Verification status**. The Python interface and the production JavaScript importer were tested together using explicit synthetic fixtures. This environment has no CUDA device and no approved Meta checkpoints. No SAM 3D Body inference, accuracy or performance claim follows from these tests. The site includes no SAM 3D Body weights. Its separate InstantHMR route uses different weights.

## Prepare the local environment

Meta requires approved access to [ViT H](https://huggingface.co/facebook/sam-3d-body-vith) or [DINOv3](https://huggingface.co/facebook/sam-3d-body-dinov3). Review the [SAM License](https://github.com/facebookresearch/sam-3d-body/blob/b5c765a0d89d789985e186d396315e7590887b94/LICENSE) and use only weights obtained with the necessary permission. The adapter makes no access requests. It does not submit credentials, accept terms, install dependencies or download models.

Use a trusted, unmodified upstream checkout. Install Python 3.11, NVIDIA CUDA compatible PyTorch and torchvision, Pillow, NumPy, and the dependencies listed in [Meta's installation guide](https://github.com/facebookresearch/sam-3d-body/blob/b5c765a0d89d789985e186d396315e7590887b94/INSTALL.md). Use the same Python environment to run the exporter. Optional MoGe and SAM3 detector models are unnecessary. The pinned estimator transfers batches directly to CUDA. This interface has no CPU or browser inference mode.

From the SOMA repository root, put third party sources and models outside the project. The following commands assume a provisioned environment, an approved Hugging Face account and an already authenticated HF CLI. The default ViT H release needs approximately 2.39 GB for the checkpoint and rig alone.

```sh
mkdir -p "$HOME/SOMA-models"
models="$HOME/SOMA-models"
git clone https://github.com/facebookresearch/sam-3d-body.git "$models/sam-3d-body"
git -C "$models/sam-3d-body" checkout --detach b5c765a0d89d789985e186d396315e7590887b94
hf download facebook/sam-3d-body-vith --revision f7f4ba4f67739e297f291639afb7c59041745367 --local-dir "$models/sam-vith"
```

## Export and inspect

Use one clearly visible person. A second person can distort the estimated pose. Supply a single person box with `--box X0 Y0 X1 Y1` in oriented pixels when needed. Otherwise the estimator uses the entire image. The default mode runs the body and hand decoders. Pass `--mode body` to omit hand refinement. Use a fresh output path.

```sh
python scripts/sam/export_sam.py dist/photo/example.webp "$HOME/soma-body.json" \
  --source "$models/sam-3d-body" --weights "$models/sam-vith"
```

Select the resulting JSON in SOMA's 3D import control. Rotate the reconstructed surface and check the shoulder, elbow, hip and knee landmarks. Anatomy aligned to the surface is a reference illustration. Joint positions, scale, depth and focal length are estimates. No internal structures are directly observed. A valid fit cannot establish medical findings.

For the optional DINOv3 variant review that project's [license](https://github.com/facebookresearch/dinov3/blob/6876159a11b4df116f30f667f8c9888617df0751/LICENSE.md) and [setup](https://github.com/facebookresearch/dinov3/tree/6876159a11b4df116f30f667f8c9888617df0751) before provisioning. The checkpoint and rig total about 2.81 GB. The adapter redirects the upstream Torch Hub call to the pinned local checkout with no pretrained backbone download.

```sh
git clone https://github.com/facebookresearch/dinov3.git "$models/dinov3"
git -C "$models/dinov3" checkout --detach 6876159a11b4df116f30f667f8c9888617df0751
hf download facebook/sam-3d-body-dinov3 --revision 11aaa346c7204874a1cbafe3d39a979080b2c55a --local-dir "$models/sam-dino"
python scripts/sam/export_sam.py dist/photo/example.webp "$HOME/soma-dino.json" \
  --source "$models/sam-3d-body" --weights "$models/sam-dino" \
  --variant dinov3 --dino "$models/dinov3"
```

## Contract and evidence

The source revision, official model revision, SHA256 hashes of the configuration, checkpoint and rig, PyTorch version, person rectangle, inference mode and maximum reprojection discrepancy are recorded. The adapter checks the published Git blob IDs for the configuration and original Git LFS pointer files before loading weights. The pointer is reconstructed locally from the file's SHA256 and byte count. A changed revision or incomplete download fails closed. Publication metadata comes from the [ViT H file tree](https://huggingface.co/api/models/facebook/sam-3d-body-vith/tree/main?recursive=true) and [DINOv3 file tree](https://huggingface.co/api/models/facebook/sam-3d-body-dinov3/tree/main?recursive=true).

The output schema is `soma.body.v1`. Keypoint names use [Meta's MHR70 order](https://github.com/facebookresearch/sam-3d-body/blob/b5c765a0d89d789985e186d396315e7590887b94/sam_3d_body/metadata/mhr70.py) with underscores. Joints and 18,439 vertices are body local metres using right, up, toward camera axes. The conversion flips Y and Z, preserving triangle winding. The mesh has 36,874 triangle index triples. The 204 MHR parameters and 45 shape coefficients remain in model convention. The image width, height and points use oriented image pixels with top left origin. For each joint add cameraTranslation to obtain X, Y and Z. Camera facing geometry has negative Z. Project u = width / 2 − focalPx × X / Z and v = height / 2 + focalPx × Y / Z. The projection check tests internal consistency only.

Run the fixture tests from the SOMA source root with Python 3.11 or newer, NumPy, Pillow and Node 24. They exercise the command interface with simulated upstream modules, orientation, output privacy and no overwrite handling, coordinate conversion, geometry rejection, asset verification and the actual JavaScript record parser and atlas deformation. No network or checkpoint is needed.

```sh
python -B docs/sam/test_export.py -v
```

For a real checkpoint acceptance test, complete one local export of the demonstration image, import that file and verify the expected structure counts and visible joint alignment. Keep that acceptance test open until run on an authorized GPU host.
