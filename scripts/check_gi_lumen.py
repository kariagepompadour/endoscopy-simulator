#!/usr/bin/env python3
"""Measure how an air-oriented GI junction candidate depends on label boundaries."""
import argparse
import json
from pathlib import Path
import re
from zipfile import ZipFile

import nibabel as nib
import numpy as np
from scipy import ndimage

if __package__:
    from .render_anatomy_review import closest_focus, load_case
    from .screen_anatomy import crop_mask, interior_distance
else:
    from render_anatomy_review import closest_focus, load_case
    from screen_anatomy import crop_mask, interior_distance


FACE_NEIGHBORS = ndimage.generate_binary_structure(3, 1)


def intersecting_components(labels, first, second):
    present = np.intersect1d(np.unique(labels[first]), np.unique(labels[second]))
    return present[present > 0]


def analyze_pair(ct, first, second, focus, spacing, radius_mm=12):
    """Inspect full components seeded in both sides within the review region."""
    _, bounds = crop_mask(first | second)
    origin = np.array([axis.start for axis in bounds])
    a, b = first[bounds], second[bounds]
    ct = ct[bounds]
    axes = np.ogrid[tuple(slice(span.start, span.stop) for span in bounds)]
    near = sum(((axis - center) * step) ** 2
               for axis, center, step in zip(axes, focus, spacing)) <= radius_mm ** 2
    first_only, second_only = a & ~b, b & ~a
    seed_a, seed_b = first_only & near, second_only & near
    interior_a = ndimage.binary_erosion(a, structure=FACE_NEIGHBORS)
    interior_b = ndimage.binary_erosion(b, structure=FACE_NEIGHBORS)
    union = a | b
    interior_union = ndimage.binary_erosion(union, structure=FACE_NEIGHBORS)
    depth_a, depth_b = interior_distance(a, spacing), interior_distance(b, spacing)
    result = []
    for threshold in (-500, -300):
        low = (ct <= threshold) & union
        labels, _ = ndimage.label(low, structure=FACE_NEIGHBORS)
        ids = intersecting_components(labels, seed_a, seed_b)
        core_ids = intersecting_components(labels, seed_a & interior_a, seed_b & interior_b)
        eroded, _ = ndimage.label(low & interior_union, structure=FACE_NEIGHBORS)
        eroded_ids = intersecting_components(eroded, seed_a & interior_a, seed_b & interior_b)
        first_pockets, _ = ndimage.label(low & a, structure=FACE_NEIGHBORS)
        pocket_sizes = np.bincount(first_pockets.ravel())
        largest = int(np.argmax(pocket_sizes[1:])) + 1 if len(pocket_sizes) > 1 else None
        details = []
        for component_id in ids:
            component = labels == component_id
            coord = np.argwhere(component) + origin
            in_a, in_b = component & first_only, component & second_only
            details.append({
                "first_only_voxels": int(in_a.sum()), "second_only_voxels": int(in_b.sum()),
                "overlap_voxels": int((component & a & b).sum()),
                "first_only_interior_voxels": int((in_a & interior_a).sum()),
                "second_only_interior_voxels": int((in_b & interior_b).sum()),
                "first_only_max_distance_to_background_center_mm": round(float(depth_a[in_a].max()), 3),
                "second_only_max_distance_to_background_center_mm": round(float(depth_b[in_b].max()), 3),
                "includes_largest_first_label_pocket": bool(np.any(first_pockets[component] == largest)),
                "extent_ijk": [coord.min(axis=0).tolist(), coord.max(axis=0).tolist()],
            })
        result.append({
            "threshold_hu": threshold, "components": details,
            "components_with_two_interior_seeds": len(core_ids),
            "components_after_union_erosion_with_two_interior_seeds": len(eroded_ids),
            "largest_first_label_pocket_voxels": int(pocket_sizes[largest]) if largest else 0,
        })
    return {"focus_ijk": list(focus), "seed_radius_mm": radius_mm,
            "spacing_mm": spacing.round(4).tolist(), "results": result}


def inspect_case(archive, case):
    organs = ("esophagus", "stomach", "duodenum")
    names = [f"{case}/segmentations/{organ}.nii.gz" for organ in organs]
    ct, masks, affine = load_case(archive, f"{case}/ct.nii.gz", names)
    spacing = nib.affines.voxel_sizes(affine)
    pairs = {}
    for name, first, second in zip(("esophagus-stomach", "stomach-duodenum"), masks, masks[1:]):
        focus = closest_focus(first, second, spacing)
        pairs[name] = analyze_pair(ct, first, second, focus, spacing)
        pairs[name]["focus_ras_mm"] = nib.affines.apply_affine(affine, focus).round(3).tolist()
    return {"case": case, "pairs": pairs}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--totalseg", type=Path, required=True)
    parser.add_argument("--case", action="append", required=True)
    args = parser.parse_args()
    if any(not re.fullmatch(r"s\d+", case) for case in args.case):
        parser.error("TotalSegmentator cases have the form s1371")
    with ZipFile(args.totalseg) as archive:
        rows = [inspect_case(archive, case) for case in args.case]
    print(json.dumps(rows, indent=2))


if __name__ == "__main__":
    main()
