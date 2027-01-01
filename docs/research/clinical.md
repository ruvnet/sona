# Which segmentation models should SOMA evaluate?

13 December 2026. Research review for SOMA. All model results below come from published work. We have not run these models in SOMA or evaluated any clinical cases.

## Decision

Start with a single research question. Can a reader measure whole liver volume more quickly on a complete adult abdominal CT with an editable candidate mask while maintaining agreement with an independent reference? Use TotalSegmentator as the first automatic comparator. Evaluate MRSegmentator separately when a specific MRI sequence and protocol are chosen. Keep model inference outside the browser for the first study.

SOMA currently measures a region selected by a user. The proposed experiment assumes a known anatomical target. It cannot establish disease detection, diagnostic accuracy or suitability for care. Dice measures how much two masks overlap. A perfect score of 1 means they match, even if both masks omit the same anatomy.

## Evidence by workflow

### TotalSegmentator for automatic CT contours

An independent 2026 study compared 67 healthy livers and 55 scans across 11 atypical groups. Mean Dice was 0.980 for the healthy group and 0.933 across the atypical cases. The polycystic liver subgroup scored 0.656. The small subgroups make the exact gap uncertain. Expert ratings exposed errors even when overlap was high. Evaluate volume bias and corrections separately for atypical anatomy. [Kleiß and colleagues](https://pubmed.ncbi.nlm.nih.gov/41581492/)

In the original 104 structure model, 1.5 mm and 3 mm inference achieved mean Dice of 0.943 and 0.840 respectively. Both scored 0.966 on the surface metric with a 3 mm tolerance. A coarse tolerance can hide a loss of precision. The original team reported less than 12 GB of system RAM and benchmarked with an RTX 3090. The current 117 class model needs its own evaluation. [Original CT study](https://pmc.ncbi.nlm.nih.gov/articles/PMC10546353/)

The maintainers list the default CT task under Apache 2.0 and support CPU and GPU execution. Some other tasks require separate licenses. Disable usage statistics and prefetch pinned weights before offline runs. Record the actual bytes, peak memory and runtime for the specific task. [Implementation and task terms](https://github.com/wasserth/TotalSegmentator)

### MRSegmentator for abdominal MRI

An independent 2025 comparison evaluated four methods on three previously unseen datasets spanning five MRI sequences. MRSegmentator performed best overall in that comparison. The model authors separately reported liver Dice of 0.82 to 0.96 and adrenal gland Dice of 0.56 to 0.69. Those ranges concern different organs and test data. The model is a candidate for abdominal MRI, with no evidence here for the bundled brain atlas. [Independent benchmark](https://pubmed.ncbi.nlm.nih.gov/41357685/) and [original model study](https://pubmed.ncbi.nlm.nih.gov/40767616/)

Version 1.2 incorporated NAKO data used for earlier external testing. Exclude those cases from independent evaluation of that version. The code provides a CPU option and GPU execution under Apache 2.0. The May 2024 weight archive is 1.2 GB under CC BY 4.0. Verify the exact release separately. [Version history](https://github.com/hhaentze/MRSegmentator/blob/master/utils/Readme.md), [implementation](https://github.com/hhaentze/MRSegmentator) and [archived weights](https://zenodo.org/records/11175217)

### nnInteractive and MedSAM2 for reader guidance

A 2026 study of 500 patients with confirmed pancreatic cancer at four centers compared different prompting methods. nnInteractive received one point from the reference tumor mask and scored 0.632 mean Dice. MedSAM2 received a central slice box and scored 0.585. Both had target location information. The protocol did not test repeated user corrections or finding previously unknown tumors. The adapted MSD TAGS system reached 0.703 with additional inputs and lost 0.025 when testing at centers excluded from training. [Study, methods and tables 2 to 4](https://www.mdpi.com/2072-6694/18/17/2836)

On an A100 in that study, nnInteractive used 102.35 million parameters and averaged 0.255 seconds per volume. MedSAM2 used 38.96 million parameters and averaged 4.968 seconds over 128 propagated slices. Parameter count alone would have predicted the wrong winner for speed. These are server GPU timings for that protocol. Browser and phone latency remain unmeasured.

The nnInteractive team recommends 10 GB of GPU memory. Its Apache 2.0 code ships separately from the 411 MB checkpoint under CC BY NC SA 4.0. Exclude these weights from commercial deployment unless separate rights are secured. MedSAM2 lists Apache 2.0 for its repository. Verify checkpoint terms before distribution. Its efficient CPU variant needs separate testing. [nnInteractive](https://github.com/MIC-DKFZ/nnInteractive), [official checkpoint](https://huggingface.co/MIC-DKFZ/nnInteractive/tree/main/nnInteractive_v1.0/fold_0) and [MedSAM2](https://github.com/bowang-lab/MedSAM2)

## Proposed experiment and acceptance criteria

1. Freeze the intended task, acquisition protocol, definition of liver boundaries, allowed user edits and clinically justified error limits before opening the test set. Establish sample size from pilot variability. Set aside independent centers, exclude overlapping patients and check for overlap with model training data.
2. Count every study at intake. The smallest example in the original CT runtime table contains 512 × 512 × 280 voxels. At 16 bits, this requires 140 MiB before headers, above the 128 MiB import limit in SOMA v3. Record rejected studies and their reasons. Never drop slices to make a scan fit.
3. Run a pinned model offline on approved, deidentified data. Check study association, orientation, dimensions, spacing, origin and physical coordinates before comparing masks. Reject mismatches. Test deliberate left and right swaps, shifted origins, clipped organs and missing slices. A matching grid alone cannot establish that two files belong to the same subject.
4. Use independent blinded contours with adjudication. Randomize manual and assisted reading order. Record initial and corrected masks, time including edits, failures, user overrides and reader disagreement. Report signed volume error in mL, absolute relative error, limits of agreement, Dice and the 95th percentile surface distance in mm. Include confidence intervals by patient, site, scanner, contrast phase and pathology.
5. Advance only if the prespecified agreement and time criteria hold on untouched sites and every critical failure is reviewed. Keep diagnostic claims out of the experiment. A detection study would also need negative cases and independent assessment of missed findings and false alarms.

The proposed study design draws on the [FDA quantitative imaging guidance](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/technical-performance-assessment-quantitative-imaging-radiological-device-premarket-submissions) and [separate guidance for detection](https://www.fda.gov/regulatory-information/search-fda-guidance-documents/clinical-performance-assessment-considerations-computer-assisted-detection-devices-applied-radiology). These documents do not establish regulatory status for SOMA.
