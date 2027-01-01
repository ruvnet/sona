# ADR 24 | Publish a reproducible standalone snapshot

Accepted 1 January 2027.

The public repository is ruvnet/sona. The product and its existing URLs retain the SOMA name. The source is SOMA 13 at site commit `c5ced757ff7a4748675f9f163bafe2e471965d61`. The release omits hosting metadata, credentials, repository history and local study inputs.

## Distribution

The 14,848,852 byte ONNX runtime exceeded the upload transport capacity. The adapter ZIP already contains the identical runtime. Keep one copy. Run `python3 scripts/prepare.py` before serving or packaging. It verifies the entry length before extraction and its SHA256 before writing. It refuses to replace a mismatched local file. This adds one preparation step and keeps the deployed JavaScript unchanged.

The prepared dist tree has 189 files. Compare against the release manifest with `sha256sum -c docs/release.sha256` from the root. The manifest detects drift relative to this checkout. It provides no independent signature.

## Tests

The original differential benchmarks depend on site commit `10827b8b8604b02038a2c95ad91c0af71c343b8e`. Preserve the five reference modules and the original file sizes in [baseline](baseline/). They stay outside the served directory. The test runner generates independent synthetic scans on each run using pydicom and SimpleITK.

## Rollback

For a failed local build, restore a clean checkout of the known release and repeat preparation and verification. GitHub publication leaves the existing hosted site unchanged.
