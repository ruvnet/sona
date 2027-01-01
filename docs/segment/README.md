# ADR. Review original TotalSegmentator output beside its source

SOMA displays precomputed segmentations in the three linked planes and the rotatable slice locator. Inference runs separately on a workstation. The static viewer never uploads the NIfTI pair. A user can open an image and its matching original multilabel output in Imaging Studio, Open study, TotalSegmentator. Use only deidentified research files. The imported label table establishes a class vocabulary. It cannot verify patient identity, image provenance, model version or clinical accuracy.

## Use the viewer

Open `/#segments`. The first example shows actual TotalSegmentator output from a synthetic intensity volume. Select a label, move the crosshair and switch between model output and generated shapes. The switch preserves position. Label opacity at zero displays the source. On mobile, tap Labels to return to the list. Open MRI example to inspect the public MNI reference. The review worksheet exports label IDs, counts, volumes and edge flags alongside measurements. Keep exported files private.

## Local inference

Use the [official installation guide](https://github.com/wasserth/TotalSegmentator) in an isolated Python environment with compatible PyTorch and appropriate hardware. The browser does not install or execute Python. TotalSegmentator may request weights and sends anonymous usage statistics by default. Before processing use the official configuration option `send_usage_stats: false` in its JSON configuration, cache the official weights on the workstation and work offline. These commands use a fresh configuration directory, disable anonymous metrics and prefetch the ordinary CT and MRI models. Run only the appropriate modality. Choose new output names.

```sh
python -m pip install TotalSegmentator==2.18.0
export TOTALSEG_HOME_DIR="$(mktemp -d)"
python -c 'from totalsegmentator.config import setup_totalseg,set_config_key; setup_totalseg(); set_config_key("send_usage_stats",False)'
totalseg_download_weights --task total
totalseg_download_weights --task total_mr
TotalSegmentator -i ct.nii.gz -o ct_labels.nii.gz --task total --ml --device cpu
TotalSegmentator -i mr.nii.gz -o mr_labels.nii.gz --task total_mr --ml --device cpu
```

Keep the chosen model directory for offline use. Provide the matching NIfTI source and output. Each NIfTI 1 file must fit within 128 MiB before and after decompression. Use three dimensions, 2 to 1,024 samples per axis, an explicit transform and mm units. SOMA verifies matching dimensions, space code and affine agreement to within 0.01 mm or 1% of the minimum voxel spacing per axis, whichever is smaller. Sform takes precedence over qform. Oblique views use nearest voxel sampling. Label volumes use the native voxel count times the absolute determinant of the native affine in mm³, divided by 1,000. Volumes touching an image edge may be incomplete. SOMA rejects scaled or nonbyte labels, unsupported dictionaries, empty masks and mismatched grids. The label extension must fit inside the first 64 KiB and preserve the full 117 class CT or 50 class MR table. No spatial resampling of labels onto a different source is attempted. Some complete studies exceed these bounds. Do not truncate scans to fit them.

## Reproduce the two software examples

The examples contain no patient files. Versions used were Python 3.12, TotalSegmentator 2.18.0, PyTorch 2.6.0 CPU, nnU-Net 2.6.4, nibabel 5.5.0 and NumPy 2.3.5. The helper selects nnU-Net sequential inference because multiprocessing sockets are unavailable here. It changes no trained weights. CT used reduced 64 × 64 × 64 tiles after the original dimensions exceeded process memory. This changes the model field of view and is for the software fixture only. MRI used the default task 852 tile size. Both used the fast 3 mm models. The original MNI image has a known mm grid but lacks the units field, so the reference helper sets only its mm field. Local user files receive no such override.

```sh
python scripts/segment/phantom.py
totalseg_download_weights --task total_fast
totalseg_download_weights --task total_fast_mr
mkdir scratch-seg
cp dist/mri/segment-study.bin scratch-seg/ct.nii.gz
python - <<'PY'
import nibabel as nib, gzip
img=nib.Nifti1Image.from_bytes(gzip.decompress(open('dist/mri/t1.bin','rb').read()))
img.header.set_xyzt_units('mm')
nib.save(img,'scratch-seg/mr.nii.gz')
PY
SOMA_SMALL_TILE=1 python scripts/segment/sequential.py -i scratch-seg/ct.nii.gz -o scratch-seg/model.nii.gz --task total --ml --fast --device cpu --nr_thr_resamp 1 --nr_thr_saving 1
python scripts/segment/sequential.py -i scratch-seg/mr.nii.gz -o scratch-seg/mr-model.nii.gz --task total_mr --ml --fast --device cpu --nr_thr_resamp 1 --nr_thr_saving 1
node --test docs/segment/segments.test.mjs
sha256sum -c docs/segment/checksums.sha256
```

The packaged `segment-model.bin` and `segment-mr.bin` are the gzipped NIfTI outputs. Hardware and library differences can alter voxel predictions. The tests verify the pinned outputs, not model equivalence.

## Observed evidence

The CPU CT prediction phase took 8.37 seconds on this one analytical fixture. It produced 43 labels where 30 shapes were defined. There were 17 shared IDs, 26 extra and 13 absent, demonstrating why the model output must be checked. Per class Dice is twice the shared voxel count divided by the sum of the model and generated voxel counts. A high overlap on one shape does not certify other structures. The MNI MRI prediction phase took 3.85 seconds and produced one brain mask of 1,439,513 voxels. A separate reduced tile MRI experiment produced only 686,983 voxels and was discarded. No manual reference for this MR segmentation was available. These times exclude loading and preprocessing. None is a mobile speed or medical accuracy claim.

## Provenance

* [TotalSegmentator 2.18.0](https://pypi.org/project/TotalSegmentator/2.18.0/) wheel SHA256 `6bc8721786925bfd972bc772a530ff651a1254e0737be47d15cb938ac2dd339a`. Class names in dist/mri/classes.js adapt the official map_to_binary.py CT and MR maps. Retain dist/mri/TotalSegmentator-LICENSE.txt.
* [TotalSegmentator CT](https://pubs.rsna.org/doi/10.1148/ryai.230024). Official Dataset297_TotalSegmentator_total_3mm_1559subj release v2.0.0-weights SHA256 `0baa2c8de2975600eb31801dd5c1825cd2b356f794498659cf3348714c073394`.
* [TotalSegmentator MRI](https://doi.org/10.1148/radiol.241613). Official Dataset852_TotalSegMRI_total_3mm_1088subj release v2.5.0-weights SHA256 `6d0d0691e5b09c9faf3a70198ce0d0ccbb8ee1271a72af8f9452565c8df6461b`. No weights are included in the browser.
* [MNI ICBM 152 2009a reference](../../dist/mri/credit.txt). Copyright (C) 1993–2004 Louis Collins, McConnell Brain Imaging Centre, Montreal Neurological Institute, McGill University. Keep this notice with derived images.
