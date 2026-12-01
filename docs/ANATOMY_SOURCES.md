# Anatomy and image sources

Audit date: 2026-12-01. “Available” means locally readable, not automatically
approved for incorporation or redistribution.

| Source | Local finding | Structure/use | License finding | Decision |
|---|---|---|---|---|
| GastroHUN | `reference_data/GastroHUN/Labeled Images.zip` (8,834 JPG, 387 patient folders) and `official_splits.zip` (2 CSV) | 22 systematic stomach views and visual reference | No license inside either ZIP. Official repository LICENSE is CC BY-NC 4.0 and requires attribution; official text also requests article citation and permission for competitions. | Use labels/protocol in education UI with citation. Do not ship images or put derivatives under MIT. Recheck intended hosted use against NC terms. |
| HyperKvasir | 10,662 images, 23 classes; 7 upper-GI classes include z-line, pylorus and retroflex stomach | Mucosal appearance/reference landmarks | ZIP contains `license.txt`: CC BY 4.0 | Candidate visual reference. Any redistributed derivative needs attribution/change notice; no images included now. |
| AeroPath | 27 CTA subjects, 81 NIfTI files (CT, airway mask, lung mask per subject) plus README/license | Tracheobronchial geometry/centerline candidate | ZIP contains full CC BY 4.0 license | Strong Phase 1 candidate. Cohort was investigated for lung cancer and includes pathology; select and document a minimally distorted case with pulmonologist/radiologist review. Not a “normal” atlas by default. |
| BM-BronchoLC non-lung-cancer | 1,262 image paths excluding `__MACOSX`, plus annotations | Bronchial mucosa and landmarks | Figshare v3: CC BY 4.0, ZIP checksum matched | Visual reference candidate. Reconcile local counts with the paper before sampling. |
| UAAL clinical | 3,814 PNG, 10,330 annotations | Vocal folds, glottis and other upper-airway landmarks | Figshare v4: CC BY 4.0, ZIP checksum matched | Visual reference candidate based on nasopharyngoscopy. |
| UAAL visualization | 41 PNG + one Python script | Annotation QA examples | Figshare v4: CC BY 4.0, ZIP checksum matched | Annotation reference candidate. |
| SPL Abdominal Atlas | `reference_data/SPL-Abdominal-Atlas/abdomen-2016-09.zip` passed full ZIP CRC verification. Contains `Data/I.nrrd`, `Data/seg.nrrd`, and `Data/Model_13_stomach_and_duodenum.vtk`. | Reference for stomach and duodenum position and outer shape | The bundled `LICENSE.md` points to the 3D Slicer License. | Compare with TotalSegmentator. Endoscopic mucosal detail needs separate evidence. |
| BodyParts3D | `reference_data/BodyParts3D/isa_BP3D_4.0_obj_99.zip` is present. Full ZIP CRC check passed. | Potential oral, pharyngeal and laryngeal surface reference | DBCLS: CC BY 4.0 | Match OBJ IDs to the official parts list before selecting meshes. |
| TotalSegmentator v2.0.1 small | `../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip`, 3,244,617,817 bytes | CT + stomach, esophagus, trachea and duodenum masks across cases | No license file observed inside local ZIP; official dataset record is CC BY 4.0 | Best available source for GI continuity screening. Work read-only in the cardiac project; copy only selected, documented inputs to ignored local build storage. Masks are organ volumes, not validated luminal surfaces. |

## Evidence links

- GastroHUN paper: https://doi.org/10.1038/s41597-025-04401-5
- GastroHUN dataset: https://doi.org/10.6084/m9.figshare.27308133
- GastroHUN official license: https://github.com/Cimalab-unal/GastroHUN/blob/main/LICENSE.md
- HyperKvasir: https://doi.org/10.1038/s41597-020-00622-y
- AeroPath dataset: https://doi.org/10.5281/zenodo.10069289
- AeroPath paper: https://doi.org/10.1371/journal.pone.0311416
- BM-BronchoLC: https://doi.org/10.1038/s41597-024-03145-y
- BM-BronchoLC dataset: https://doi.org/10.6084/m9.figshare.24243670
- UAAL: https://doi.org/10.1038/s41597-025-06169-0
- UAAL dataset: https://doi.org/10.6084/m9.figshare.26342779
- TotalSegmentator: https://doi.org/10.5281/zenodo.10047263
- BodyParts3D: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
- SPL atlas: https://nac.spl.harvard.edu/publications/ct-based-atlas-abdomen

## Missing evidence and requested acquisitions

1. **A case-selection table for TotalSegmentator/AeroPath**, including scan ID,
   pathology notes where available, mask completeness, airway generation reached,
   and expert acceptance. Needed before calling any case “normal anatomy.”
2. **Expert-reviewed junction reference** (ideally de-identified CT/MRI with
   oral cavity, pharynx, epiglottis, glottis and esophageal inlet annotations).
   No supplied dataset supplies a single validated continuous junction model.

## Versioned license verification

The official [BM-BronchoLC v3 metadata](https://api.figshare.com/v2/articles/24243670/versions/3)
and [UAAL v4 metadata](https://api.figshare.com/v2/articles/26342779/versions/4)
list CC BY 4.0. All three local ZIPs matched their published MD5 checksums.
When publishing adapted assets, preserve attribution, link to the license,
and identify modifications.

