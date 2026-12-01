# Phase 0 audit report

Date: 2026-12-01

## Workspace and integrity

The project initially contained only seven archives under `reference_data/`
(about 14 GB) and `.DS_Store` files; none was extracted. Full `unzip -tq`
decompression/CRC checks passed for every archive. Central-directory counts are:

- AeroPath: 83 files (81 `.nii.gz`, README, license), 5,044,147,240-byte ZIP.
- BM-BronchoLC non-lung-cancer: 2,738 non-directory entries including macOS
  resource forks; 1,262 real image paths after excluding `__MACOSX`.
- GastroHUN: 8,834 JPG plus two split CSV files.
- HyperKvasir: 10,662 JPG, one label CSV and one license file.
- UAAL clinical: 3,814 PNG and two COCO JSON files; visualization archive has
  41 PNG plus one script.

No archive was extracted or modified. Reproduce inventory with
`python3 scripts/audit_reference_data.py`; add `--crc` for full verification.

## Existing simulator audit

Priority source `../abdominal ultrasound simulator` contains the hosted relay,
QR approval workflow, motion permission/calibration, bilingual single-page UI,
responsive styles, local TLS support, Render-oriented server, static allowlist,
security tests, qrcodejs and processed SPL/BodyParts3D assets. The single HTML
is ~365 KB and tightly couples ultrasound rendering and input, so wholesale
copying would also copy modality-specific behavior.

`../cardiac-ultrasound-simulator` contains a cleaner modular split:
`app/js/phoneprobe.js`, `app/relay.py`, `app/serve.py`, tests and qrcodejs. Its
relay explicitly records that it was ported from the abdominal project.

Decision: retain the abdominal security/pairing semantics and visual language,
use the cardiac modular boundary as a maintainability lesson, and implement a
new endoscope-specific renderer/input mapper. No source file in either existing
project was changed. Runtime does not depend on either project.

## Implemented after audit

See README and DESIGN. The build is usable as a procedural interaction and
networking prototype only. It deliberately makes the missing anatomical
validation visible rather than filling unknown anatomy and calling it normal.

## Phase readiness

- Phase 0 inventory/license triage: completed with open license holds noted.
- Phase 1 procedural scaffold: started; CT-derived model not started.
- Phase 2 continuous junction: interaction scaffold only, anatomically unvalidated.
- Phase 3 rendering: basic tip light/material/wide angle implemented.
- Phase 4 controls/sync: prototype implemented and server-tested; device QA pending.
- Phase 5 education: observation state scaffolds only.
- Phases 6–7: not complete; no push or deployment performed.

