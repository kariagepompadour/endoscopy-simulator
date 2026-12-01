# Third-party notices

The current runnable prototype contains no patient images, CT volumes, or
dataset-derived meshes. `reference_data/` is deliberately excluded from Git.

- Three.js is loaded at runtime from jsDelivr, pinned to `three@0.170.0`
  (MIT License; copyright three.js authors).
- qrcodejs is loaded at runtime from jsDelivr, pinned to `qrcodejs@1.0.0`
  (MIT License; copyright David Shim).
- Smartphone relay, approval flow, sensor calibration concepts, visual style,
  and server safeguards were adapted from the author's MIT-licensed
  `abdominal-ultrasound-simulator`, with reference also made to the author's
  MIT-licensed `cardiac-ultrasound-simulator` modular relay.
- The device rotation matrix and neutral-frame calculation in
  `src/phone-orientation.mjs` adapt the abdominal simulator's MIT-licensed
  code. Copyright (c) 2026 Kariage POMPADOUR Entertainment Corporation.

Dataset licensing and provenance are tracked separately in
`docs/ANATOMY_SOURCES.md`. Do not redistribute source or derived patient data
without rechecking the applicable terms.

