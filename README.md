# SOMA | Body Explorer

[![SOMA anatomical atlas with an animated skeleton overlay](docs/art/atlas.svg)](https://soma-ruv-atlas.ruv.chatgpt.site/)

[Open the atlas](https://soma-ruv-atlas.ruv.chatgpt.site/) · [Imaging Studio](https://soma-ruv-atlas.ruv.chatgpt.site/#imaging) · [Signals](https://soma-ruv-atlas.ruv.chatgpt.site/#signals) · [Architecture decisions](docs/decisions.md)

SOMA 13 is a browser workspace for exploring anatomy, inspecting scans and recording device signals. Start with a structure in the atlas, follow a guided function, or inspect the same point across several views of a scan. The atlas, reference MRI and sensor traces are independent. SOMA does not register them to a person.

## Helix signal exchange

In this checkout, open `/#signals`. Stop a device recording and choose **Save for Helix**. Open it in the companion [Helix](https://github.com/ruvnet/helix) signal viewer. Select **Save for SOMA** there and **Open Helix file** here. Helix can also extract heart rate and resting heart rate separately from supported Apple Health and FHIR files.

Downloads are unencrypted. The viewer accepts at most 12,000 samples per trace. Imported files are unverified and never assigned to an anatomical structure. [ADR 26](docs/lab/ADR-26.md) describes the format and verification.

**For education and research only.** Clinical accuracy and diagnostic use have not been validated.

## Explore

| Workspace | Try this |
| --- | --- |
| [3D anatomy](https://soma-ruv-atlas.ruv.chatgpt.site/) | Search 1,531 named meshes across seven systems. Isolate a structure and rotate around it. |
| [Brain and pathways](https://soma-ruv-atlas.ruv.chatgpt.site/#functions/vision) | Step through vision or switch to memory. Animations illustrate function. |
| [Volume viewer](https://soma-ruv-atlas.ruv.chatgpt.site/#volume) | Select a point, choose **Tilt through this point**, then return to the original slice. |
| [Study lab](https://soma-ruv-atlas.ruv.chatgpt.site/#lab) | Build a local RVF index, retrieve similar slices and compare saved views. |
| [Body Mirror](https://soma-ruv-atlas.ruv.chatgpt.site/mirror.html) | Inspect a fitted body surface. Photo fitting estimates geometry. It cannot reveal internal anatomy. |
| [Signals](https://soma-ruv-atlas.ruv.chatgpt.site/#signals) | Start with a blank trace. Choose a supported device or open a CSI recording. |

[![Axial, coronal and sagittal views at the same MNI152 reference voxel](docs/art/planes.svg)](https://soma-ruv-atlas.ruv.chatgpt.site/#oblique)

The crosshairs mark one fixed voxel in the bundled T1 reference. [Rotate an oblique plane](https://soma-ruv-atlas.ruv.chatgpt.site/#oblique) to compare its interpolated intensity with the nearest source value. Use the [synthetic CT](https://soma-ruv-atlas.ruv.chatgpt.site/#obliqueCT) to experiment with contrast and slice spacing.

## Run locally

Use Python 3 from the repository root. The preparation step restores one verified ONNX runtime from the included adapter archive. It requires no network access.

```sh
git clone https://github.com/ruvnet/sona.git
cd sona
python3 scripts/prepare.py
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open [localhost](http://127.0.0.1:8080/). For hosting, serve the prepared `dist/` directory over HTTPS with the `application/wasm` MIME type. No application server or API key is required.

## Atlas rendering

Open Viewer settings to compare classic and material lighting. Auto quality adjusts GPU resolution during sustained motion and restores full resolution at rest. See [the paired renders and benchmark](docs/gpu/ADR-25.md).

## How signals work

Phone motion measures acceleration. Camera light samples green intensity. Only a compatible Bluetooth heart monitor supplies BPM. A USB receiver can send CSI amplitudes to RuField WASM. The browser cannot read WiFi CSI on its own. Imported files are unverified.

**Try disconnecting a sensor.** Capture stops on disconnect or after five seconds without fresh input following the first sample. A retained trace is labeled as recorded. No replacement readings are generated. Hardware, browser support and permissions vary. Physical sensor verification remains open.

SOMA processes study data in the browser. Use consented, deidentified inputs. Keep exports private, including images, measurements, session files and fitted geometry. Never commit personal scans or recordings.

## Verify the release

Use Node 24 and Python 3 with a virtual environment. The test runner builds synthetic CT and MR fixtures in a temporary directory and removes them on exit.

```sh
python3 -m venv .venv
. .venv/bin/activate
python3 -m pip install numpy pydicom SimpleITK
sh scripts/test.sh
```

The release run passed **226 tests** covering geometry, decoding, rendering, search, session integrity and device input handling. These are software checks. See [validation limits](docs/decisions.md), [development notes](DEVELOPMENT.md) and [research proposals](docs/research/clinical.md).

## Credits and terms

The header uses BodyParts3D, © The Database Center for Life Science, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The MRI figure uses MNI ICBM 152 nonlinear 2009a, Copyright © 1993–2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University. Both figures were adapted from bundled data with [the illustration script](scripts/art.py) using Pillow and NumPy.

Retain the [atlas credits](dist/models/CREDITS.txt), [MNI notice](dist/mri/credit.txt), [RuVector license](dist/search/LICENSE.txt), [RuField and RVF notices](dist/lab/NOTICE.txt), [SAM license](dist/mirror/instant/SAM.txt) and all other bundled notices. Components retain their respective terms. This repository grants no blanket license.
