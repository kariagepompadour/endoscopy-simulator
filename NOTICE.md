# Third-party notices

The synthetic simulator builds its geometry procedurally. The CT airway mode
includes the derived airway surface and route report for AeroPath case 4.
Source images and CT volumes stay in the excluded `reference_data/` directory.

- AeroPath data by Erlend Hofstad, David Bouget, André Pedersen, Karen-Helene
  Støverud, Thomas Langø and Håkon Olav Leira.
  [Dataset](https://doi.org/10.5281/zenodo.10069289) ·
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
  The study mask's largest connected component was converted to a
  triangulated RAS+ surface using marching cubes with boundary padding.
  The report contains two routes computed within the mask for test spheres
  of selected diameters. Both files are distributed as gzip-compressed assets.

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

