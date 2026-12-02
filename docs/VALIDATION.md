# Validation

## Executed 2026-12-02

- Reworked the synthetic hypopharynx after comparing the normal endoscopic
  view, the postcricoid anatomy, and a close view of the esophageal inlet.
  In Chromium, the projecting epiglottis and shallow lateral recesses were
  visible in the frontal view. The inlet was occluded by the mesh there
  and became visible farther down the single posterior route. Advanced to
  the duodenum via this route and to the trachea via the larynx. The model
  simplifies the inlet and does not simulate opening during swallowing.
  [Normal hypopharynx and postcricoid region, Figure 1A–B](https://pmc.ncbi.nlm.nih.gov/articles/PMC6247097/pdf/#page=3) ·
  [Annotated close view of the inlet](https://furuhata.exblog.jp/36474984/)

- In Chromium, checked the transverse esophageal inlet and both piriform
  recess labels, advanced through the esophagus to the duodenum, and toggled
  the diaphragm in the overview. The gastric reference still showed 22
  sites after navigation, with the three retroflexed sites marked unavailable.
- Checked 21 synthetic junction exits at four roll angles using the model's
  mesh and branch selection. All exits were reachable in the tested conditions.
  At ±90° roll, the right upper lobe could be selected just before the junction
  and continued into once selected.
- Matched the codes in two local Chromium tabs, switched steering to PC with
  an arrow key, and confirmed both insertion and withdrawal from the phone
  view while PC steering stayed active. Verified the test for a fresh resume
  request and its relay. Physical tilt input still needs on-device verification.
- Loaded built-in CT case 4, moved 5 mm, and checked the route introduction in
  both languages. Confirmed that the air and suction controls are disabled.
  The full suites passed 29 JavaScript and 26 Python tests.

- Reproduced the jagged black patch near the left main bronchus at 101.6
  model units of insertion and 42° vertical bend. The patch was absent after
  rebuilding the partition. Visually checked the main, lobar and segmental
  forks represented in the model. The overlap regression test also checks
  that the airway wall retains its radius.
- At a fixed laryngeal viewpoint, observed the glottic gap widen and narrow
  as the folds moved. A paired phone browser tab rendered the same cycle.

- In local Chromium, verified pre-entry labels at the laryngeal and
  esophageal inlets, the main bronchi, right upper lobe and bronchus
  intermedius, and RB1–RB3. At the pharyngeal fork, a 180-degree roll
  reversed the vertical order of the inlet labels.
- Inspected the modeled folds and open glottis, advanced into the trachea,
  and confirmed the alternate entry into the esophagus. Automated tests
  cover closed and consistently wound edges with the synthetic folds,
  and separation of tilt and twist in the neutral phone frame.
- A rightward PC input moved existing landmarks left, and an upward
  input moved them down. The new sensor transform is pending physical
  iPhone and Android testing. The synthetic model's dimensions and motion
  await anatomical validation.

- In-app Chromium confirmed the left control panel and right scope view at
  desktop width and the view above the controls at a 390 px viewport.
  The Anatomy labels button hides and restores location and fork names.
  A paired phone browser tab received the labels and could toggle them
  independently. Physical phones were outside this check.

- The original Render deployment loaded in Chromium. In the local update,
  confirmed the wall at the simulated pharyngeal fork and navigated into
  the esophagus, back to the pharynx, and into the larynx and trachea. Mesh
  tests on representative overlaps and the prototype control-point
  centerlines check closure and edge winding. The rendering update awaits
  a separate deploy.

- On the Mac, verified the local HTTPS CLI using a temporary certificate
  trusted by the test client. The staged runtime files served both pages and
  JavaScript, exchanged a six-digit pairing code, and relayed motion and view
  state over HTTPS. The default loopback HTTP mode also passed.
- The Docker configuration limits the build context and copied files to
  runtime source and notices. The Render Blueprint specifies a Free Docker
  web service, manual deploys, and `/healthz`. The container build and the
  hosted Render environment have yet to be tested.
- The updated suites passed 22 Python and 15 JavaScript tests. Phone
  certificate trust and physical motion sensors remain pending.

- In two local Chromium tabs, confirmed QR generation, matching approval
  codes, the mirrored view changing during PC navigation without phone
  motion, and replacement of the existing pairing. The old view asked
  for a new QR, and the new Japanese phone view resumed mirroring.
- HTTP tests cover stale motion and view data, resumption in the same
  session, calibration generation, replayed sensor sequence numbers, and
  pairing expiration and replacement. Python passed 21 tests and
  JavaScript passed 15. Physical iPhone/Android sensor and network
  interruption tests remain pending.

- In-app Chromium reached all six training targets on the updated prototype.
  RB4 and RB6 were tested in Japanese. RB1, LB1+2, LB6, and the duodenum
  were tested in English. Target changes reset the starting position and
  score. Withdrawal from LB6 returned to the mouth and kept the result.
- During a duodenum task, the airway-entry warning appeared and the count
  rose to one. Returning to the pharynx cleared the warning, and correcting
  the route allowed completion with the count retained. The previous
  bronchoscopy run also confirmed the reciprocal esophageal warning.
- The fork preview changed from esophagus to larynx when steering changed
  in both language settings. Hiding the guide removed the anatomy name from the
  preview and retained the generic fork prompt. JavaScript tests cover the
  steering threshold at the pharynx and the lateral slots at a three-way fork.

- Navigation regression tests passed for unequal segment lengths, split
  movement over a junction, withdrawal and branch reselection, and both
  endpoints. The updated totals are 14 JavaScript and 18 Python tests.
- In-app Chromium confirmed a W key step of 0.8 model units, mouse-wheel
  insertion, a steady 216.8 at the synthetic duodenal endpoint during
  continued advance, and a return to 0.0 at the oral start. The training
  result remained reached during withdrawal. The display was checked in
  English and Japanese.

- Python suite passed 18 tests, including delivery of the learning module
  with a JavaScript content type. JavaScript suite passed 11 tests covering
  route targets, wrong-lumen entries, completion, and CT review behavior.
- In-app Chromium reached RB1 in Japanese after one wrong entry into the
  esophagus and withdrawal to the pharynx. Switching to English preserved
  the result. Selecting the duodenum cleared the result, returned to the
  mouth, and allowed a successful run with zero wrong entries.
- The reach rule uses the midpoint of a synthetic segment. Anatomical
  scoring and physical-device testing of the current build are pending.

## Executed 2026-12-01

- All seven supplied ZIP files passed `unzip -tq` full decompression/CRC checks.
- `python3 -m unittest discover -s tests -v`: 3 tests passed.
- Tests cover static allowlisting, denial of source/reference files, CSP,
  same-origin enforcement, PC approval, role-separated sensor/state access,
  and rejection of invalid orientation/simulation values.
- In-app Chromium visual smoke test: Japanese/English switching, keyboard
  insertion through oral cavity → pharynx → esophagus, QR rendering, matching
  six-digit approval, phone connection, and mirrored phone rendering passed.

## Not yet validated

- No specialist has validated anatomy, dimensions, branch angles, mucosal
  appearance, or procedural fidelity.
- Real-device visual/sensor QA on iPhone, Android, Safari, Chrome, Edge, Mac and
  Windows is pending. Motion sensors require an HTTPS deployment or local TLS setup.
- Three.js and QR are CDN dependencies; offline behavior is not supported.
- No load, latency, reconnection endurance, accessibility, or GPU baseline test
  has been run. The in-memory relay is not suitable for multi-instance hosting.
- Air/suction, J-turn, true collision, shaft mechanics and disease are placeholders
  or absent and must not be described as complete.

## Acceptance gate for anatomical assets

Record patient/case selection, source license, mask QC, mesh conversion,
topology checks, scale, coordinate registration, manual additions and reviewer
sign-off. Derived and hand-authored surfaces must remain distinguishable in a
machine-readable manifest.

## Future work

- **Hypopharynx and esophageal inlet.** Compare the transverse inlet and
  paired piriform recesses with multiple endoscopic views and specialist
  review. Check epiglottic and arytenoid shape, fork appearance, and opening
  during swallowing separately. [Normal hypopharynx, Figure 1A–B](https://pmc.ncbi.nlm.nih.gov/articles/PMC6247097/pdf/#page=3) ·
  [Esophageal inlet views, Figures 2.7 and 2.9](https://smasti.co.in/wp-content/uploads/2023/12/Endoscopy-Of-The-Upper-GI-Tract.pdf#page=42)
- **Synthetic overview and bronchi.** Cross-check the esophagus, stomach,
  liver and diaphragm positions and the directions of the segmental bronchi
  against cross-sections and external views. Review image orientation
  conventions and which anatomical variants to cover. [Thoracoabdominal atlas plate](https://www.anatomyatlases.org/atlasofanatomy/plate35/01thorabcavopenf.shtml) ·
  [Bronchial schematic and endoscopic views](https://bronchoscopy.org/resources/synopses-and-teaching-aids.pdf#page=28)
- **Gastric observation scoring.** Map the surface in the scope's view to
  the corresponding gastric site. Validate wall orientation and criteria
  for retroflexed views before reintroducing scoring.
- **CT airway mode.** Review where to show the test diameter. Confirm route
  sides and endpoints against CT coordinates and specialist review. Compare
  surface smoothing methods that preserve the lumen and existing paths.
- **Device controls.** Check vertical swipes, scrolling, address-bar resizing,
  recovery after lock or reconnection, and the steering handoff on iPhone
  Safari and Android Chrome. Measure latency and discarded input before
  considering feedback or a phone insertion readout. Compare trackpad
  inertia on a Mac with mouse-wheel movement.
- **Air, suction, and class preparation.** Revisit the disabled controls
  when their behavior is implemented. For classes using the Render demo,
  open it ahead of time to confirm startup and phone pairing.
