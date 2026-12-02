# Endoscopy Simulator (prototype)

<table>
<tr>
<td valign="top" width="480">

日本語版: [README_JA.md](README_JA.md)

A free browser-based educational simulator that places an upper-GI endoscope and a bronchoscope in one continuous navigable space, from the oral cavity to the duodenum and to the lobar and selected segmental bronchi. A phone can be paired as the scope: tilt it to steer the view while the PC mouse inserts and withdraws.

**Live demo:** https://endoscopy-simulator.onrender.com - hosted on a free plan, so the first load after idle can take about a minute.

</td>
<td valign="top" width="320">

<img src="docs/images/poster_en.jpeg" width="320" alt="Endoscopy Simulator - use your phone as a scope">

</td>
</tr>
</table>

> **Development-stage educational prototype - not for diagnosis or clinical use.** The current Phase 0 build uses procedural, explicitly unvalidated lumen geometry. It does **not** yet contain a clinically validated anatomical model.

## Run locally

```bash
python3 web_server.py
```

Open `http://127.0.0.1:8000/`. For cross-device motion testing, use the same
trusted HTTPS address on the PC and phone. The
[device testing guide](docs/DEVICE_TESTING.md) covers local HTTPS.

Controls: vertical mouse drag or W/S inserts and withdraws; arrow keys steer;
Q/E rotates the shaft. At a fork, steer toward a lumen. A phone can be paired
from the QR dialog; the PC must approve the matching six-digit code.

## Implemented now

- continuous procedural upper-GI/airway tree with self-directed branching;
- Three.js wide-angle view, tip light, distance attenuation and wet material;
- the hypopharynx and larynx as one continuous mucosal surface on a finer grid: a thin epiglottis, an inverted-V glottis with true and false folds, one pair of arytenoids, blind piriform recesses and a closed esophageal inlet;
- simultaneous overview showing the scope tip and viewing direction;
- CT airway mode with built-in AeroPath case 4 and a synchronized overview;
- centerline-constrained movement that prevents wall penetration in this prototype;
- PC-only controls and smartphone orientation/calibration;
- isolated QR sessions, explicit PC approval, reconnect-safe server sequence;
- mirrored simulation state on PC and phone;
- centralized Japanese/English strings;
- GastroHUN 22-site gastric reference and airway observation log;
- training targets for the duodenum and five segmental bronchi, with
  wrong-lumen entry counts and non-blocking warnings;
- standard-library Python server and automated relay/security tests.

Air and suction controls are disabled pending implementation. Disease, peristalsis,
true insufflation, J-turn mechanics and validated collision response are
outside the current simulation.

## Related tools

These tools share some of this simulator's goals. They are not affiliated with this project; please check each provider for current content and availability.

| Name | Type | Overview | How this simulator differs |
|---|---|---|---|
| [GI Mentor / BRONCH Mentor (Surgical Science)](https://surgicalscience.com/simulators/gi-mentor) | Commercial hardware simulators | Hands-on practice of upper/lower GI endoscopy and bronchoscopy with real scopes and virtual patient cases | Focused on procedural and tactile skills. This simulator runs in a browser without dedicated hardware and focuses on anatomy and the relationship between tip position and viewing direction |
| [3D Slicer "Endoscopy" module](https://slicer.readthedocs.io/en/5.6/user_guide/modules/endoscopy.html) | Free, open-source medical imaging software | Flies a camera along a user-defined path and shows first-person and third-person views side by side | A research and analysis tool for your own image data. This simulator is a ready-to-open teaching aid with no installation or setup |
| [BronchPilot ANATOMY](https://apps.apple.com/us/app/bronchpilot-anatomy/id717082999) | iPad app (free) | Navigate airway segments with an external 3D map, toggleable labels and correlated real CT images | Airway only. This simulator also covers the pharyngeal fork between the digestive tract and the airway |

## Data and licensing

Project source is MIT licensed. The bundled airway surface and route data
are derived from AeroPath and attributed in [NOTICE.md](NOTICE.md). Raw
reference datasets are excluded from Git and server delivery. See
[anatomy sources](docs/ANATOMY_SOURCES.md), [design](docs/DESIGN.md), and
[validation](docs/VALIDATION.md). No GitHub push or deployment has been made.

## GitHub and Render beta

The planned HTTPS test environment is a Render Docker Web Service linked to
the GitHub source repository. `render.yaml` selects the Free plan, manual
deploys, and `/healthz` for health checks. The Docker build context and image
include the runtime source, notices and the compressed airway case. Use the same Render HTTPS URL on
both devices and follow the [device testing guide](docs/DEVICE_TESTING.md).

If the service sleeps or restarts, let it wake up and create a new QR pairing.
The relay keeps sessions in memory. [Render Blueprint reference](https://render.com/docs/blueprint-spec) · [Render Free service behavior](https://render.com/docs/free)

## Tests

```bash
python3 -m unittest discover -s tests -v
node --test tests/*.test.mjs
python3 scripts/audit_reference_data.py --crc
```

## Safety

Educational use only. Not for diagnosis, treatment planning, clinical training
credentialing, or patient care. Specialist anatomical validation is pending.

