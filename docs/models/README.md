# Atlas mesh pipeline

## Verify the published geometry

Run the following commands from this directory.

```sh
npm ci
node verify.mjs
```

Three.js decodes all 13 shipped GLBs and validates mesh IDs, labels, index ranges, triangle totals and coverage at both resolutions. The test checks full resolution bounds against the manifest, compares the relative positions of 77 named left and right pairs in the organ and nerve layers, and verifies all nine groups against their children. This checks file consistency. It does not establish clinical accuracy.

## Rebuild from the source archives

Use Python 3.12 with the Node dependencies installed above. Allow about 1 GB of temporary storage.

```sh
python -m pip install -r requirements.txt
python rebuild.py
```

The script fetches both archives from the Database Center for Life Science unless they are already present in this directory. It verifies the SHA256 digests recorded in the [credits](../../dist/models/CREDITS.txt). It takes labels, layer assignments and stable IDs from `index.json`, looks up the 2,180 source elements through `sources.json`, and copies `groups.json` to preserve combined selections. The script regenerates the 13 GLBs and the index in a separate `out` directory. It verifies their decoded geometry and compares their bytes with the published files. Review any differences before replacing model files.

Use `SOURCE_MODELS` to select another source manifest directory and `MODELS` to select a separate output directory. See the [decision record](ADR-models.md) for grouping choices and the [credits](../../dist/models/CREDITS.txt) for adaptations and licensing.
