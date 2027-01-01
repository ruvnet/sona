"""Local DeformingPointTransformer bridge. All paths refer to local, authorized inputs."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sys
from types import SimpleNamespace
from zipfile import ZipFile

import numpy as np
from scipy.spatial import cKDTree

BODY = 16384
DIMS = np.array([319, 259, 315])
SIGN = np.array([-1., -1., 1.])
REV = '1eae62535f6ff7101449117a450b0b1a96d4a529'
EXPECTED = {
    'model/pointtransformer/pointtransformerlayer.py':
        'b2e04b17c43204730fecbbd33dc8a11cc6beb51d5e528b8272f5dba8b867aa0b',
    'lib/pointops/functions/pointops.py':
        '338490d63c3980fb502633fb6332f3a1251535c245f4478cdbcdf837ba1cfa55'
}


def check(ok, msg):
    if not ok:
        raise ValueError(msg)


def points(data, n=None, bound=10.0):
    p = np.asarray(data)
    check(p.dtype.kind in 'iuf' and p.ndim == 2 and p.shape[1] == 3
          and 3 <= len(p) <= 500000 and (n is None or n == len(p)),
          'Expected numeric [N,3] points of the correct size')
    p = np.ascontiguousarray(p, dtype=np.float64)
    check(np.isfinite(p).all() and np.abs(p).max() <= bound, 'Invalid or out of bounds points')
    return p


def transform(matrix):
    a = np.asarray(matrix)
    check(a.dtype.kind in 'iuf' and a.shape == (4, 4) and np.isfinite(a).all()
          and np.allclose(a[-1], [0, 0, 0, 1], rtol=0, atol=1e-12), 'Expected 4×4 affine')
    scale = np.linalg.svd(a[:3, :3], compute_uv=False)
    check(scale.min() >= 1e-5 and scale.max() <= 0.05, 'Invalid voxel scale. Use metres.')
    return a.astype(np.float64)


def project(p, aff):
    return p @ aff[:3, :3].T + aff[:3, 3]


def normalize(surface, aff):
    """Invert the upstream convert_to_mm, supplying SOMA coordinates in metres."""
    ijk = project(points(surface), np.linalg.inv(transform(aff)))
    q = (ijk * (2. / (DIMS - 1)) - 1.) * SIGN
    check(np.abs(q).max() <= 1.000001, 'Surface outside registered DPT field of view')
    return np.clip(q, -1, 1).astype(np.float32)


def denormalize(q, aff):
    ijk = (points(q, bound=1.000001) * SIGN + 1.) * .5 * (DIMS - 1)
    return points(project(ijk, transform(aff)))


def farthest(surface, n=BODY):
    """Deterministic exact Euclidean farthest first traversal in the physical frame."""
    p = np.unique(points(surface), axis=0)
    check(3 <= n <= len(p), f'Need {n} distinct surface points')
    check(np.linalg.matrix_rank(p - p[0]) >= 2, 'Expected at least a two dimensional surface')
    if n == len(p):
        return p
    # A new sample cannot shorten nearest distances beyond the current covering radius.
    tree = cKDTree(p)
    d = np.full(len(p), np.inf)
    selected = np.empty(n, dtype=np.int64)
    idx = int(np.argmax(((p-p.mean(axis=0))**2).sum(axis=1)))
    for i in range(n):
        selected[i] = idx
        if i + 1 == n:
            break
        neighbors = tree.query_ball_point(p[idx], np.sqrt(d[idx]) * (1+1e-12))
        ids = np.asarray(neighbors, dtype=np.int64)
        delta = p[ids] - p[idx]
        d[ids] = np.minimum(d[ids], np.einsum('ij,ij->i', delta, delta))
        idx = int(d.argmax())
    return p[selected]


def cachekey(q, aff):
    return hashlib.sha256(np.asarray(q, dtype='<f4').tobytes() +
                          np.asarray(aff, dtype='<f8').tobytes()).hexdigest()


def write_cloud(path, body, groups=(), demo=False):
    def make_group(name, p):
        return {'name': name, 'points': points(p).round(6).tolist()}
    check(len(groups) <= 20 and not (demo and groups), 'Invalid group count')
    out = {'schema': 'soma.cloud.v1',
           'source': 'DeformingPointTransformer' if groups else 'Surface',
           'groups': [make_group('Surface', body)] + [make_group(*g) for g in groups]}
    check(sum(len(g['points']) for g in out['groups']) <= 120000, 'Cloud limit exceeded')
    if demo:
        out['note'] = ('Orthographic surface example adapted from BodyParts3D, '
                       '© The Database Center for Life Science, CC BY 4.0. '
                       'https://creativecommons.org/licenses/by/4.0/')
    Path(path).write_text(json.dumps(out, separators=(',', ':'), allow_nan=False) + '\n')


def read_npz(path):
    with ZipFile(path) as z:
        files = z.infolist()
        check(len(files) <= 32 and sum(f.file_size for f in files) <= 64*1024**2,
              'NPZ exceeds local import budget')
    with np.load(path, allow_pickle=False) as data:
        return {k: data[k] for k in data.files}


def read_body(path):
    data = read_npz(path)
    q = points(data['sample__input_points'], n=BODY, bound=1.000001).astype('f4')
    a = transform(data['voxel_to_soma_m'])
    check(cachekey(q, a) == str(data['surface_sha256']), 'Surface checksum mismatch')
    return q, a


def valid_names(names):
    check(all(isinstance(n, str) and re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9 _./()-]{0,62}', n)
              for n in names), 'Invalid structure name')
    labels = {n.casefold() for n in names}
    check(1 <= len(names) <= 20 and len(labels) == len(names)
          and 'surface' not in labels, 'Invalid label list')


def unpack(result, key, aff):
    check(str(result['surface_sha256']) == key, 'Prediction belongs to a different surface')
    names = result['names'].tolist()
    valid_names(names)
    parts = result['points']
    check(parts.ndim == 3 and parts.shape[0] == len(names)
          and parts.shape[1] in {1024, 4096} and parts.shape[2] == 3,
          'Expected [labels, 1024 or 4096, 3] predictions')
    return [(name, denormalize(p, aff)) for name, p in zip(names, parts)]


def get_template(path, label_path):
    template = read_npz(path)
    labels = json.loads(Path(label_path).read_text())
    check(isinstance(labels, dict) and len(labels) in (5, 20),
          'Use five 4K labels or twenty 1K labels per model')
    valid_names(list(labels.values()))
    ids = [int(k) for k in labels]
    check(len(set(ids)) == len(ids), 'Duplicate label id')
    ids_all = template['mean_label_np']
    pc = points(template['mean_pc_np'], bound=1.000001)
    check(ids_all.dtype.kind in 'iu' and ids_all.shape == (len(pc),), 'Mismatched template labels')
    count = 20480 // len(ids)
    check(all(np.count_nonzero(ids_all == label) == count for label in ids),
          'Mean template must contain exactly 20,480 selected points balanced across labels')
    keep = np.isin(ids_all, ids)
    return pc[keep].astype('f4'), ids_all[keep], ids, list(labels.values())


def config():
    common = dict(num_encoder=6, planes=[16, 32, 64, 128, 256, 512],
                  blocks=[2, 3, 4, 5, 6, 3], share_planes=8, nsample=[8, 8, 16, 16, 16, 16])
    mean = SimpleNamespace(stride=[1, 5, 4, 4, 4, 4], **common)
    body = SimpleNamespace(stride=[1, 4, 4, 4, 4, 4], **common)
    decoder = SimpleNamespace(num_decoder=6, planes=body.planes[::-1], blocks=body.blocks[::-1],
                              share_planes=8, nsample=body.nsample[::-1])
    return mean, body, decoder


def network(source, cpu=False):
    root = Path(source).resolve()
    for name, digest in EXPECTED.items():
        check(hashlib.sha256((root/name).read_bytes()).hexdigest() == digest,
              f'Expected official source revision {REV}')
    import torch
    sys.path.insert(0, str(root))
    if cpu:
        from cpu import backend
        pt_repro = backend()
    else:
        check(torch.cuda.is_available(), 'CUDA and compiled pointops_cuda required unless --cpu')
        from model.pointtransformer.pointtransformerlayer import pt_repro
    return pt_repro(*config(), c=3, k=3)


def predict(args):
    """Optional on a trusted installation with local weights and the exact paired template."""
    q, a = read_body(args.prepared)
    template, labels, ids, names = get_template(args.template, args.labels)
    import torch
    model = network(args.source, args.cpu)
    state = torch.load(args.checkpoint, map_location='cpu', weights_only=True)
    model.load_state_dict(state, strict=True)
    device = torch.device("cpu" if args.cpu else "cuda")
    model.to(device).eval()

    def pack(array):
        p = torch.from_numpy(np.ascontiguousarray(array)).to(device)
        return [p, p, torch.tensor([len(p)], dtype=torch.int32, device=p.device)]

    with torch.inference_mode():
        pred = model(pack(q), pack(template)).cpu().numpy()
    pred = points(pred, n=20480, bound=1.000001)
    blocks = np.stack([pred[labels == k] for k in ids]).astype('f4')
    np.savez_compressed(args.result, names=names, points=blocks, surface_sha256=cachekey(q, a))


def read_surface(path, mm=False):
    src = Path(path)
    check(src.stat().st_size <= 48*1024**2, 'Surface file too large')
    if src.suffix.lower() == '.json':
        check(not mm, 'SOMA files already use metres')
        data = json.loads(src.read_text())
        check(data['schema'] == 'soma.cloud.v1' and data['source'] == 'Surface'
              and len(data['groups']) == 1 and data['groups'][0]['name'] == 'Surface',
              'Only a raw surface may be prepared for inference')
        return points(data['groups'][0]['points'])
    return points(np.loadtxt(src) / (1000 if mm else 1))


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    for name in ['preview', 'prepare']:
        s = sub.add_parser(name)
        s.add_argument('surface', help='SOMA surface JSON or XYZ text in metres unless --mm')
        s.add_argument('--mm', action='store_true')
        if name == 'prepare':
            s.add_argument('matrix', help='JSON voxel to SOMA 4x4 affine in metres')
            s.add_argument('prepared')
        else:
            s.add_argument('cloud')
            s.add_argument('--bodyparts-demo', action='store_true')
    s = sub.add_parser('infer')
    s.add_argument('--cpu', action='store_true')
    for name in ['prepared', 'source', 'checkpoint', 'template', 'labels', 'result']:
        s.add_argument(name)
    s = sub.add_parser('export')
    s.add_argument('prepared')
    s.add_argument('cloud')
    s.add_argument('results', nargs='*')
    args = parser.parse_args()
    if args.command in ('preview', 'prepare'):
        p = read_surface(args.surface, args.mm)
        if args.command == 'preview':
            write_cloud(args.cloud, farthest(p), demo=args.bodyparts_demo)
        else:
            aff = transform(json.loads(Path(args.matrix).read_text()))
            normalize(p, aff)  # Reject unregistered outliers even if sampling could omit them.
            q = normalize(farthest(p), aff)
            check(len(np.unique(q, axis=0)) == BODY, 'Insufficient distinct float32 samples')
            np.savez_compressed(args.prepared, sample__input_points=q, voxel_to_soma_m=aff,
                                surface_sha256=cachekey(q, aff))
    elif args.command == 'infer':
        predict(args)
    else:
        q, aff = read_body(args.prepared)
        key = cachekey(q, aff)
        groups = []
        check(len(args.results) <= 4, 'At most four prediction bundles')
        for path in args.results:
            groups.extend(unpack(read_npz(path), key, aff))
        if groups:
            valid_names([name for name, _ in groups])
        write_cloud(args.cloud, denormalize(q, aff), groups)


if __name__ == '__main__':
    cli()
