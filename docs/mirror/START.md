# SOMA 7 local research adapters

Use the hosted [Body Mirror](https://soma-ruv-atlas.ruv.chatgpt.site/mirror.html) or [Scans](https://soma-ruv-atlas.ruv.chatgpt.site/#segments). The viewer performs its processing in the tab. The external tools have their own requirements, model terms and usage reporting. Read the relevant instructions before installing software. Work with consented, deidentified research inputs on a trusted computer. Output geometry and scans can contain identifying information. These tools have no validated diagnostic use.

This download includes CLI scripts, sample data, attribution, format specifications and the ONNX web runtime for the InstantHMR CLI. Trained weights and complete third party source trees are separate. Extract the archive into a new folder. Use the extracted folder as the working directory for the commands in the guides. The complete rendering test harness and test dependencies are in the site source, outside this adapter download.

1. [InstantHMR](docs/instant/README.md) runs in the viewer or offline. Download the two verified files using the included models.py and follow the local example. A copy of the demo geometry is in dist/mirror/instant/example.json.
2. [SAM 3D Body](docs/sam/README.md) exports an external MHR fit. Requires approved Meta checkpoints and a CUDA computer. Load the resulting JSON with Import.
3. [FASCIA](docs/fascia/README.md) prepares a candidate model input and converts externally posed OBJ meshes. Trained inference is unavailable here.
4. [DeformingPointTransformer](docs/depth/README.md) prepares a registered depth surface and supports an external model. Trained inference needs a matching checkpoint, template and coordinate transform. The example in dist/mirror/depth/example.json is an atlas.
5. [TotalSegmentator](docs/segment/README.md) covers CT and MRI inference on a workstation. The viewer imports original NIfTI images with matching multilabel outputs. Test using examples/synthetic.nii.gz and examples/predictions.nii.gz. Compare against the independent generated shapes inside Scans.

For a local smoke test without large downloads run the following commands in the extracted folder with Node 24 and Python 3.12.

```sh
node scripts/fascia/prepare.mjs dist/mirror/instant/example.json input.json
python -B docs/sam/test_export.py
python -B docs/depth/test_dpt.py
```

The two Python tests require NumPy, Pillow and SciPy. The SAM test uses synthetic interfaces. Input preparation alone provides no anatomical inference. See docs/ADR-SOMA.md for evidence and limitations.
