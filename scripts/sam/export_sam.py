#!/usr/bin/env python3
"""Run a locally provisioned Meta SAM 3D Body model and write a SOMA body.

See docs/sam/README.md for the pinned upstream packages and model access.
This adapter does not fetch models, submit a photo or provide a diagnosis.
"""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
from unittest.mock import patch

import numpy as np
from PIL import Image, ImageOps

SAM_COMMIT = "b5c765a0d89d789985e186d396315e7590887b94"
DINO_COMMIT = "6876159a11b4df116f30f667f8c9888617df0751"
# Public Git object IDs for the original files and Git LFS pointers, in order
# model_config.yaml, model.ckpt, assets/mhr_model.pt. No checkpoint is bundled.
MODELS = {
    "vith": (
        "f7f4ba4f67739e297f291639afb7c59041745367",
        "47c518dfaca26dd28ab3bf94f9f76a9bc7763d50",
        "310f320463da28625318e171a286e052f7eaa6df",
    ),
    "dinov3": (
        "11aaa346c7204874a1cbafe3d39a979080b2c55a",
        "c43c46e52f41c76094a6fdfe12aee0348213a82b",
        "245c34983d39a78fa4c1b42d2f5f60cf918fb102",
    ),
}
RIG_OBJECT = "6e67294a1b91c304465a0e3392ea8ab9c4d81af9"
MAX_PIXELS = 50_000_000
MAX_EDGE = 12_000


def object_id(raw):
    """Reproduce the Git blob ID for a known byte sequence."""
    return hashlib.sha1(b"blob %d\0" % len(raw) + raw, usedforsecurity=False).hexdigest()


def check_file(path, expected, lfs=True):
    if not path.is_file():
        raise ValueError(f"Missing official asset {path.name}. See the local setup guide.")
    size = path.stat().st_size
    if not lfs and size > 1_000_000:
        raise ValueError("Oversized model configuration.")
    with path.open("rb") as src:
        digest = hashlib.file_digest(src, "sha256").hexdigest()
    if lfs:
        record = ("version https://git-lfs.github.com/spec/v1\n"
                  f"oid sha256:{digest}\nsize {size}\n").encode("ascii")
    else:
        record = path.read_bytes()
    if object_id(record) != expected:
        raise ValueError(f"{path.name} does not match the selected official release. "
                         "Check the revision and complete the download.")
    return digest


def dimensions(w, h):
    if min(w, h) < 2 or max(w, h) > MAX_EDGE or w * h > MAX_PIXELS:
        raise ValueError("Use a single image up to 50 MP and 12,000 pixels per side.")


def read_image(path):
    with Image.open(path, formats=["PNG", "JPEG", "WEBP"]) as im:
        dimensions(*im.size)
        if getattr(im, "is_animated", False):
            raise ValueError("Choose one still frame.")
        return np.array(ImageOps.exif_transpose(im).convert("RGB"))


def check_revision(folder, revision):
    current = subprocess.run(
        ["git", "-C", str(folder), "rev-parse", "HEAD"],
        check=True, capture_output=True, text=True
    ).stdout.strip()
    if current != revision:
        raise ValueError(f"Expected official source at {revision}, found {current}.")


def run_local(args, rgb):
    """Only the approved local checkpoint and its local torchscript rig are used."""
    if not (args.source / "sam_3d_body/__init__.py").is_file():
        raise ValueError("--source must point to Meta's SAM 3D Body checkout.")
    check_revision(args.source, SAM_COMMIT)
    if args.variant == "dinov3":
        if not args.dino or not (args.dino / "hubconf.py").is_file():
            raise ValueError("Provide the local DINOv3 checkout with --dino.")
        check_revision(args.dino, DINO_COMMIT)
    revision, config, ckpt = MODELS[args.variant]
    expected = {"model_config.yaml": config, "model.ckpt": ckpt,
                "assets/mhr_model.pt": RIG_OBJECT}
    hashes = {k: check_file(args.weights / k, v, k != "model_config.yaml")
              for k, v in expected.items()}

    # Use the supplied TorchScript MHR rig even when another rig is installed.
    os.environ.update(MOMENTUM_ENABLED="0", HF_HUB_OFFLINE="1", WANDB_MODE="disabled",
                      HF_HUB_DISABLE_TELEMETRY="1")
    sys.path.insert(0, str(args.source.resolve()))
    import torch
    if not torch.cuda.is_available():
        raise RuntimeError("The official SAM estimator requires CUDA. No output was written.")
    from sam_3d_body import load_sam_3d_body, SAM3DBodyEstimator
    from sam_3d_body.metadata.mhr70 import mhr_names

    # Upstream DINOv3 uses torch.hub with a GitHub reference. Force local code.
    original = torch.hub.load
    def local_hub(repo, name, **kwargs):
        if repo != "facebookresearch/dinov3" or args.variant != "dinov3":
            raise RuntimeError("Unexpected model dependency.")
        kwargs.update(source="local", pretrained=False)
        return original(str(args.dino.resolve()), name, **kwargs)

    with patch.object(torch.hub, "load", local_hub):
        model, config = load_sam_3d_body(
            str(args.weights / "model.ckpt"), device="cuda",
            mhr_path=str(args.weights / "assets/mhr_model.pt"))
        estimator = SAM3DBodyEstimator(sam_3d_body_model=model, model_cfg=config)
        provenance = {
            "repository": "facebook/sam-3d-body-" + args.variant,
            "revision": revision, "codeRevision": SAM_COMMIT, "sha256": hashes,
            "torch": str(torch.__version__),
            "inference": args.mode,
            "intrinsics": "estimated from image dimensions",
        }
        if args.variant == "dinov3":
            provenance["dinoRevision"] = DINO_COMMIT
        return estimate(estimator, rgb, mhr_names, provenance, args.mode, args.box)


def finite(arr, size, label):
    data = np.asarray(arr, dtype=np.float64)
    if data.shape != size or not np.isfinite(data).all():
        raise ValueError(f"Invalid {label}. Expected finite values of shape {size}.")
    return data


def xyz(arr, size):
    # SAM camera convention is right, down, away. SOMA uses right, up, toward.
    # This is a rotation with determinant +1, preserving triangle winding.
    return finite(arr, (size, 3), "XYZ") * [1.0, -1.0, -1.0]


def estimate(estimator, rgb, labels, provenance, mode, box=None):
    h, w, channels = rgb.shape
    dimensions(w, h)
    if channels != 3 or rgb.dtype != np.uint8:
        raise ValueError("Expected RGB pixels.")
    if box is None:
        box = [0, 0, w, h]
    x0, y0, x1, y1 = box
    if not (0 <= x0 < x1 <= w and 0 <= y0 < y1 <= h):
        raise ValueError("Specify a nonempty box within the oriented photo.")
    outputs = estimator.process_one_image(
        rgb, bboxes=np.asarray([box], dtype=np.float32), inference_type=mode)
    if len(outputs) != 1:
        raise ValueError("Expected a single person in this frame.")
    return convert(outputs[0], estimator.faces, labels, w, h,
                   {**provenance, "box": list(box)})


def convert(result, triangles, labels, w, h, provenance):
    dimensions(w, h)
    names = [s.replace("-", "_") for s in labels]
    if len(names) != 70 or len(set(names)) != 70:
        raise ValueError("Expected 70 distinct MHR names.")
    joints = xyz(result["pred_keypoints_3d"], 70)
    points = finite(result["pred_keypoints_2d"], (70, 2), "image coordinates")
    pose = finite(result["mhr_model_params"], (204,), "MHR")
    shape = finite(result["shape_params"], (45,), "shape")
    vertices = xyz(result["pred_vertices"], 18439)
    faces = np.asarray(triangles)
    if (faces.shape != (36874, 3) or faces.dtype.kind not in "iu"
            or faces.min() < 0 or faces.max() >= len(vertices)
            or np.any(faces == np.roll(faces, 1, axis=1))):
        raise ValueError("Invalid MHR topology.")
    focal = finite(np.ravel(result["focal_length"]), (1,), "focal length")[0]
    t = finite(result["pred_cam_t"], (3,), "camera translation") * [1., -1., -1.]
    camera = joints + t
    if focal <= 0 or np.any(camera[:, 2] >= 0) or np.any(vertices[:, 2] + t[2] >= 0):
        raise ValueError("Invalid camera or geometry behind the camera.")
    projected = camera[:, :2] * [-focal, focal] / camera[:, 2:] + [w / 2, h / 2]
    delta = float(np.max(np.linalg.norm(projected - points, axis=1)))
    # A projection consistency check, not an accuracy estimate against observations.
    if delta > max(1., max(w, h) * .002):
        raise ValueError("Inconsistent 2D and 3D model outputs.")
    return {
        "schema": "soma.body.v1", "source": "SAM 3D Body",
        "width": w, "height": h, "names": names,
        "joints": joints.round(7).tolist(), "points": points.round(4).tolist(),
        "vertices": vertices.round(6).tolist(), "faces": faces.tolist(),
        "mhr": pose.tolist(), "shape": shape.tolist(),
        "model": provenance.get("repository", "fixture"),
        "units": "m", "axes": "right/up/toward camera", "origin": "body local",
        "cameraTranslation": t.tolist(), "focalPx": float(focal),
        "attribution": "SAM 3D Body and Momentum Human Rig by Meta.",
        "license": "https://github.com/facebookresearch/sam-3d-body/blob/main/LICENSE",
        "scope": "Estimated outer surface. Uncalibrated scale. No internal observations or medical findings.",
        "principalPoint": [w / 2, h / 2],
        "provenance": {**provenance, "maxReprojectionDeltaPx": round(delta, 6)},
    }


def write_new(path, body):
    data = json.dumps(body, separators=(",", ":"), allow_nan=False).encode("ascii")
    # Exported body geometry is still identifying. Do not overwrite another file.
    fd = os.open(path, os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o600)
    try:
        with os.fdopen(fd, "wb") as stream:
            stream.write(data)
    except Exception:
        with contextlib.suppress(OSError):
            path.unlink()
        raise
    return len(data)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("image", type=Path, help="An authorized photo with a single visible person")
    ap.add_argument("output", type=Path, help="New local .json file")
    ap.add_argument("--source", required=True, type=Path, help="Meta SAM 3D Body source checkout")
    ap.add_argument("--weights", required=True, type=Path, help="Approved official checkpoint directory")
    ap.add_argument("--variant", choices=MODELS, default="vith")
    ap.add_argument("--dino", type=Path, help="Local DINOv3 source for that variant")
    ap.add_argument("--mode", choices=["body", "full"], default="full")
    ap.add_argument("--box", type=int, nargs=4, metavar=("X0", "Y0", "X1", "Y1"),
                    help="Single person's box in oriented pixels, default entire image")
    args = ap.parse_args(argv)
    if args.output.suffix.lower() != ".json" or args.output.exists():
        ap.error("Choose a new local JSON output.")
    try:
        body = run_local(args, read_image(args.image))
        size = write_new(args.output, body)
    except (ValueError, KeyError, OSError, ImportError, RuntimeError, subprocess.CalledProcessError) as exc:
        ap.exit(1, f"Export failed. {exc}\n")
    print(f"Saved {size} bytes of estimated surface geometry. No photo included.")


if __name__ == "__main__":
    main()
