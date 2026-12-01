# Upper aerodigestive junction review

[日本語版](PHASE1_UPPER_JUNCTION_JA.md)

The local BodyParts3D 4.0 IS-A archive yielded 2,234 named OBJ headers.
Twenty structures were assembled in their original atlas millimeters,
including the tongue, mandible, palatine bones, pharyngeal constrictors,
hyoid, epiglottis, laryngeal cartilages, vocal ligaments, trachea and esophagus.
Two duplicate files with identical vertices and faces were excluded. The
archive name search yielded no separate mesh for the oral cavity,
oropharynx, hypopharynx, glottis, vocal fold, or soft palate. The selected
meshes have not been registered to any of the CT cases.
[DBCLS source and parts list](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html)
· [License and attribution](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)

| Case | Tracheal label to superior scan end | Esophageal label to superior scan end |
|---|---:|---:|
| s0461 | 30.0 mm | 22.5 mm |
| s1336 | 19.5 mm | 18.0 mm |
| s1369 | 292.5 mm | 288.0 mm |
| s1371 | 27.0 mm | 22.5 mm |

Distances are between superior voxel centers along the canonical scan axis.
Prioritize s1369 for upper-airway work because of the superior coverage.
The sagittal review and axial slices 353, 361, 373 and 385 show air above the
existing tracheal mask without corresponding label coverage. The oral-to-airway
and oral-to-esophagus junctions still require segmentation and verification.

```sh
python scripts/review_upper_junction.py \
  --bodyparts reference_data/BodyParts3D/isa_BP3D_4.0_obj_99.zip \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --case s0461 --case s1336 --case s1369 --case s1371 --neck-case s1369 \
  --obj assets/models/generated/bodyparts3d-upper-junction-reference.obj \
  --neck-png assets/models/generated/s1369-upper-junction-ct.png \
  > assets/models/generated/bodyparts3d-upper-junction-reference.json
python -m unittest tests.test_screen_anatomy -q
```

Use a fresh OBJ filename when repeating the export. The assets are for local
review and remain outside the browser simulator.

## Seeded air components in s1369

The extractor uses the CT on its canonical 1.5 mm grid, a fixed review crop,
and three manually selected seeds. It labels voxels at or below −700, −500,
and −300 HU using both face-only (6) and face/edge/corner (26) connectivity.
It applies no morphological closing, gap filling, or cross-case registration.
[TotalSegmentator v2.0.1 small dataset and attribution](https://doi.org/10.5281/zenodo.10047263)

| Candidate at −500 HU, 6-connected | Voxels | Axial slices (zero-based) | Crop boundary |
|---|---:|---:|---|
| Lower | 1,468 | 345–363 | Inferior |
| Upper | 313 | 367–396 | None |
| Superior | 571 | 396–411 | Superior and anterior |

The lower component overlaps the original tracheal label at 965 voxels and
is separate from the upper component in all six settings. At the export
settings, the nearest lower and upper voxel centers are 12.816 mm apart.
The upper component has no voxel overlap with the original esophageal mask
at those settings. The upper and superior seeds share a component at −500 HU
with 26-connectivity and at −300 HU with either connectivity. Their apparent
link depends on the extraction settings. The measured separation describes
sampled air within the crop. Anatomical identity, patency, and the connection
to the oral cavity and esophageal inlet still require specialist review and
additional segmentation evidence.

```sh
mkdir -p assets/models/generated
python scripts/extract_upper_air_components.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --out assets/models/generated \
  > assets/models/generated/s1369-separate-air-components.json
python -m unittest tests.test_screen_anatomy -q
```

Use an empty output directory for a repeat export. The OBJ stores three
separate surfaces in native CT RAS+ millimeters, including caps produced by
meshing the thresholded mask. The PNG shows the masks over CT slices. The
JSON records the crop, seeds, sensitivity results, distances, and mesh counts.
All three files remain local under `assets/models/generated/`.

A second extraction produced byte-identical OBJ, PNG, and JSON files. The
mesh group counts and face indices matched the report, and the PNG passed
image verification. The Python suite passed 15 tests and the airway review
JavaScript suite passed 8 tests.

### Axial gap and crop sensitivity

The original crop contains no voxels at or below −300 HU on axial slices
364–366. In the expanded crop (IJK half-open bounds 107–166, 104–178,
339–418), those slices contain 75, 65, and 51 voxels at or below −500 HU.
None of those voxels belong to either seeded component at −500 HU with
6-connectivity. Neither original tracheal nor esophageal label intersects
those three slices in either crop.

| Crop | Lowest shared threshold, 6-connectivity | Lowest shared threshold, 26-connectivity |
|---|---:|---:|
| Original | −32 HU | −43 HU |
| Expanded | −90 HU | −98 HU |

At each first shared threshold, the shared component touches all six crop
faces. Raising the threshold creates a large component whose extent depends
on the crop. This provides insufficient evidence for a traversable lumen in
`s1369`. The analysis produces a report only, and model integration remains
pending.

```sh
python scripts/review_upper_air_gap.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  > assets/models/generated/s1369-upper-air-gap.json
```

### Comparison cases from the full archive

The local archive contains 102 CT scans. Of these, 78 had both aligned,
nonempty trachea and esophagus masks and could be ranked by scan coverage.
The inventory excluded 23 scans for an empty required mask and one for a
grid mismatch.

| Case | Tracheal label to superior scan end | Esophageal label to superior scan end |
|---|---:|---:|
| s1123 | 297.0 mm | 285.0 mm |
| s1369 | 292.5 mm | 288.0 mm |
| s1384 | 289.5 mm | 294.0 mm |
| s1397 | 289.5 mm | 283.5 mm |

Sagittal and axial CT plates with both source masks were generated for the
three additional cases. The ranking measures the scan extent only. Lumen
extraction and specialist review of the new cases are pending.

```sh
python scripts/review_upper_junction.py --ct-inventory \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  > assets/models/generated/upper-junction-ct-inventory.json
```

The updated Python suite passed 16 tests, including the gap and inventory
checks. The airway review JavaScript suite passed 8 tests.

### Tracheal-seeded comparison

The same procedure was applied to four cases. The seed is a voxel at or
below −700 HU within the uppermost 12 mm of the tracheal label, chosen on the
most superior eligible slice and nearest that slice's label median. The
component was measured with both 6- and 26-connectivity at −700, −500, and
−300 HU. Each run was repeated after expanding the crop by 12 mm on every
side. Reach is measured along the canonical superior axis from the label's
uppermost voxel center to the component's uppermost voxel center.

| Case | −700 HU, 6 | −500 HU, 6 | −500 HU, 26 | −300 HU, 6 |
|---|---:|---:|---:|---:|
| s1123 | −1.5 mm | −1.5 mm | 94.5 mm* | 94.5 mm* |
| s1369 | 13.5 mm | 15.0 mm | 15.0 mm | 15.0 mm |
| s1384 | 21.0 mm | 21.0 mm | 21.0 mm | 22.5 mm |
| s1397 | 15.0 mm | 15.0 mm | 15.0 mm | 16.5 mm |

\* The component reaches the superior crop boundary. The value increases to
106.5 mm in the expanded crop. The other table entries stay the same.

In `s1123`, the tracheal seed at `[147,170,345]` and a separate upper seed
at `[146,182,356]` first share a component at −642 HU with 26-connectivity in
both crops. The corresponding 6-connectivity cutoffs are −306 HU in the
reference crop and −330 HU in the expanded crop. The focused CT plate shows
the two components at −500 HU with 6-connectivity, with the source tracheal
mask alongside them. The strong dependence on the neighborhood and crop
allows prioritizing this case for inspection. The data still need review for
anatomical identity, continuity through the vocal folds, and finite diameter
clearance. The esophageal inlet and oral route were outside this measurement.

```sh
python scripts/compare_upper_air_extension.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --s1123-plate assets/models/generated/s1123-upper-air-seed-review.png \
  > assets/models/generated/upper-air-extension-comparison.json
```

The output was checked for all 48 measurements and the six CT panels. The
Python and airway review JavaScript suites passed 17 and 8 tests respectively.

### Spherical tip clearance in s1123

The two previous crops were tested along with versions limited to axial
slices 337–359. Routes joined the superior seed to either the previous
tracheal seed or an additional seed inside the tracheal label at
`[148,179,339]`. A sphere was swept along each face-adjacent voxel-center
edge, using the distance to closed background voxel boxes. Tangency was
rejected. Passing paths were checked with the existing segment verifier.

| HU cutoff | Full reference crop | Full expanded crop | Both axial slabs |
|---|---|---|---|
| −700, −500 | No face-connected path | No face-connected path | No face-connected path |
| −330 | No face-connected path | Passes with a 1.4 mm sphere | No face-connected path |
| −306, −300 | Passes with a 1.4 mm sphere | Passes with a 1.4 mm sphere | Passes with a 1.4 mm sphere |

No path was found for diameters 1.5–5 mm at the tested values in any
crop. At −330 HU the expanded crop produced a 321 mm path from the
interior start and passed through axial slices above the target, including
slices 415–417. The result disappears when restricting the axial extent.
At −306 and −300 HU, the 1.4 mm route from the interior start measured
48 mm in both slab runs. The report also records which edges of those
paths reject a 1.5 mm sphere.

The measurements apply to this CT threshold, grid, and path family. The
1.4 mm result is smaller than the 1.5 mm voxel spacing. Shaft curvature,
subvoxel anatomy, and clinical patency remain outside this geometric test.
The routes remain local and are excluded from the simulator.

```sh
python scripts/review_s1123_tip.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  > assets/models/generated/s1123-upper-air-tip-clearance.json
```

The generated report was checked across all 360 diameter and crop
combinations. The Python suite passed 18 tests, including agreement between
the two edge checks on an anisotropic grid. The JavaScript suite passed
8 tests.
