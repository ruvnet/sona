# ADR • Illustrating digestive and urinary motion

**Decision**  
Animate only an isolated copy of the selected atlas mesh. Keep the static atlas and all imaging data unchanged. The six loops explain direction and sequence. Playback duration, wave width, axis and displacement are visual choices. None convey physiological measurements or patient findings.

## Evidence and scope

| Structure | Observation illustrated | Deliberate simplification |
| --- | --- | --- |
| Esophagus | [NIDDK describes peristalsis after swallowing](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works). | A moving constriction with expansion ahead shows direction. The model omits the bolus and sphincters. |
| Stomach | [Gastric sensorimotor physiology](https://pmc.ncbi.nlm.nih.gov/articles/PMC10078602/) describes waves from the body toward the pylorus. | A single oblique wave approaches the outlet. No fluid mechanics or prediction of gastric emptying. |
| Left and right ureters | [Ureter physiology](https://www.ncbi.nlm.nih.gov/sites/books/NBK538339/) describes smooth muscle contractions transporting urine. | A descending wave follows each tube. The renal branches in these assets stay still. |
| Urinary bladder | [NIDDK explains storage and voiding](https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works). | The dome rises during filling and returns during emptying. No capacity, pressure or residual volume is inferred. |
| Gallbladder | [NIDDK describes bile storage and release with meals](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works). | The reservoir contracts, then refills while its upper end stays anchored. Duct flow is omitted. |

## Implementation

The implementation samples 52 planar cross sections of the displayed mesh once. Weighting contour segments by length limits the effect of uneven vertex spacing on the estimated centerline. A traveling cosine envelope moves the surface toward this centerline. Reservoirs instead use a height dependent taper around an anchor estimated from the mesh. Each frame applies an inverse transpose to the resting normals for lighting, with no extra geometry allocation. Every pose is evaluated from the original arrays, so seeking avoids accumulated error. Stopping or reaching a loop boundary restores positions and normals exactly.

The compact stomach and detailed right ureter use smaller amplitudes to keep thin triangles aligned with their vertex normals. Their resolution is inferred from triangle count. The stomach direction and ureter bounds depend on this atlas coordinate frame. Recheck them whenever replacing the assets. Coarse triangles can produce localized shading artifacts. This surface model cannot resolve luminal closure, wall stress, collisions with nearby organs or any diagnostic finding. No patient data enter the animation.

## Verification

Run `node --test docs/learn/cycles.test.mjs` in the project root with Node 24. The suite decodes both distributed GLBs with the bundled Three.js loader and meshopt decoder. It exercises all six selections through the engine, checking 41 poses per selection in each resolution. Tests cover motion direction, bounded displacement, normalized normals, face alignment on initially well aligned triangles, deterministic seeking, exact restoration and unchanged shared atlas buffers. They verify implementation behavior only. Clinical validation would require a separate intended use, evidence and review.

Removing the six registrations and the module import rolls back the feature without any change to atlas assets or imaging.
