"""Single example CPU operators for the research model. No training support.

The upstream network is imported without edits. Only calls for its point
operations and the int offset constructor are redirected within that module.
"""
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import torch
from scipy.spatial import cKDTree


def furthestsampling(p, before, after):
    assert len(before) == len(after) == 1
    n = int(after[0])
    pts = p.numpy()
    tree = cKDTree(pts)
    best = np.full(len(pts), np.inf, dtype='f4')
    indices = np.empty(n, dtype=np.int64)
    i = 0
    for k in range(n):
        indices[k] = i
        if k+1 < n:
            ids = np.array(tree.query_ball_point(pts[i], np.sqrt(best[i])*1.00001), dtype=np.int64)
            diff = pts[ids]-pts[i]
            d2 = np.einsum('ij,ij->i', diff, diff)
            best[ids] = np.minimum(d2, best[ids])
            i = int(best.argmax())
    return torch.from_numpy(indices)


def neighbors(k, xyz, q):
    assert len(xyz) >= k >= 2
    distances, ids = cKDTree(xyz.numpy()).query(q.numpy(), k)
    return torch.from_numpy(ids), torch.from_numpy(distances).float()


def queryandgroup(nsample, xyz, new_xyz, feat, idx, offset, new_offset, use_xyz=True):
    assert len(offset) == len(new_offset) == 1
    if idx is None:
        idx, _ = neighbors(nsample, xyz, new_xyz)
    values = feat[idx]
    if not use_xyz:
        return values
    return torch.cat((xyz[idx]-new_xyz[:, None], values), dim=-1)


def interpolation(xyz, new_xyz, feat, offset, new_offset, k=3):
    assert len(offset) == len(new_offset) == 1
    idx, d = neighbors(k, xyz, new_xyz)
    w = 1. / (d+1e-8)
    w /= w.sum(1, keepdim=True)
    return (feat[idx]*w[..., None]).sum(1)


class CPU:
    cuda = SimpleNamespace(IntTensor=torch.IntTensor)

    def __getattr__(self, key):
        return getattr(torch, key)


def backend():
    # The import of the official pointops Python wrapper references pointops_cuda
    # at module load. No CUDA extension or CUDA kernels are used on this path.
    with patch.dict('sys.modules', {'pointops_cuda': SimpleNamespace()}):
        from model.pointtransformer import pointtransformerlayer
    pointtransformerlayer.torch = CPU()
    pointtransformerlayer.pointops = SimpleNamespace(
        furthestsampling=furthestsampling,
        queryandgroup=queryandgroup,
        interpolation=interpolation)
    return pointtransformerlayer.pt_repro
