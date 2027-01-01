# Brain function cards

Each entry in [neuro.js](../../dist/learn/neuro.js) matches a name in the [mesh index](../../dist/models/index.json) or the [Brain group](../../dist/models/groups.json). The set covers 93 structures in Brain, 36 other neural structures, the Brain overview and the pituitary gland. A family helps people browse. It describes one aspect of a structure with many roles.

Each card points to a reading in `neuroRefs` through its `ref` field. Those readings support the anatomy and physiology explanations. [Model provenance](../../dist/models/sources.json) is separate. Examples describe how multiple structures cooperate. They do not show measured activity, register an individual MRI to the model, or establish a diagnosis.

Left and right follow anatomical convention from the subject’s perspective. After the [optic chiasm](https://teachmeanatomy.info/head/cranial-nerves/optic-cnii/), each optic tract carries information about the opposite half of the visual field from both eyes. Some pathways and nuclei are described even when the model lacks a separate selectable mesh for them.

Run `node --test docs/learn/neuro.test.mjs` from the project root to check names, group membership, source links and laterality. The test checks link structure offline. Source interpretation and changes to the model still need human review.
