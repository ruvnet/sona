"""Convert local posed meshes into a SOMA illustration. Does not run a model.

Input is one triangle OBJ per named FASCIA surface in a common right/up/toward
camera coordinate frame. OBJ is a SOMA interchange convention, not an
advertised or assumed API of the authors. Local files stay local.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import sys
import tempfile

LIMIT_BYTES = 128 * 1024 * 1024
LIMIT_VERTICES = 500_000
LIMIT_TRIANGLES = 1_000_000
LIMIT_GROUPS = 290
DECIMAL = re.compile(r"[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?", re.ASCII)
INDEX = re.compile(r"(-?[0-9]+)(?:/(?:-?[0-9]+)?(?:/-?[0-9]+)?)?")


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def parse_surface(path, scale, remaining):
    require(path.is_file(), 'Expected a local OBJ file')
    digest = hashlib.sha256()
    vertices, faces = [], []
    with path.open('rb') as source:
        while line := source.readline(8193):
            remaining[0] -= len(line)
            require(remaining[0] >= 0 and len(line) <= 8192, 'OBJ input exceeds limits')
            digest.update(line)
            row = line.split(b'#', 1)[0].split()
            if not row or row[0] in {b'vn', b'vt', b'o', b'g', b's', b'usemtl', b'mtllib'}:
                continue  # Never open linked textures or material files.
            tags = [v.decode('ascii') for v in row]
            if tags[0] == 'v':
                remaining[1] -= 1
                require(remaining[1] >= 0, 'Mesh exceeds 500,000 vertices')
                require(len(tags) == 4 and all(DECIMAL.fullmatch(s) for s in tags[1:]),
                        'Expected OBJ vertices with three coordinates')
                point = [float(s) * scale for s in tags[1:]]
                require(all(math.isfinite(v) and abs(v) <= 10 for v in point),
                        'Check surface units and origin')
                vertices.append([round(v, 7) for v in point])
            elif tags[0] == 'f':
                remaining[2] -= 1
                require(remaining[2] >= 0, 'Mesh exceeds 1,000,000 triangles')
                require(len(tags) == 4, 'Triangulate all surfaces before import')
                face = []
                for token in tags[1:]:
                    match = INDEX.fullmatch(token)
                    require(match, 'Expected integer face indices')
                    idx = int(match.group(1))
                    index = idx - 1 if idx > 0 else len(vertices) + idx
                    require(0 <= index < len(vertices), 'Face references an absent vertex')
                    face.append(index)
                require(len(set(face)) == 3, 'Repeated face corner')
                a, b, c = [vertices[k] for k in face]
                u, v = ([p - q for p, q in zip(pt, a)] for pt in [b, c])
                require(any(u[i] * v[i-1] != u[i-1] * v[i] for i in range(3)),
                        'Degenerate triangle')
                faces.append(face)
            else:
                raise ValueError('Only triangle OBJ geometry is supported')
    require(vertices and faces, 'Expected a nonempty triangular surface')
    return vertices, faces, digest.hexdigest()


def convert(surfaces, units, revision):
    require(units in ('m', 'mm'), 'Supply m or mm')
    require(re.fullmatch(r'[0-9a-fA-F]{64}', revision), 'Supply the model SHA256')
    require(0 < len(surfaces) <= LIMIT_GROUPS, 'Use 1 through 290 structures')
    groups, unique, hashes = [], set(), []
    remaining = [LIMIT_BYTES, LIMIT_VERTICES, LIMIT_TRIANGLES]
    for surface in surfaces:
        name, sep, filename = surface.partition('=')
        require(sep and filename and re.fullmatch(r'[a-zA-Z][a-zA-Z0-9 ,()._\-]{0,62}', name),
                'Use --surface "Anatomical name=path.obj"')
        require(name == name.strip() and name.casefold() not in unique, 'Duplicate or unclear name')
        unique.add(name.casefold())
        vertices, faces, digest = parse_surface(Path(filename), 1 if units == 'm' else .001, remaining)
        groups.append({'name': name, 'vertices': vertices, 'faces': faces})
        hashes.append(digest)
    for axis in range(3):
        low = min(p[axis] for group in groups for p in group['vertices'])
        high = max(p[axis] for group in groups for p in group['vertices'])
        require(high - low < 6, 'Use a single body within six metres in each direction')
    return {'schema': 'soma.anatomy.v1', 'source': 'FASCIA', 'groups': groups,
            'provenance': {'paper': 'arXiv:2611.29970', 'checkpointSha256': revision.lower(),
                           'inputSha256': hashes, 'inputUnits': units,
                           'coordinates': 'right up toward camera in metres',
                           'assertion': 'Declared by the exporter. Inference was external and is unverified.'}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--surface', metavar='NAME=FILE.obj', action='append', required=True)
    parser.add_argument('--checkpoint-sha256', required=True,
                        help='Digest for the model used to generate the posed meshes')
    parser.add_argument('--units', choices=('m', 'mm'), required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    try:
        require(args.output.suffix.lower() == '.json', 'Use a .json output name')
        result = convert(args.surface, args.units, args.checkpoint_sha256)
        # Complete serialization before creating the final file. Refuse to replace any file.
        with tempfile.TemporaryDirectory(dir=args.output.parent) as tmp:
            path = Path(tmp) / 'soma.json'
            with path.open('w', encoding='utf-8') as output:
                json.dump(result, output, allow_nan=False, separators=(',', ':'))
            require(path.stat().st_size <= 48 * 1024 * 1024, 'Reduce mesh density to fit a 48 MiB file')
            args.output.hardlink_to(path)
    except (ValueError, OSError) as err:
        print(f'Cannot export surface data. {err}', file=sys.stderr)
        return 1
    print(f"Exported {len(result['groups'])} posed surfaces. Origin declared by the operator.")
    return 0


if __name__ == '__main__':
    sys.exit(main())
