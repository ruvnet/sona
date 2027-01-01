"""Binary reference stream for projection.test.mjs, using the ITK RAS phantom."""
from itertools import product
import json
from pathlib import Path
import sys

import numpy as np


def reduce_slab(data, mode, first):
    valid = np.isfinite(data)
    count = valid.sum(axis=0)
    depth = np.full(count.shape, -1, dtype="<i2")
    if mode == "mean":
        result = np.full(count.shape, np.nan)
        total = np.where(valid, data, 0).sum(axis=0)
        np.divide(total, count, out=result, where=count != 0)
    else:
        # NumPy argmax and argmin both choose the first occurrence.
        extrema = np.max if mode == "max" else np.min
        extreme_at = np.argmax if mode == "max" else np.argmin
        finite = np.where(valid, data, -np.inf if mode == "max" else np.inf)
        result = extrema(finite, axis=0)
        result[count == 0] = np.nan
        depth[:] = first + extreme_at(finite, axis=0)
        depth[count == 0] = -1
    return result.astype("<f8", copy=False), depth


def mr_grid(root, ref):
    """Construct the RAS bounding grid independently of the JS transform."""
    dims = ref['size']
    native = np.fromfile(root / 'reference.u16', dtype='<u2').reshape(dims[::-1])
    # Fixed contract for this oblique MR test object. Origin cancels in relative coordinates.
    shape = (65, 59, 28)
    matrix = (np.diag([-1, -1, 1]) @ np.array(ref['direction']).reshape(3, 3)
              @ np.diag(ref['spacing']))
    corners = matrix @ np.array(list(product(*[(0, n-1) for n in dims]))).T
    lo, hi = corners.min(1), corners.max(1)
    steps = (hi - lo) / (np.array(shape) - 1)
    points = np.indices(shape).reshape(3, -1)
    samples = np.linalg.solve(matrix, lo[:, None] + points * steps[:, None])
    # Ensure this fixture has no ambiguous nearest neighbours.
    assert np.min(np.abs(samples % 1 - .5)) > 1e-8
    indices = np.rint(samples).astype(int)
    inside = ((indices >= 0) & (indices < np.array(dims)[:, None])).all(axis=0)
    result = np.full(points.shape[1], np.nan)
    result[inside] = native[tuple(indices[::-1, inside])]
    return result.reshape(shape).transpose(2, 1, 0)


def emit(root):
    ref = json.loads((root / "reference.json").read_text())
    is_ct = "shape" in ref
    if is_ct:
        assert ref["shape"] == [112, 128, 21]
        ras = np.fromfile(root / "reference.i16", dtype="<i2").reshape(21, 128, 112).astype(float)
    else:
        ras = mr_grid(root, ref)
    # Input order Z,Y,X. Reducing axis 0,1,2 gives axial, coronal, sagittal.
    for plane, length in enumerate(ras.shape):
        cases = [
            ("whole", 0, length - 1),
            ("partial", length // 5, 3 * length // 5),
            ("one", length // 2, length // 2),
        ]
        if is_ct:
            cases.extend([
                ("padding", 0, length - 1),
                ("invalid", 1, length - 2),
                ("negative", 2, length - 1),
            ])
        for case, first, last in cases:
            data = ras
            if case == "padding":
                data = np.where(ras == -1024, np.nan, ras)
            elif case == "invalid":
                data = np.where((ras == -1024) | (ras == 956), np.nan, ras)
            elif case == "negative":
                data = -ras
            # Match the screen convention, which puts the largest vertical index at the top.
            slab = np.moveaxis(data, plane, 0)[first:last+1, ::-1, :]
            for mode in ("max", "min", "mean"):
                values, depth = reduce_slab(slab, mode, first)
                height, width = values.shape
                spec = [case, plane, first, last, mode, width, height]
                out = sys.stdout.buffer
                out.write(json.dumps(spec).encode("ascii") + b"\n")
                out.write(values.tobytes())
                out.write(depth.tobytes())


if __name__ == "__main__":
    emit(Path(sys.argv[1]))
