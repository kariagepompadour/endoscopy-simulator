# Phase 1 CT slice review

[Japanese](PHASE1_CT_REVIEW_JA.md)

Eight upper-GI plates show the two junctions in four TotalSegmentator cases.
One AeroPath case 4 plate contains a coronal and three axial views. The left
column shows the CT slice, and the right column overlays its source mask. GI
colors are cyan for esophagus, amber for stomach, and pink for duodenum. Cyan
marks the airway mask. The output metadata records the slice indices and
RAS+ coordinates in millimeters.

| Case | Visual check | Reviewer question |
|---|---|---|
| s0461 | Label separation is visible at both GI junctions. | Do the ends align with the expected cardia and pylorus? |
| s1336 and s1369 | Stomach and duodenum label overlap is visible. | Is the overlap at the pylorus or at another adjacent part of the duodenum? |
| s1371 | The labels meet or overlap at both GI junctions. | Can the luminal path be traced on consecutive CT slices? |
| AeroPath 4 | The trachea, carina and both main bronchi correspond to the airway mask in the displayed views. The mask also extends distally. | Which lobar and segmental branches are present, and are any distorted or missing? |

GI slice centers were selected by label-surface proximity. Specialist review
and consecutive slices are needed to place each junction and establish lumen
continuity. The upper aerodigestive junction was outside this review. The
plates are local CT-derived material under the ignored generated-assets directory.

## Consecutive axial slices

The follow-up pass exported nine axial slices per junction for all four GI
cases. Within 12 mm of the computed focus, the screen examined low-attenuation
voxels inside the union of the two labels at thresholds of −500 and −300.
It tested both 6- and 26-connectivity and checked whether a component reached
the non-overlapping portion of each label. Only the stomach–duodenum pair in
s1371 had a shared component under all four settings. Prioritize axial slices
340–348 for pylorus review. With the stricter setting (−500, 6-connectivity),
the 367-voxel component included 35 stomach-only voxels, 5 overlapping voxels,
and 327 duodenum-only voxels. The small contribution on the stomach side
warrants checking for label leakage and partial-volume effects. Collapsed or
fluid-filled segments can escape an air-oriented screen. Adoption into a
continuous lumen model remains pending.

## Comparison with SPL Abdominal Atlas

The original CT and segmentation grids matched. The atlas uses a single
stomach-and-duodenum label (13). Its largest 6-connected component contains
99.985% of the 68,541 labeled voxels. The reference OBJ extracted from that
component has 58,132 triangles. Its axis-aligned bounds in RAS millimeters
were within 0.63 mm of the corresponding coordinate bounds of the supplied VTK.
This comparison checks the overall bounds only.

The SPL combined label volume is 90.36 mL. The union of the corresponding
TotalSegmentator labels ranges from 213.09 to 731.01 mL across the four
candidates. These values reflect different subjects and potentially different
annotation coverage. With the stored values converted to HU by subtracting
1024, following the abdominal simulator's SPL conversion, 8.4% of voxels in
the SPL label were at or below −500 HU. The merged label provides an external
shape reference. Localization of the pylorus still uses s1371 as the first
review candidate.

```sh
python scripts/render_anatomy_review.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --case s0461 --case s1336 --case s1369 --case s1371 \
  --out assets/models/generated/review-gi
python scripts/render_anatomy_review.py --aeropath reference_data/AeroPath/AeroPath.zip \
  --case 4 --out assets/models/generated/review-airway
python scripts/render_anatomy_review.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --case s0461 --case s1336 --case s1369 --case s1371 \
  --gi-stack --out assets/models/generated/review-gi-stack
python -m unittest tests.test_screen_anatomy -v
```

To regenerate the SPL reference OBJ and comparison JSON, use a fresh OBJ
filename for repeat exports.

```sh
python scripts/review_spl_atlas.py \
  --spl reference_data/SPL-Abdominal-Atlas/abdomen-2016-09.zip \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --case s0461 --case s1336 --case s1369 --case s1371 \
  --obj assets/models/generated/spl-stomach-duodenum-reference.obj \
  > assets/models/generated/spl-stomach-duodenum-reference.json
```

## Lumen boundary sensitivity and airway routes

The GI sensitivity check seeded on both sides of each junction within 12 mm
of the review focus and traced low-attenuation components across the entire
label union. It repeated the check with interior seeds and a one-voxel
6-neighbor erosion of the union. The s1371 stomach–duodenum candidate survived
erosion at both thresholds but did not reach the largest low-attenuation
pocket in the stomach label. At −500 HU, 16 of its 46 stomach-only voxels
remained inside the stomach label after one erosion. The other seven sites
had no shared component in this check. The candidate remains limited to local
review.

Two central airway routes for AeroPath case 4 were traced using manually
selected mask seeds in the reviewed axial levels. Their grid lengths were
146.876 and 129.300 mm. Every point was checked against the source mask and
every step shared a voxel face. The shared-prefix endpoint does not locate
the anatomical carina. Branch naming and browser integration remain pending.

For a finite-tip check, a sphere was swept along each straight voxel-center
edge. The conservative clearance subtracts the half voxel diagonal and half the
step length from the smaller endpoint distance to a background voxel center.
Edges meeting the requested clearance are retained. Each passing route is also
checked against background voxel boxes by direct segment-to-box distances.
For diameters of 4, 5 and 6 mm, routes to both targets passed. At 7 and 8 mm,
the conservative graph search found no verified route. The lower bound on
the supported diameter of the two passing paths is about 6.42 mm. These
diameters are test inputs. The check applies to a spherical tip in a static
mask. Shaft geometry, bending, deformable tissue and clinical passability
require separate assessment.

```sh
python scripts/check_gi_lumen.py \
  --totalseg ../cardiac-ultrasound-simulator/data_src/Totalsegmentator_dataset_small_v201.zip \
  --case s0461 --case s1336 --case s1369 --case s1371 \
  > assets/models/generated/gi-lumen-sensitivity.json
python scripts/trace_airway.py --aeropath reference_data/AeroPath/AeroPath.zip \
  --case 4 --root 253,224,531 --target 219,182,340 --target 260,189,340 \
  > assets/models/generated/aeropath-04-central-routes.json
python scripts/trace_airway.py --aeropath reference_data/AeroPath/AeroPath.zip \
  --case 4 --root 253,224,531 --target 219,182,340 --target 260,189,340 \
  --diameter-mm 4 --diameter-mm 5 --diameter-mm 6 --diameter-mm 7 --diameter-mm 8 \
  > assets/models/generated/aeropath-04-tip-clearance.json
```

### Browser review

Run `python3 web_server.py` and open `http://127.0.0.1:8000/airway-review.html`.
Select `aeropath-04-review.obj` and `aeropath-04-branch-review.json` together
from `assets/models/generated/`. The view reads the files in the browser. WebGL
and access to the Three.js CDN are required for rendering. Select a diameter
then use the buttons or slider. Forward travel stops at the end of the
shared trunk until a branch is selected. Withdraw past that point to choose
again. Diameters without a verified route disable movement. The earlier
`aeropath-04-tip-clearance.json` still opens in fixed-route mode.

The manually selected review point lies on axial slice 359. It is a UI
waypoint whose exact relation to the carina is pending review. The common
path is 124.532 mm. Total route lengths are 146.876 and 153.636 mm. The
background-box check passed for both routes at 4, 5, and 6 mm. The in-app
browser test confirmed stopping for branch selection, advancing along
route 2 at 6 mm, switching to route 1 after withdrawal, and disabled
movement at 7 mm. The view follows precomputed paths. Free steering and
phone synchronization are outside this review page.

Drag inside the airway view or use the arrow keys to look around. **Center
view** restores the neutral direction. At the junction, bring a route marker
near the center and press Enter or select **Select aimed route**. The route
buttons and number keys remain available. Each marker is placed about 12 mm
along its verified path. Its correspondence with a bronchial opening is
pending review.

With the actual case files, browser testing confirmed highlighting route 2
with the right arrow, confirming with Enter and advancing, and highlighting
route 1 by dragging. Aiming keeps the camera on the current path position.

**Overview** shows the tip in yellow, the path up to that point in cyan,
and candidate paths in white over the translucent airway mesh. Drag or
use the arrow keys to orbit the view. Switch back to **Endoscope** at any
point to keep navigating from the same position. In Overview, use the
branch buttons or number keys at a fork. Browser testing with the actual
case confirmed branch choice and advancement in Overview, position
preservation when returning to Endoscope, withdrawal, and overview rotation.

### Navigation practice

Load the branch-capable JSON and select a target in **Navigation practice**.
The task starts at the beginning. An entry is recorded when the tip moves
past the branch point. Withdraw past that point to choose again after a
non-target entry. Reaching the target endpoint completes the task.
**Return to start** restarts the same task. **Free exploration** and changes
to the test diameter clear the current task. Results stay within the current
page.

This exercise covers route navigation in the case 4 review. Anatomical naming
and clinical scoring remain pending. Unit tests cover entry counting, retry,
and endpoint completion. On 2026-12-02 a full browser run loaded both case 4
files in a single operation and selected route 2 at 6 mm. Selecting route 1
left the counter at zero until advancement, which incremented it to one.
After withdrawal and selection of route 2, reaching the endpoint completed
the exercise and preserved the count. The warning and completion were shown
below the airway view. Switching languages preserved the completed result.

```sh
python scripts/trace_airway.py --aeropath reference_data/AeroPath/AeroPath.zip \
  --case 4 --root 253,224,531 --junction 234,186,359 \
  --target 219,182,340 --target 260,189,340 \
  --diameter-mm 4 --diameter-mm 5 --diameter-mm 6 --diameter-mm 7 --diameter-mm 8 \
  > assets/models/generated/aeropath-04-branch-review.json
```
