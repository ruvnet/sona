"""Adapter tests only. The estimator and every model tensor here are synthetic."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import stat
import subprocess
import tempfile
import types
import unittest
from unittest.mock import patch

import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("sam_export", root / "scripts/sam/export_sam.py")
sam = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sam)


def fixture():
    names = ["test-%d" % i for i in range(70)]
    names[0] = "nose"
    names[5] = "left-shoulder"
    names[6] = "right-shoulder"
    names[9] = "left-hip"
    names[10] = "right-hip"
    joints = np.zeros((70, 3))
    joints[5] = [0.25, -0.48, -0.12]
    joints[6] = [-0.25, -0.48, -0.12]
    joints[0] = [0.04, -0.73, -0.25]
    joints[9] = [0.11, 0.01, 0]
    joints[10] = [-0.11, 0.01, 0]
    translation = np.array([0.01, 0.2, 3.5])
    f = 1400.
    xyz = joints + translation
    pixels = [512, 768] + f * xyz[:, :2] / xyz[:, 2:]
    vertices = np.resize(joints, (18439, 3))
    vertices[0] = [0.1, 0.2, 0.3]
    triangles = np.tile([0, 5, 6], (36874, 1))
    result = dict(pred_vertices=vertices, pred_keypoints_3d=joints, pred_keypoints_2d=pixels,
                  pred_cam_t=translation, focal_length=f,
                  mhr_model_params=np.zeros(204), shape_params=np.arange(45) / 100.)
    return names, triangles, result


class SyntheticEstimator:
    def __init__(self, output, faces):
        self.output = output
        self.faces = faces

    def process_one_image(self, img, bboxes, inference_type):
        self.called = img.shape, bboxes.tolist(), inference_type
        return self.output


class Adapter(unittest.TestCase):
    def setUp(self):
        self.names, self.faces, self.raw = fixture()

    def convert(self):
        return sam.convert(self.raw, self.faces, self.names, 1024, 1536, {"test": True})

    def test_conversion_and_projection(self):
        body = self.convert()
        self.assertEqual(body["source"], "SAM 3D Body")
        self.assertEqual(body["schema"], "soma.body.v1")
        self.assertEqual(body["joints"][5], [.25, .48, .12])
        self.assertEqual(body["names"][5], "left_shoulder")
        self.assertEqual(body["vertices"][0], [.1, -.2, -.3])
        self.assertEqual(body["faces"][0], [0, 5, 6])
        self.assertEqual(len(body["shape"]), 45)
        self.assertEqual(len(body["mhr"]), 204)
        self.assertEqual(body["cameraTranslation"], [.01, -.2, -3.5])
        self.assertEqual(body["provenance"]["maxReprojectionDeltaPx"], 0)
        x, y, z = np.array(body["joints"][0]) + body["cameraTranslation"]
        estimated = [512 - 1400 * x / z, 768 + 1400 * y / z]
        np.testing.assert_allclose(body["points"][0], estimated, atol=.0001)

    def test_cli_with_simulated_model_and_exif_orientation(self):
        # Exercise the production CLI, decoded pixels, interfaces, and writer.
        # The local Meta package and torch are replaced with in-memory test doubles.
        estimator = SyntheticEstimator([self.raw], self.faces)
        fake_meta = types.ModuleType("sam_3d_body")
        fake_meta.load_sam_3d_body = lambda path, device, mhr_path: (path, device)
        fake_meta.SAM3DBodyEstimator = lambda **kwargs: estimator
        metadata = types.ModuleType("sam_3d_body.metadata.mhr70")
        metadata.mhr_names = self.names
        torch = types.SimpleNamespace(__version__="TEST", hub=types.SimpleNamespace(load=None),
                                      cuda=types.SimpleNamespace(is_available=lambda: True))
        modules = {"sam_3d_body": fake_meta, "sam_3d_body.metadata.mhr70": metadata, "torch": torch}
        with tempfile.TemporaryDirectory() as folder:
            base = Path(folder)
            (base / "sam_3d_body").mkdir()
            (base / "sam_3d_body/__init__.py").touch()
            src = base / "sensitive_filename.jpg"
            out = base / "result.json"
            exif = Image.Exif()
            exif[274] = 6
            Image.new("RGB", (1536, 1024)).save(src, exif=exif)
            args = [str(src), str(out), "--source", folder, "--weights", folder]
            with (patch.dict(sam.sys.modules, modules), patch.object(sam.sys, "path", list(sam.sys.path)),
                  patch.dict(os.environ), patch.object(sam, "check_revision"),
                  patch.object(sam, "check_file", return_value="TEST")):
                sam.main(args)
            result = json.loads(out.read_bytes())
            self.assertEqual((result["width"], result["height"]), (1024, 1536))
            self.assertEqual(estimator.called, ((1536, 1024, 3), [[0., 0., 1024., 1536.]], "full"))
            self.assertEqual(result["provenance"]["torch"], "TEST")
            self.assertNotIn("sensitive_filename", out.read_text())
            self.assertNotIn(str(base), out.read_text())
            if os.name == "posix":
                self.assertEqual(stat.S_IMODE(out.stat().st_mode), 0o600)
            with self.assertRaises(FileExistsError):
                sam.write_new(out, {})

    def test_import_via_live_viewer_parser_and_atlas_fit(self):
        # Run unchanged production JS in Node, with no files or server.
        script = """
        import {checkRecord} from './dist/mirror/records.js'
        import {readFileSync} from 'node:fs'
        const data=JSON.parse(readFileSync(0,'utf-8'))
        const {fit,total}=checkRecord(data)
        console.log(JSON.stringify([total,fit.matrices.length,fit.matrices.every(Number.isFinite)]))
        """
        run = subprocess.run(["node", "--input-type=module", "-e", script],
                             input=json.dumps(self.convert()), check=True, cwd=root,
                             text=True, capture_output=True)
        self.assertEqual(json.loads(run.stdout), [18439, 240, True])

    def test_missing_or_ambiguous_result_and_invalid_crop(self):
        rgb = np.zeros((1536, 1024, 3), np.uint8)
        for outputs in ([], [self.raw, self.raw]):
            with self.assertRaisesRegex(ValueError, "single person"):
                sam.estimate(SyntheticEstimator(outputs, self.faces), rgb, self.names, {}, "body")
        with self.assertRaisesRegex(ValueError, "nonempty box"):
            sam.estimate(None, rgb, self.names, {}, "full", [0, 0, 1100, 1500])

    def test_unusable_geometry(self):
        for kind, invalid in (
            ("pred_keypoints_3d", np.zeros((69, 3))),
            ("pred_vertices", np.full((18439, 3), np.nan)),
            ("mhr_model_params", np.zeros(203)),
            ("shape_params", np.zeros(46)),
            ("pred_cam_t", np.array([0, 0, -3])),
            ("pred_keypoints_2d", np.zeros((70, 2))),
        ):
            with self.subTest(kind=kind), patch.dict(self.raw, {kind: invalid}), self.assertRaises(ValueError):
                self.convert()

    def test_invalid_topology(self):
        for index in (-1, 18439, 5):
            self.faces[0, 0] = index
            with self.assertRaisesRegex(ValueError, "topology"):
                self.convert()

    def test_release_integrity_gate(self):
        with tempfile.TemporaryDirectory() as folder:
            f = Path(folder) / "mock.ckpt"
            f.write_bytes(b"abc")
            sha = hashlib.sha256(b"abc").hexdigest()
            pointer = f"version https://git-lfs.github.com/spec/v1\noid sha256:{sha}\nsize 3\n".encode()
            self.assertEqual(sam.object_id(b"abc"), "f2ba8f84ab5c1bce84a7b441cb1959cfc7093b7f")
            self.assertEqual(sam.check_file(f, sam.object_id(pointer)), sha)
            self.assertEqual(sam.check_file(f, sam.object_id(b"abc"), False), sha)
            f.write_bytes(b"def")
            with self.assertRaisesRegex(ValueError, "selected official release"):
                sam.check_file(f, sam.object_id(pointer))


if __name__ == "__main__":
    unittest.main()
