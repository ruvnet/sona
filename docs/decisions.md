# Architecture decisions

The linked records preserve the reasons behind each release. Where historical instructions reference the original site history, follow ADR 24 for this repository.

| Records | Decision |
| --- | --- |
| [1 through 17](ADR-SOMA.md) | Common coordinates for atlas geometry, rendering, retrieval, imaging, measurements, function tours and photo fitting |
| [18](mri/ADR-MRI.md#adr-18-keep-the-primary-slice-visible-during-phone-inspection) | Keep the main slice visible on phones |
| [19](lab/ADR-19.md) | Separate sensor context from study analysis |
| [20](lab/ADR-20.md) | Compare previews and protect exported sessions |
| [21](volume/ADR-21.md) | Navigate from a reduced volume preview to source slices |
| [22](volume/ADR-22.md) | Sample oblique planes and preserve source values |
| [23](lab/ADR-23.md) | Require a device or file for every signal. This supersedes the original simulated Field example. |
| [24](ADR-24.md) | Reproduce the hosted release from a standalone Git checkout |
| [25](gpu/ADR-25.md) | Lighting by material and adaptive resolution during motion |
| [26](lab/ADR-26.md) | Exchange one unverified signal with Helix |

## Implementation records

* **Atlas** · [Model provenance](models/ADR-models.md) · [Motion](motion/ADR-motion.md) · [Search](search/ADR-search.md)
* **Rendering** · [Software fallback](cpu/ADR.md) · [Rasterization](raster/ADR.md) · [Performance](performance/ADR.md)
* **Studies** · [DICOM](dicom/ADR-DICOM.md) · [Decoder](decode/ADR-decode.md) · [Windowing](window/ADR-window.md) · [Sampling](slices/ADR-slices.md) · [Region growth](grow/ADR.md) · [Review](review/ADR-review.md)

## Validation limits

The tests compare known geometry, generated DICOM objects, implementation baselines and controlled device inputs. Browser previews cover phone layouts. Physical device testing, clinical validation and independent anatomical review remain open. No result establishes patient identity, a calibrated medical measurement or diagnostic performance.
