"""Offline checks use generated geometry. They never fabricate a model result for display."""
import pathlib
import sys
import tempfile
import json
from unittest import TestCase, main
from unittest.mock import patch

import numpy as np
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]/'scripts'/'depth'))
import dpt

A = np.array([
    [-.002, 0, 0, .317],
    [0, 0, .004, .101],
    [0, -.0025, 0, .297],
    [0, 0, 0, 1],
])


class DepthTests(TestCase):
    def test_source_voxel_order(self):
        # Voxel endpoints on axes 0 and 1 are reversed. Axis 2 stays forward.
        p = np.array([[0, 0, 0], [318, 258, 314], [159, 129, 157], [318, 0, 314]])
        expected = np.array([[1, 1, -1], [-1, -1, 1], [0, 0, 0], [-1, 1, 1]])
        world = dpt.project(p, A)
        np.testing.assert_allclose(dpt.normalize(world, A), expected, atol=1e-7)
        np.testing.assert_allclose(dpt.denormalize(expected, A), world, atol=1e-7)
        world = dpt.project(np.random.default_rng(1).uniform(0, [318, 258, 314], (4000, 3)), A)
        np.testing.assert_allclose(dpt.denormalize(dpt.normalize(world, A), A), world, atol=1e-7)

    def test_transform_failures(self):
        for a in [np.eye(4), A[:3], np.zeros((4, 4)), np.ones((4,4))*np.inf]:
            with self.assertRaises(ValueError):
                dpt.transform(a)
        with self.assertRaises(ValueError):
            dpt.normalize(np.full((33,3), .8), A)
        with self.assertRaises(ValueError):
            dpt.denormalize(np.full((10,3), np.nan), A)

    def test_fps_exact_against_brute_force(self):
        rng = np.random.default_rng(281)
        p = np.unique(rng.normal(size=(1121, 3)), axis=0)
        d = np.full(len(p), np.inf)
        j = int(np.argmax(((p-p.mean(axis=0))**2).sum(axis=1)))
        selected = []
        for _ in range(250):
            selected.append(j)
            d = np.minimum(d, np.sum((p-p[j])**2, axis=1))
            j = int(d.argmax())
        pts = np.concatenate((p, p[:33]))
        rng.shuffle(pts)
        np.testing.assert_array_equal(dpt.farthest(pts, 250), p[selected])
        with self.assertRaises(ValueError):
            dpt.farthest(pts, 1200)
        with self.assertRaises(ValueError):
            dpt.farthest(np.arange(30).reshape(-1, 3)*.01, 5)

    def test_checkpoint_shapes(self):
        mean, body, decoder = dpt.config()
        self.assertEqual(20480//np.prod(mean.stride), 16384//np.prod(body.stride))
        self.assertEqual(body.planes[::-1], decoder.planes)
        with tempfile.TemporaryDirectory() as td:
            labels = pathlib.Path(td)/'labels.json'
            template = pathlib.Path(td)/'template.npz'
            for n in [5, 20]:
                entries = {str(i): 'Test '+str(i) for i in range(n)}
                labels.write_text(json.dumps(entries))
                np.savez(template, mean_pc_np=np.zeros((20480,3)), mean_label_np=np.arange(20480)%n)
                _, selected, ids, names = dpt.get_template(template, labels)
                self.assertEqual(len(selected), 20480)
                self.assertEqual(names, list(entries.values()))
                self.assertEqual(ids, list(range(n)))
            labels.write_text('{"2":"bad"}')
            with self.assertRaises(ValueError):
                dpt.get_template(template, labels)

    def test_bound_prediction_contract(self):
        # Zero is a known center coordinate in the normalized frame.
        result = dict(names=np.array(['test']), points=np.zeros((1, 1024, 3)), surface_sha256='test')
        [(label, pts)] = dpt.unpack(result, 'test', A)
        self.assertEqual(label, 'test')
        np.testing.assert_allclose(pts[0], dpt.project(np.array([159, 129, 157]), A))
        for patch_data in [dict(names=np.array(['Surface'])), dict(surface_sha256='other'),
                           dict(points=np.zeros((2,1024,3))), dict(points=np.zeros((1,10,3)))]:
            with self.assertRaises(ValueError):
                dpt.unpack({**result, **patch_data}, 'test', A)

    def test_cli_in_memory_round_trip(self):
        with tempfile.TemporaryDirectory() as td:
            src, aff, profile, output = (str(pathlib.Path(td)/s)
                for s in ('surface.xyz', 'aff.json', 'prep.npz', 'cloud.json'))
            p = dpt.project(np.random.default_rng(62).uniform(0, [318,258,314], (17900,3)), A)
            np.savetxt(src, p*1000)
            pathlib.Path(aff).write_text(json.dumps(A.tolist()))
            with patch.object(sys, 'argv', ['dpt.py', 'prepare', src, aff, profile, '--mm']):
                dpt.cli()
            q, a = dpt.read_body(profile)
            self.assertEqual(q.shape, (16384,3))
            with patch.object(sys, 'argv', ['dpt.py','export',profile,output]):
                dpt.cli()
            data = json.loads(pathlib.Path(output).read_text())
            self.assertEqual(data['source'], 'Surface')
            self.assertEqual(len(data['groups']), 1)
            np.testing.assert_allclose(data['groups'][0]['points'], dpt.denormalize(q, a), atol=6e-7)
            np.testing.assert_allclose(dpt.read_surface(output), dpt.denormalize(q, a), atol=6e-7)
            with self.assertRaises(ValueError):
                dpt.read_surface(output, mm=True)
            data['source'] = 'BodyParts3D'
            pathlib.Path(output).write_text(json.dumps(data))
            with self.assertRaises(ValueError):
                dpt.read_surface(output)
            broken = dpt.read_npz(profile)
            broken['sample__input_points'][3,1] *= -1
            np.savez(profile, **broken)
            with self.assertRaisesRegex(ValueError,'checksum'):
                dpt.read_body(profile)


if __name__ == '__main__':
    main()
