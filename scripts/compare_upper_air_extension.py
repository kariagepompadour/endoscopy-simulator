#!/usr/bin/env python3
"""Compare low-attenuation components seeded inside source tracheal labels."""
import argparse
import json
from pathlib import Path
import re
from zipfile import ZipFile

import nibabel as nib
import numpy as np

if __package__:
    from .extract_upper_air_components import SOURCE, components_summary, segment_candidates
    from .render_anatomy_review import PLANES, load_case, plate
    from .review_upper_air_gap import first_connected_threshold
else:
    from extract_upper_air_components import SOURCE, components_summary, segment_candidates
    from render_anatomy_review import PLANES, load_case, plate
    from review_upper_air_gap import first_connected_threshold


THRESHOLDS = (-700, -500, -300)
DEFAULT_CASES = ("s1123", "s1369", "s1384", "s1397")


def tracheal_seed(ct, trachea, spacing):
    last = int(np.flatnonzero(trachea.any(axis=(0, 1)))[-1])
    base = max(0, last - int(12 / spacing[2]))
    label_top = trachea[:, :, base:last + 1]
    air = np.argwhere(label_top & (ct[:, :, base:last + 1] <= THRESHOLDS[0]))
    if not len(air):
        return last, None
    top = air[:, 2].max()
    candidates = air[air[:, 2] == top]
    center = np.median(np.argwhere(label_top[:, :, top]), axis=0)
    radial = (candidates[:, :2] - center) * spacing[:2]
    point = candidates[np.argmin(np.sum(radial ** 2, axis=1))]
    point[2] += base
    return last, point


def compare_case(ct, trachea, affine):
    spacing = nib.affines.voxel_sizes(affine)
    last, seed = tracheal_seed(ct, trachea, spacing)
    result = {"last_trachea_label_k": last, "spacing_mm": spacing.tolist(),
              "seed_ijk": None, "crops": {}}
    if seed is None:
        return result
    result.update(seed_ijk=seed.tolist(), seed_ras_mm=nib.affines.apply_affine(affine, seed).tolist(),
                  seed_hu=ct[tuple(seed)].item())
    for name, margin_mm in (("reference", 0), ("expanded", 12)):
        start = np.maximum(0, seed - np.ceil((np.array([27, 24, 12]) + margin_mm) / spacing).astype(int))
        stop = np.minimum(ct.shape, seed + np.ceil((np.array([27, 48, 96]) + margin_mm) / spacing).astype(int) + 1)
        roi = tuple(slice(lo, hi) for lo, hi in zip(start, stop))
        crop = ct[roi]
        mask = trachea[roi]
        rows = []
        for threshold in THRESHOLDS:
            for neighbors in (6, 26):
                candidates, _ = segment_candidates(crop, {"tracheal": seed - start}, threshold, neighbors)
                component = candidates["tracheal"]
                row = components_summary(candidates, start)["tracheal"]
                top = row["bounds_ijk"][1][2]
                areas = component.sum(axis=(0, 1))
                last_plane = np.argwhere(component[:, :, top - start[2]]) + start[:2]
                row.update(threshold_hu=threshold, neighbors=neighbors,
                           beyond_label_mm=round(float((top - last) * spacing[2]), 3),
                           mask_overlap_voxels=int(np.count_nonzero(component & mask)),
                           most_superior_ij_bounds=[last_plane.min(axis=0).tolist(), last_plane.max(axis=0).tolist()],
                           axial_voxels_above_label=areas[last + 1 - start[2]:].tolist())
                rows.append(row)
        result["crops"][name] = {"roi_ijk_stop_exclusive": [[a, b] for a, b in zip(start.tolist(), stop.tolist())],
                                 "results": rows}
    return result


def review_s1123_neck(ct, trachea, affine, comparison, image):
    # The upper seed is a low-attenuation voxel selected on axial slice 356.
    seeds = {"tracheal": comparison["seed_ijk"], "superior": [146, 182, 356]}
    report = {"seed_ijk": seeds, "seed_hu": {name: ct[tuple(p)].item() for name, p in seeds.items()},
              "first_shared_hu": {}}
    for name, crop_result in comparison["crops"].items():
        roi = tuple(slice(*bounds) for bounds in crop_result["roi_ijk_stop_exclusive"])
        start = np.array([axis.start for axis in roi])
        local_seeds = {label: np.asarray(point) - start for label, point in seeds.items()}
        report["first_shared_hu"][name] = {
            str(n): first_connected_threshold(ct[roi], local_seeds, n) for n in (6, 26)
        }
        if name == "reference" and image is not None:
            candidates, _ = segment_candidates(ct[roi], local_seeds, -500, 6)
            overlays = [trachea]
            for component in candidates.values():
                full = np.zeros_like(trachea)
                if component is not None:
                    full[roi] = component
                overlays.append(full)
            slides = [(PLANES[2], [147, 177, 350])]
            slides.extend((PLANES[0], [147, 177, k]) for k in range(344, 349))
            report["plate"] = plate(image, "s1123 | Tracheal and superior seeds",
                                    "Cyan: tracheal label / Amber and pink: -500 HU, 6-connected air",
                                    ct, overlays, affine, slides, 52, (-350, 160))
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--totalseg", type=Path, required=True)
    parser.add_argument("--case", action="append", help="Case ID. Repeat to compare multiple cases.")
    parser.add_argument("--s1123-plate", type=Path, help="Write a focused CT plate for case s1123")
    args = parser.parse_args()
    cases = args.case or DEFAULT_CASES
    if any(not re.fullmatch(r"s\d+", case) for case in cases):
        parser.error("Provide case IDs such as s1123")
    if args.s1123_plate and "s1123" not in cases:
        parser.error("--s1123-plate requires s1123 among the selected cases")

    report = {"source": SOURCE, "cases": {},
              "interpretation": "Seeded CT components for review. Superior reach can include off-target air."}
    with ZipFile(args.totalseg) as archive:
        for case in cases:
            ct, [trachea], affine = load_case(archive, f"{case}/ct.nii.gz",
                                              [f"{case}/segmentations/trachea.nii.gz"])
            comparison = compare_case(ct, trachea, affine)
            report["cases"][case] = comparison
            if case == "s1123" and comparison["seed_ijk"] is not None:
                comparison["seed_pair_review"] = review_s1123_neck(ct, trachea, affine, comparison, args.s1123_plate)
            del ct, trachea
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
