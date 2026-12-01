#!/usr/bin/env python3
"""Extract separate low-attenuation components for local upper-airway review."""
import argparse
import json
from pathlib import Path
from zipfile import ZipFile

import nibabel as nib
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree

if __package__:
    from .render_anatomy_review import PLANES, load_case, plate
    from .screen_anatomy import mask_surface
else:
    from render_anatomy_review import PLANES, load_case, plate
    from screen_anatomy import mask_surface


CASE = "s1369"
ROI = (slice(119, 154), slice(116, 166), slice(345, 412))
SEEDS = {"lower": [137, 130, 348], "upper": [135, 144, 384], "superior": [139, 159, 411]}
SOURCE = "https://doi.org/10.5281/zenodo.10047263"


def segment_candidates(ct, seeds, threshold, connectivity):
    """Extract seeded components without closing gaps or deleting branches."""
    if connectivity not in (6, 26):
        raise ValueError("Expected connectivity of 6 or 26")
    for seed in seeds.values():
        if np.any(np.asarray(seed) < 0) or np.any(np.asarray(seed) >= ct.shape):
            raise ValueError("Seed outside the review region")
    neighborhood = ndimage.generate_binary_structure(3, 1 if connectivity == 6 else 3)
    labels, _ = ndimage.label(ct <= threshold, structure=neighborhood)
    ids = {name: int(labels[tuple(point)]) for name, point in seeds.items()}
    return {name: labels == label if label else None for name, label in ids.items()}, ids


def components_summary(components, start):
    report = {}
    for name, mask in components.items():
        if mask is None:
            report[name] = None
            continue
        points = np.argwhere(mask)
        report[name] = {
            "voxels": len(points),
            "bounds_ijk": [(points.min(axis=0) + start).tolist(), (points.max(axis=0) + start).tolist()],
            "crop_faces": [f"{axis}{sign}" for i, axis in enumerate("ijk")
                           for sign, touches in (("-", points[:, i].min() == 0),
                                                 ("+", points[:, i].max() == mask.shape[i] - 1))
                           if touches],
        }
    return report


def export_mesh(path, components, affine):
    meshes = []
    with path.open("x", encoding="utf-8") as output:
        output.write(f"# TotalSegmentator v2.0.1 small, case {CASE}. {SOURCE}\n")
        output.write("# CC BY 4.0. Derived by cropped CT thresholding and seed connectivity.\n")
        output.write("# Separate candidate air components, RAS+ mm. Extraction caps their ends.\n")
        offset = 0
        for name, mask in components.items():
            if mask is None:
                continue
            image = nib.Nifti1Image(mask.astype(np.uint8), affine)
            vertices, faces = mask_surface(image)
            output.write(f"o {name}_air_component\n")
            np.savetxt(output, vertices, fmt="v %.5f %.5f %.5f")
            np.savetxt(output, faces + 1 + offset, fmt="f %d %d %d")
            offset += len(vertices)
            meshes.append({"group": name, "vertices": len(vertices), "triangles": len(faces)})
    return meshes


def extract(path, directory):
    with ZipFile(path) as archive:
        ct, masks, affine = load_case(archive, f"{CASE}/ct.nii.gz",
                                     [f"{CASE}/segmentations/{name}.nii.gz"
                                      for name in ("trachea", "esophagus")])
    start = np.array([s.start for s in ROI])
    crop = ct[ROI]
    seeds = {name: (np.array(point) - start).tolist() for name, point in SEEDS.items()}
    sensitivity = []
    for threshold in (-700, -500, -300):
        for neighbors in (6, 26):
            components, ids = segment_candidates(crop, seeds, threshold, neighbors)
            sensitivity.append({"threshold_hu": threshold, "connectivity": neighbors,
                                "seed_component_ids": ids,
                                "component_summary": components_summary(components, start)})

    components, ids = segment_candidates(crop, seeds, -500, 6)
    if len(set(ids.values())) != len(ids) or 0 in ids.values():
        raise ValueError("Reference settings no longer give three separate seeded components")
    cropped_affine = affine.copy()
    cropped_affine[:3, 3] = nib.affines.apply_affine(affine, start)
    obj = directory / f"{CASE}-separate-air-components.obj"
    meshes = export_mesh(obj, components, cropped_affine)
    png = directory / f"{CASE}-separate-air-components.png"
    rows = [(PLANES[2], [135, 140, 378])]
    rows.extend((PLANES[0], [135, 140, index]) for index in (353, 363, 366, 375, 384, 411))
    overlays = []
    for component in components.values():
        full = np.zeros(ct.shape, dtype=bool)
        full[ROI] = component
        overlays.append(full)
    review = plate(png, f"{CASE} | Separate thresholded air components",
                   "Cyan: lower / Amber: upper / Pink: superior / -500 HU, 6-connected",
                   ct, overlays, affine, rows, 92, (-180, 240))
    lower, upper = components["lower"], components["upper"]
    lower_world = nib.affines.apply_affine(cropped_affine, np.argwhere(lower))
    upper_world = nib.affines.apply_affine(cropped_affine, np.argwhere(upper))
    gap, _ = cKDTree(lower_world).query(upper_world)
    return {
        "case": CASE, "source": SOURCE, "license": "https://creativecommons.org/licenses/by/4.0/",
        "roi_ijk_stop_exclusive": [[s.start, s.stop] for s in ROI],
        "seed_ijk": SEEDS, "seed_values_hu": {name: int(ct[tuple(p)]) for name, p in SEEDS.items()},
        "sensitivity": sensitivity,
        "reference_threshold_hu": -500, "reference_connectivity": 6,
        "reference_mesh": obj.name, "mesh_parts": meshes, "ct_plate": review,
        "nearest_lower_upper_voxel_center_mm": round(float(gap.min()), 3),
        "lower_overlap_existing_trachea_voxels": int((lower & masks[0][ROI]).sum()),
        "upper_overlap_existing_esophagus_voxels": int((upper & masks[1][ROI]).sum()),
        "review": "candidate air components only; anatomy and segmentation review pending",
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--totalseg", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    print(json.dumps(extract(args.totalseg, args.out), indent=2))


if __name__ == "__main__":
    main()
