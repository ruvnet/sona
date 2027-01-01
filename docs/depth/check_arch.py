"""Test the upstream architecture with generated inputs and random parameters.
The outputs have no anatomical meaning and are never saved.
"""
from pathlib import Path
import sys
from time import perf_counter

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parents[2]/'scripts'/'depth'))
from dpt import network
from cpu import furthestsampling, interpolation

torch.set_num_threads(2)
torch.manual_seed(77)
probe = torch.tensor([[0., 0., 0.], [1., 0., 0.], [0., 2., 0.], [0., 0., 3.]])
n = torch.IntTensor([4])
assert furthestsampling(probe, n, n).tolist() == [0, 3, 2, 1]
assert torch.allclose(interpolation(probe, probe, probe, n, n), probe, atol=1e-6)
assert len(sys.argv) == 2, 'Supply an upstream source tree'
model = network(sys.argv[1], cpu=True).eval()

def pack(n):
    p = torch.rand(n, 3, dtype=torch.float32) * 2 - 1
    return [p, p, torch.IntTensor([n])]

with torch.inference_mode():
    body, template = pack(16384), pack(20480)
    begin = perf_counter()
    output = model(body, template)
    elapsed = perf_counter()-begin
    assert list(output.shape) == [20480, 3]
    assert np.isfinite(output.numpy()).all()
    print('Official DPT, random initialization, CPU point operations, PyTorch', torch.__version__)
    print('Parameters', sum(p.numel() for p in model.parameters()))
    print('Synthetic forward pass with finite output', list(output.shape), f'{elapsed:.3f} s')
    print('No trained weights. No predictions retained.')

# Exercise the optional loader through the complete command path using temporary
# files. The final cloud lives only for this unit test and has no anatomical use.
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json
from dpt import cli, transform, cachekey
with TemporaryDirectory() as directory:
    root = Path(directory)
    def path(name):
        return str(root/name)
    weights = path('random.pt')
    torch.save(model.state_dict(), weights)
    affine = transform(np.diag([.002, .002, .004, 1.]))
    q = body[0].numpy()
    np.savez(path('surface.npz'), sample__input_points=q,
             voxel_to_soma_m=affine, surface_sha256=cachekey(q, affine))
    np.savez(path('mean.npz'), mean_label_np=np.arange(20480)%5, mean_pc_np=template[0].numpy())
    (root/'labels.json').write_text(json.dumps({str(i): 'Test '+str(i) for i in range(5)}))
    args = ['dpt.py', 'infer', '--cpu', path('surface.npz'), sys.argv[1], weights,
            path('mean.npz'), path('labels.json'), path('result.npz')]
    with patch.object(sys, 'argv', args):
        cli()
    args = ['dpt.py','export', path('surface.npz'), path('test.json'), path('result.npz')]
    with patch.object(sys, 'argv', args):
        cli()
    result = json.loads((root/'test.json').read_text())
    assert [len(group['points']) for group in result['groups']] == [16384] + [4096]*5
    assert result['groups'][1]['name']=='Test 0'
print('Temporary synthetic checkpoint round trip passed. All test data discarded.')
