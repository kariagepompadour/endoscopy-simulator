#!/usr/bin/env python3
"""Check spherical tip clearance between selected seeds in case s1123."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile

import nibabel as nib
import numpy as np

if __package__:
    from .compare_upper_air_extension import SOURCE, compare_case
    from .render_anatomy_review import load_case
    from .trace_airway import build_graph, swept_tip_edges, verify_swept_tip
else:
    from compare_upper_air_extension import SOURCE, compare_case
    from render_anatomy_review import load_case
    from trace_airway import build_graph, swept_tip_edges, verify_swept_tip


DIAMETERS_MM = (0, 0.5, 1.0, 1.4, 1.5, 2.0, 3.0, 4.0, 5.0)
THRESHOLDS_HU = (-700, -500, -330, -306, -300)
JUNCTION_SLAB = (337, 360)


def clearance_checks(mask, start, affine, seeds):
    spacing = nib.affines.voxel_sizes(affine)
    axes = affine[:3, :3] / spacing
    if not np.allclose(axes.T @ axes, np.eye(3), atol=1e-6, rtol=0):
        raise ValueError("Tip clearance requires an orthogonal voxel grid")
    local = np.array(seeds) - start
    # Cover the whole supplied crop. Keep the same boundary for graph and volume checks.
    graph = build_graph(mask, spacing, local[0], local[1:], margin_mm=float(max(mask.shape * spacing)))
    checks = []
    for diameter in DIAMETERS_MM:
        allowed = swept_tip_edges(mask, graph, diameter / 2) if diameter else None
        route, = graph.find_routes(allowed_edges=allowed)
        item = {"diameter_mm": diameter, "face_path_found": route is not None}
        if route is not None:
            points, length, _ = route
            if not verify_swept_tip(mask, points, spacing, diameter / 2):
                raise RuntimeError("Graph path failed swept-sphere verification")
            item.update(path_length_mm=round(length, 3), path_ijk=(points + start).tolist())
            if diameter == 1.4:
                tight_edges = []
                for i in range(len(points) - 1):
                    edge = points[i:i + 2]
                    if not verify_swept_tip(mask, edge, spacing, 0.75):
                        tight_edges.append((edge + start).tolist())
                item["path_edges_rejecting_1_5_mm_tip_ijk"] = tight_edges
        checks.append(item)
    return checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--totalseg", type=Path, required=True)
    args = parser.parse_args()
    with ZipFile(args.totalseg) as archive:
        ct, [trachea], affine = load_case(archive, "s1123/ct.nii.gz",
                                          ["s1123/segmentations/trachea.nii.gz"])
    comparison = compare_case(ct, trachea, affine)
    seeds = {"label_top": comparison["seed_ijk"], "tracheal_interior": [148, 179, 339],
             "superior": [146, 182, 356]}
    if any(not trachea[tuple(seeds[name])] for name in ("label_top", "tracheal_interior")):
        raise ValueError("Tracheal start points must lie inside the source label")
    runs = []
    crop_bounds = {}
    for name, crop in comparison["crops"].items():
        full = crop["roi_ijk_stop_exclusive"]
        crop_bounds[name] = full
        crop_bounds[f"{name}_slab"] = [*full[:2], list(JUNCTION_SLAB)]
    for name, bounds in crop_bounds.items():
        roi = tuple(slice(*span) for span in bounds)
        start = np.array([axis.start for axis in roi])
        for threshold in THRESHOLDS_HU:
            mask = ct[roi] <= threshold
            for root in ("label_top", "tracheal_interior"):
                runs.append({"crop": name, "threshold_hu": threshold, "start": root,
                             "checks": clearance_checks(mask, start, affine, [seeds[root], seeds["superior"]])})
    print(json.dumps({
        "case": "s1123", "source": SOURCE, "seed_ijk": seeds,
        "seed_ras_mm": {name: nib.affines.apply_affine(affine, point).round(3).tolist()
                        for name, point in seeds.items()},
        "crops_ijk_stop_exclusive": crop_bounds,
        "spacing_mm": comparison["spacing_mm"], "runs": runs,
        "method": "Spherical tip on face-adjacent voxel-center edges; thresholded CT crop; tangency rejected",
        "review": "Local geometry test only. Tissue, anatomical identity and shaft passage require review.",
    }, indent=2))


if __name__ == "__main__":
    main()
