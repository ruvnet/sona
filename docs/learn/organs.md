# Organ function cards

The lookup in `dist/learn/organs.js` uses the displayed names in `dist/models/index.json` and `dist/models/groups.json`. The first release covers 95 organ parts, 8 composite selections and 92 other structures. These counts describe selectable targets. A whole organ and its constituent parts count separately.

Each card gives one primary role and an example, mechanism or anatomical landmark. The family helps users browse. Some organs have several roles, such as digestion and hormone release in the pancreas. Each card links to a public reading through its `ref` key in `organRefs`. The source labels and URLs live alongside the content so the inspector and reviewers use the same list.

Descriptions explain typical human anatomy. The selected cardiac chambers depict internal spaces, while the wall selections show the surrounding tissue. Liver segment labels identify anatomical territories with a shared metabolic role. Composite selections can omit fine structures discussed in the text. No individual function, impairment or disease can be inferred from these cards.

Run `node --test docs/learn/organs.test.mjs` from the site root after changing model labels or references. The checks cover both directions of the name lookup, required text and source links. They do not verify live link availability, clinical accuracy or the geometry.
