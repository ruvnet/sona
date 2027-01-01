# Photo fit suggestion

A dedicated classic worker receives a letterboxed 192 × 192 RGB thumbnail. It fetches a local MoveNet Lightning graph, weights and one TensorFlow.js WASM backend. It uses the CPU backend if WASM cannot start. All asset paths are relative to the same site. A first fit with SIMD requires 5,908,379 raw bytes including the worker. File names, input bytes and results stay on the device. There is no result cache. The caller can terminate a pending job with `stopSuggest()`. Replacing the image cancels the previous request. The single photo worker terminates on completion, error or a 12 second deadline.

The [MoveNet model card](https://storage.googleapis.com/movenet/MoveNet.SinglePose%20Model%20Card.pdf) documents its 17 outputs. The graph is [version 4](https://www.kaggle.com/models/google/movenet/tensorFlow2/singlepose-lightning/4), licensed under Apache 2.0, converted by Vladimir Mandic. [Attribution](../../dist/photo/pose/NOTICE.txt) includes third party licenses. The site serves the weights without the rest of the Human library.

The fit assumes one upright person facing the viewer. A score gate and broad geometric checks reject many seated, cropped, side or ambiguous subjects. The four primary handles estimate crown, soles and outer shoulder positions from keypoints and image proportions. Optional joint pairs use screen order. This is an editable visual estimate. Single pose models can choose one person from a group or mix landmarks. These scores are heuristics. They cannot establish identity, precise alignment, internal anatomy or medical findings.

If a browser cannot run the worker, a plain backdrop fallback evaluates a connected foreground silhouette with visible head, trunk and separated legs. It rejects clutter, multiple large components and cropped contours. A low confidence model result returns no suggestion even if a silhouette could be found.

## Checks

Run `node --test docs/photo/suggest.test.mjs` from the project root. The Node worker harness uses local file responses and the shipped JavaScript, graph and WASM binaries. The only saved example input is a test thumbnail derived from the bundled demonstration image. Its creation uses Pillow RGB conversion, a size 192 thumbnail centered over black, then gzip of the raw RGB bytes. The test checks a reference fit, a blank image, score gates, coordinate scaling, contour rejection and termination. No general accuracy or mobile timing estimate follows from this single example.

## Rebuild assets

From the project root, use an isolated temporary directory and the pinned npm packages.

```sh
root="$PWD"
out="$root/dist/photo/pose"
scratch=$(mktemp -d)
cp docs/photo/suggest-build/{entry.js,package.json,package-lock.json} "$scratch/"
cd "$scratch"
npm ci --ignore-scripts --no-audit --no-fund
./node_modules/.bin/esbuild entry.js --bundle --minify --platform=browser --format=iife --legal-comments=eof --outfile="$out/worker.js"
# Preserve the terminal space of two multiline diagnostic strings as escapes.
sed -i 's/ $/\\x20/' "$out/worker.js"
cp node_modules/@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm{,-simd}.wasm "$out/"
npm pack @vladmandic/human@3.3.6 --ignore-scripts --silent
echo "425e9c51dbbca0c8934362b170cb0d54c2529c11c654b3c03092b16e9d6ad3f7  vladmandic-human-3.3.6.tgz" | sha256sum -c -
tar xzf vladmandic-human-3.3.6.tgz package/models/movenet-lightning.json package/models/movenet-lightning.bin package/LICENSE
cp package/models/movenet-lightning.* "$out/"
cp package/LICENSE "$out/CONVERTER.txt"
cd "$root"
sha256sum -c docs/photo/suggest-build/checksums.sha256
```
