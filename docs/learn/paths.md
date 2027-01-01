# Guided anatomy tours

The explorer highlights one anatomical landmark per step. Each animation follows the explanation at a reading pace. Camera motion has no physiological speed or direction. Intermediate cells, vessels, relays and ducts may be omitted. These teaching examples do not measure function or predict clinical findings.

## How to read a highlight

Left and right follow the person in the model. The vision example follows fibers from the nasal half of the left retina. The thumb example follows a motor pathway that crosses in the medulla. Examples involving one ear pathway, adrenal gland, lung, thigh or kidney illustrate functions that involve both sides.

The atlas may show an entire region around a smaller center, as with the brainstem timing circuits, the anterior thalamic nuclei and the clock within the hypothalamus. Heart chamber shapes represent the spaces that contain blood. The selected muscle is an example of a tissue response.

The immunity tour compares sites of defense. The temperature tour contrasts responses to cold and warmth. The pressure changes on both sides of the heart overlap in time. The stress tour returns to the pituitary to illustrate feedback. Consecutive highlights in these tours need not have a direct anatomical connection.

## Sources by tour

The first link in each row appears in the explorer. The remaining links cover additional structures and mechanisms.

| Tour | Evidence |
| --- | --- |
| Seeing an object | [NCBI · Visual pathway](https://www.ncbi.nlm.nih.gov/books/NBK553189/) |
| Moving your thumb | [NCBI · Motor pathways](https://www.ncbi.nlm.nih.gov/books/NBK535423/), [Hand compartments](https://www.ncbi.nlm.nih.gov/books/NBK532942/) |
| Remembering a place | [NCBI · Hippocampus](https://www.ncbi.nlm.nih.gov/books/NBK575732/), [Episodic memory](https://pmc.ncbi.nlm.nih.gov/articles/PMC8170590/) |
| Brain fluid circulation | [NCBI · Brain ventricles](https://www.ncbi.nlm.nih.gov/books/NBK11083/), [Fluid circulation](https://www.ncbi.nlm.nih.gov/books/NBK560875/) |
| Locating a sound | [NCBI · Auditory pathway](https://www.ncbi.nlm.nih.gov/books/NBK532311/), [Auditory cortex](https://www.ncbi.nlm.nih.gov/books/NBK10900/) |
| Responding to stress | [Human stress hormones](https://pmc.ncbi.nlm.nih.gov/articles/PMC13553141/) |
| Staying warm | [NCBI · Body temperature](https://www.ncbi.nlm.nih.gov/books/NBK507838/) |
| Setting the body clock | [NCBI · The body clock](https://www.ncbi.nlm.nih.gov/books/NBK546664/) |
| The pupil reflex | [NCBI · Pupil reflex](https://www.ncbi.nlm.nih.gov/books/NBK553169/) |
| A trip through the heart | [NHLBI · Blood flow](https://www.nhlbi.nih.gov/health/heart/blood-flow), [Great vessels](https://www.ncbi.nlm.nih.gov/books/NBK547680/), [Gas exchange](https://www.nhlbi.nih.gov/health/lungs/breathing-benefits) |
| Inside a heartbeat | [NHLBI · The heartbeat](https://www.nhlbi.nih.gov/health/heart/heart-beats), [NHLBI blood flow](https://www.nhlbi.nih.gov/health/heart/blood-flow) |
| Taking a breath | [NHLBI · Gas exchange](https://www.nhlbi.nih.gov/health/lungs/breathing-benefits), [Breathing control](https://www.nhlbi.nih.gov/health/lungs/body-controls-breathing), [Lung anatomy](https://www.nhlbi.nih.gov/health/lungs) |
| From food to fuel | [NIDDK · Digestion](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works), [Portal vein](https://my.clevelandclinic.org/health/body/25048-portal-vein), [Glucose storage](https://www.ncbi.nlm.nih.gov/books/NBK525983/) |
| Digesting fats | [NCBI · Bile](https://www.ncbi.nlm.nih.gov/books/NBK542254/), [NIDDK digestion](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works) |
| After a meal | [NCBI · Insulin](https://www.ncbi.nlm.nih.gov/books/NBK525983/), [Insulin action](https://www.niddk.nih.gov/health-information/diabetes/overview/what-is-diabetes/prediabetes-insulin-resistance), [Digestion](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works) |
| Making urine | [NIDDK · Urinary tract](https://www.niddk.nih.gov/health-information/urologic-diseases/urinary-tract-how-it-works), [Kidney anatomy](https://www.ncbi.nlm.nih.gov/books/NBK482385/) |
| Defending the body | [NCBI · Immune organs](https://www.ncbi.nlm.nih.gov/books/NBK279395/) |
| Swallowing safely | [NIDDK · Digestion](https://www.niddk.nih.gov/health-information/digestive-diseases/digestive-system-how-it-works), [Airway protection](https://www.hopkinsmedicine.org/health/treatment-tests-and-therapies/fiberoptic-evaluation-of-swallowing), [Pharyngeal anatomy](https://www.ncbi.nlm.nih.gov/books/NBK549913/) |
| Where tears go | [NCBI · Tear drainage](https://www.ncbi.nlm.nih.gov/books/NBK531487/), [How tears work](https://www.nei.nih.gov/eye-health-information/healthy-vision/how-eyes-work/how-tears-work) |
| How the eye focuses | [National Eye Institute](https://www.nei.nih.gov/eye-health-information/healthy-vision/how-eyes-work), [Eye anatomy](https://www.nei.nih.gov/eye-health-information/healthy-vision/nei-for-kids/about-eye), [Human lens accommodation](https://pmc.ncbi.nlm.nih.gov/articles/PMC5846530/) |

## Verification

Run `node --test docs/learn/paths.test.mjs` from the project root. The checks cover unique landmark resolution in the published mesh and group indexes, source alignment, mobile copy length and selected anatomical sequences. They cannot establish clinical accuracy.
