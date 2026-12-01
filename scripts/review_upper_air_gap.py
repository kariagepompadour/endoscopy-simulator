#!/usr/bin/env python3
"""Measure the CT threshold and crop sensitivity of an upper-airway gap."""
import argparse
from bisect import bisect_left
import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np

if __package__:
    from .extract_upper_air_components import CASE, ROI, SEEDS, SOURCE, components_summary, segment_candidates
    from .render_anatomy_review import load_case
else:
    from extract_upper_air_components import CASE, ROI, SEEDS, SOURCE, components_summary, segment_candidates
    from render_anatomy_review import load_case


THRESHOLDS = (-700, -500, -300)
CROPS = {"original": ROI, "expanded": (slice(107, 166), slice(104, 178), slice(339, 418))}
MASK_NAMES = ("trachea", "esophagus")


def first_connected_threshold(ct, seeds, connectivity):
    """Find the lowest observed HU cutoff that puts both seeds in one component."""
    values = np.unique(ct[np.isfinite(ct)])

    def joined(threshold):
        _, ids = segment_candidates(ct, seeds, threshold, connectivity)
        first, second = ids.values()
        return first != 0 and first == second

    index = bisect_left(values, True, key=joined)
    return None if index == len(values) else values[index].item()


def review_crop(ct, masks, roi, absolute_seeds, axial_slices):
    start = np.array([axis.start for axis in roi])
    crop = ct[roi]
    seeds = {name: np.asarray(point) - start for name, point in absolute_seeds.items()}
    connectivity_results = []
    for neighbors in (6, 26):
        threshold = first_connected_threshold(crop, seeds, neighbors)
        shared = None
        if threshold is not None:
            parts, _ = segment_candidates(crop, seeds, threshold, neighbors)
            shared = components_summary({"shared": next(iter(parts.values()))}, start)["shared"]
        connectivity_results.append({"neighbors": neighbors, "first_connected_hu": threshold,
                                     "shared_component": shared})

    candidate_masks, _ = segment_candidates(crop, seeds, -500, 6)
    axial = []
    for k in axial_slices:
        local_k = k - start[2]
        if not 0 <= local_k < crop.shape[2]:
            raise ValueError(f"Axial slice {k} outside the crop")
        plane = crop[:, :, local_k]
        axial.append({
            "k": k,
            "all_voxels_at_or_below_hu": {str(t): int((plane <= t).sum()) for t in THRESHOLDS},
            "seed_components_minus500_hu_6_connected": {
                name: int(component[:, :, local_k].sum()) if component is not None else None
                for name, component in candidate_masks.items()
            },
            "original_mask_voxels": {name: int(mask[roi][:, :, local_k].sum())
                                     for name, mask in masks.items()},
        })
    return {"roi_ijk_stop_exclusive": [[axis.start, axis.stop] for axis in roi],
            "connectivity": connectivity_results, "axial": axial}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--totalseg", type=Path, required=True)
    args = parser.parse_args()
    with ZipFile(args.totalseg) as archive:
        ct, masks, _ = load_case(archive, f"{CASE}/ct.nii.gz",
                                 [f"{CASE}/segmentations/{name}.nii.gz" for name in MASK_NAMES])
    seeds = {name: SEEDS[name] for name in ("lower", "upper")}
    result = {
        "case": CASE,
        "source": SOURCE,
        "seed_ijk": seeds,
        "crops": {name: review_crop(ct, dict(zip(MASK_NAMES, masks)), roi, seeds, range(362, 369))
                  for name, roi in CROPS.items()},
        "interpretation": "Threshold connectivity within each crop; review only. No path or lumen exported.",
    }
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
