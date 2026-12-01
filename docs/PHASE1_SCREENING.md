# Phase 1 anatomy screening

See the [CT slice review](PHASE1_CT_REVIEW.md) for the follow-up visual checks.

The local screen covered all 102 TotalSegmentator small-subset cases and 27
AeroPath cases. It compared CT and mask grids and measured 6-connected components
and contact with scan boundaries. Image interpretation and specialist review are pending.

## Upper GI

Prioritize s0461 and s1336 (neck through pelvis) and s1369 and s1371 (whole
body). Their source metadata says `no_pathology`. Esophagus, stomach, duodenum,
and trachea masks are nonempty and individually form single components without
touching the scan boundary. Case s1389 failed the grid check.

| Case | Esophagus to stomach | Stomach to duodenum |
|---|---:|---:|
| s0461 | 3.000 mm | 2.598 mm |
| s1336 | 3 overlapping voxels | 429 overlapping voxels |
| s1369 | 3.000 mm | 247 overlapping voxels |
| s1371 | 75 overlapping voxels | 62 overlapping voxels |

Distances are minimum distances between voxel centers in whole-organ masks.
The gastroesophageal and gastroduodenal junctions still need CT slice review.
Use SPL for an independent comparison of the external stomach and duodenum
shape. The upper aerodigestive junction remains unvalidated.

## Airways

All 27 CT–mask grids matched. Fifteen masks had a single component and no
boundary contact. Case 4 was selected for a conversion trial from this group
at 0.676 × 0.676 × 0.500 mm spacing. Selection of a normal reference is pending
because the source includes patients undergoing lung cancer workup. [AeroPath paper](https://doi.org/10.1371/journal.pone.0311416)

The case 4 local OBJ uses RAS+ millimeters and includes 121,466 vertices and
243,176 triangles across one mesh component. It had zero boundary edges and
zero edges shared by more than two triangles. The extraction can cap mask
ends. Navigable branch coverage and correspondence with the CT remain to be
reviewed. See the JSON beside the OBJ for file provenance and processing.

## Reproduce locally

```sh
python -m pip install -r requirements-analysis.txt
mkdir -p assets/models/generated
python scripts/screen_anatomy.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --aeropath reference_data/AeroPath/AeroPath.zip \
  > assets/models/generated/screening.json
python scripts/screen_anatomy.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --gi-case s0461 --gi-case s1336 --gi-case s1369 --gi-case s1371 \
  > assets/models/generated/gi-adjacency.json
python scripts/screen_anatomy.py \
  --aeropath reference_data/AeroPath/AeroPath.zip --airway-case 4 \
  --obj assets/models/generated/aeropath-04-review.obj \
  > assets/models/generated/aeropath-04-review.json
python -m unittest tests.test_screen_anatomy -v
```

The export refuses to overwrite an existing OBJ. Choose a fresh filename for
repeat exports.
