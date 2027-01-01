# ADR. Use licensed, indexed meshes with two levels of detail

Accepted on 13 December 2026.

## Context and decision

The illustration is a visual reference. Rotation, clipping and isolation require geometry. The atlas uses 2,180 source elements from [BodyParts3D](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20130619/README_e.html). The 4.0 archive provides bones, vessels, muscles, selected viscera, brain, cranial nerves and skin. The five lung lobes come from [version 3.0](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/20110915/README_e.html). Every mesh maps to its constituent source IDs in [sources.json](../../dist/models/sources.json). See [credits](../../dist/models/CREDITS.txt) for licensing and changes.

Each system has a separate glTF binary. Each selectable structure keeps the same ID at both resolutions. A shared skin mesh prevents duplicate downloads. Meshoptimizer reduces the transfer size and decodes locally. Stored coordinates are quantized. Apply the glTF node transform before measuring or merging vertices.

## Organ and brain selection

The [index](../../dist/models/index.json) describes 1,531 meshes. The [groups manifest](../../dist/models/groups.json) preserves the IDs of the brain, heart, liver, colon, small intestine, both eyes and both lungs. Each combined view references child IDs and the union of their bounds. This lets the viewer select whole organs without duplicating geometry. Where an original source ID matches an existing group, the mesh ID starts with `part_`.

We combined the 106 brain elements into 93 individually selectable structures, retaining distinct side labels when supported. The heart has 13 parts, including four chamber cavities. Ventricular wall tissue appears as a single mesh. The lungs contain five lobes. The duodenum remains a separate selection outside the small intestine group for compatibility. Two overlapping liver surfaces were excluded, and the posterior right region is grouped to avoid uncertain segment labels.

## Consequences

| Resolution | Bytes with shared skin | Triangles |
| --- | ---: | ---: |
| Full | 23,877,020 | 4,218,203 |
| Compact | 8,659,484 | 1,230,689 |

Compact files reduce transfer by 64% and triangle count by 71%. These figures exclude the interface and MRI data. Simplification can obscure fine branches and change outlines. Full detail preserves more geometry for close inspection. Geometry checks identified four pairs of source labels with reversed sides and an ambiguous vessel fragment. The credits document the corrections. The tests validate structure and decodability. The anatomical correspondence has not undergone clinical review.

## Rollback and verification

Restore the viewer, all model files and the three JSON manifests together from a known good revision. Rebuild derived thumbnails if shapes or colors change. Follow the [pipeline instructions](README.md) to check all 13 binaries against the same set of 1,531 IDs and nine groups.
