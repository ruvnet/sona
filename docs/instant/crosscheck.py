"""Compare SOMA's generated demo against a separate native ORT pipeline.

Requires Pillow, numpy, onnxruntime. The one argument names the directory
containing the original files (see README). No files leave this machine.
"""
import base64
import hashlib
import json
import math
from pathlib import Path
import sys

import numpy as np
import onnxruntime as ort
from PIL import Image

dist = Path(__file__).resolve().parents[2] / 'dist'
weights = Path(sys.argv[1])
photo = Image.open(dist / 'photo/example.webp').convert('RGB')
w, h = photo.size
demo = json.loads((dist / 'mirror/instant/example.json').read_text())
focal = 1.05 * math.hypot(w, h)
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.log_severity_level = 3


def load(filename, expected):
    path = weights / filename
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != expected:
            raise ValueError('Check the model checksum')
    return ort.InferenceSession(str(path), options, providers=['CPUExecutionProvider'])


net = load('instanthmr-medium-commercial-fit2.onnx',
           'b57bfb83201f6c1a1607abd5a4f747bad5de104d7c9fcfe5c99a9266e9878459')
rig = load('mhr-body.onnx',
           'eca2224d724f91b9e4f4bd7c86f6eafc74ab59ff0494bfb462e375cd04dac0fb')
data = base64.b64decode(rig.get_modelmeta().custom_metadata_map['mesh_faces'])
faces = np.frombuffer(data, '<i4').reshape(-1, 3)
np.testing.assert_array_equal(faces, np.array(demo['faces']))

boxes, cliff, rgb = [], [], []
for scale in [0.9, 0.7]:
    size = scale * max(w, h) / 0.866
    side = size * 1.2
    x, y = math.floor((w - side) / 2), math.floor((h - side) / 2)
    width = math.ceil((w + side) / 2) - x
    height = math.ceil((h + side) / 2) - y
    boxes.append([x, y, width, height])
    cliff.append([0, 0, size / focal])
    thumb = photo.transform((288, 288), Image.Transform.AFFINE,
                            (width / 288, 0, x, 0, height / 288, y),
                            resample=Image.Resampling.BILINEAR)
    rgb.append(np.array(thumb))

feed = dict(image=np.array(rgb), cam=np.array([[focal, w / 2, h / 2]], 'f'),
            crop_box=np.array(boxes, 'f'), cliff_cond=np.array(cliff, 'f'))
pose, shape, trans, keypoints = net.run(['mhr_params', 'shape_params', 'cam_trans', 'joints_2d'], feed)
joints, vertices = rig.run(['joints_3d', 'vertices'], dict(mhr_params=pose, shape_params=shape))
for key, tensor, tolerance in [('points', keypoints[0], 5),
                               ('joints', joints[0] * [1, -1, -1], 0.02),
                               ('vertices', vertices[0] * [1, -1, -1], 0.02)]:
    err = np.linalg.norm(tensor - np.array(demo[key]), axis=-1)
    print(key, 'vs WASM reference mean', err.mean(), 'median', np.median(err), 'max', err.max())
    if not np.all(err < tolerance):
        raise ValueError('Unexpected numerical divergence for ' + key)
