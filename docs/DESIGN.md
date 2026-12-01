# Design

Status: Phase 0 runnable prototype, 2026-12-01.

## Boundaries

`src/anatomy.js` is a replaceable anatomy provider. It currently supplies
synthetic centerlines, radii, a directed branch graph, bilingual labels, and an
explicit `procedural-unvalidated` provenance record. A later builder may replace
these with optimized glTF surfaces generated from selected CT masks while
keeping controls and education state independent.

The renderer uses a 96° camera and a camera-mounted PointLight. It samples
the Catmull-Rom centerlines to construct a single interior wall surface from
the union of capsule volumes. Where the airway and digestive volumes overlap
downstream of the shared pharynx, the digestive volume is trimmed around the
airway to preserve the bronchial wall and leave a partition. The modeled
terminals are closed. Motion follows the centerline.
Physical wall contact, loop formation, friction, and tip deflection remain
outside the prototype. The shape is procedural and awaits anatomical review.

The synthetic larynx uses true vocal folds that meet anteriorly, a triangular
glottic opening, vestibular folds farther out and upstream, a curved epiglottis,
and paired arytenoid mounds. An atlas illustration and UAAL clinical frames
served as visual references. The pale medial edges widen apart during a
simplified breathing cycle while the anterior commissure stays fixed.
The finer grid resolves the fold edges, and local smoothing removes isolated
samples at tissue junctions. [UAAL paper](https://doi.org/10.1038/s41597-025-06169-0)

In the synthetic model, centerline-relative coordinates assign different
mucosal finishes to the esophagus, stomach, duodenum and trachea. Color,
roughness and shading normals show longitudinal striations, larger gastric
folds, transverse duodenal folds and tracheal rings with a smoother posterior
membrane. CT airway mode adds a generic mucosal finish to the CT-derived surface.
[HyperKvasir paper](https://doi.org/10.1038/s41597-020-00622-y)

Opening labels project centerline anchors into the scope view and use a
wall intersection check to omit occluded anchors. The phone controller
uses the abdominal simulator's device rotation matrix to resolve steering
and axial rotation in the calibrated phone frame.

The PC measures insertion along the Three.js centerline in model units.
The navigation module spends the remaining input distance on the selected
branch, and withdrawal walks back through the same history. The display
reports the current distance from the oral start and stops advancing at
either endpoint. The synthetic shape has no patient-scale calibration.

## Input mapping

Phone orientation delta maps roll → left/right bend, pitch → up/down bend and
yaw → scope shaft rotation. Values are clamped to ±60° for bend. This mapping
is intentionally separate from anatomy and is labelled as an educational
simplification. PC fallback supports mouse, keyboard and sliders.

## Pairing and synchronization

The relay design is adapted from the MIT-licensed abdominal simulator and its
cardiac successor. Each session has separate PC, invitation and probe tokens.
The invitation is placed in the URL fragment, a phone creates a short-lived
claim, and the PC approves a matching six-digit code. Sensor and simulation
state endpoints enforce roles. Sessions expire and live only in one process.
The phone renders the same scene from synchronized scope position and
breathing phase.

## Future colonoscopy

Anatomy providers are branch graphs with independent entry nodes. A future
transanal mode can add a separate `colon` graph and entry workflow without
changing the upper-GI/airway graph or relay protocol.

## Reuse record

- Abdominal simulator: session isolation, approval handshake, orientation
  permission/calibration pattern, security headers, responsive dark clinical UI.
- Cardiac simulator: modular relay separation and state polling pattern.
- New here: lumen renderer, branch graph, insertion history, endoscope mapping,
  mirrored 3D state, gastric/airway observation scaffolds.

