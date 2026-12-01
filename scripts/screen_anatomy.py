#!/usr/bin/env python3
"""Screen local NIfTI masks for review and optionally export one airway surface."""
import argparse
import csv
import gzip
import io
import json
from pathlib import Path
import re
from zipfile import ZipFile

import nibabel as nib
import numpy as np
from scipy import ndimage


GI = ("esophagus", "stomach", "duodenum", "trachea")


def read_nifti(archive, name, header_only=False):
    with archive.open(name) as entry, gzip.GzipFile(fileobj=entry) as stream:
        if header_only:
            return nib.Nifti1Header.from_fileobj(stream)
        return nib.Nifti1Image.from_bytes(stream.read())


def crop_mask(mask):
    occupied = [
        np.flatnonzero(np.any(mask, axis=tuple(i for i in range(3) if i != axis)))
        for axis in range(3)
    ]
    if not occupied[0].size:
        return None, None
    bounds = tuple(slice(int(a[0]), int(a[-1]) + 1) for a in occupied)
    return mask[bounds], bounds


def interior_distance(mask, spacing):
    padded = np.pad(mask, 1)
    return ndimage.distance_transform_edt(padded, sampling=spacing)[1:-1, 1:-1, 1:-1]


def measure(image, ct):
    mask = np.asanyarray(image.dataobj) > 0
    crop, bounds = crop_mask(mask)
    same_grid = tuple(ct.get_data_shape()) == image.shape and np.allclose(
        ct.get_best_affine(), image.affine, rtol=0, atol=1e-4
    )
    if crop is None:
        return {"voxels": 0, "ct_grid_matches": bool(same_grid)}
    labels, component_count = ndimage.label(crop)
    sizes = np.bincount(labels.ravel())[1:]
    voxel_count = int(sizes.sum())
    spacing = nib.affines.voxel_sizes(image.affine)
    return {
        "voxels": voxel_count,
        "components_6_connected": component_count,
        "largest_fraction": round(int(sizes.max()) / voxel_count, 6),
        "ct_grid_matches": bool(same_grid),
        "spacing_mm": spacing.round(3).tolist(),
        "span_mm_along_voxel_axes": (np.array(crop.shape) * spacing).round(1).tolist(),
        "volume_ml": round(voxel_count * abs(np.linalg.det(image.affine[:3, :3])) / 1000, 2),
        "image_boundary_faces": [
            f"{axis}{side}" for axis, span, size in zip("ijk", bounds, mask.shape)
            for side, touches in (("-", span.start == 0), ("+", span.stop == size))
            if touches
        ],
    }


def screen_gi(path):
    with ZipFile(path) as archive:
        names = set(archive.namelist())
        with archive.open("meta.csv") as entry:
            metadata = {row["image_id"]: row for row in csv.DictReader(
                io.TextIOWrapper(entry, encoding="utf-8-sig"), delimiter=";"
            )}
        for name in sorted(names):
            match = re.fullmatch(r"(s\d+)/ct\.nii\.gz", name)
            if not match:
                continue
            case = match[1]
            ct = read_nifti(archive, name, header_only=True)
            masks = {}
            for organ in GI:
                member = f"{case}/segmentations/{organ}.nii.gz"
                masks[organ] = measure(read_nifti(archive, member), ct) if member in names else None
            row = metadata.get(case, {})
            yield {"case": case, "study_type": row.get("study_type"),
                   "source_pathology": row.get("pathology"), "masks": masks}


def airway_members(case):
    base = f"AeroPath/{case}/{case}_CT_HR"
    return f"{base}.nii.gz", f"{base}_label_airways.nii.gz"


def gi_review(path, case):
    """Measure adjacent whole-organ labels as a geometric review aid."""
    if not re.fullmatch(r"s\d+", case):
        raise ValueError("Expected a TotalSegmentator case such as s0461")
    with ZipFile(path) as archive:
        ct = read_nifti(archive, f"{case}/ct.nii.gz", header_only=True)
        masks = {}
        for organ in GI[:3]:
            image = read_nifti(archive, f"{case}/segmentations/{organ}.nii.gz")
            result = measure(image, ct)
            if not (result["ct_grid_matches"] and result["voxels"]):
                raise ValueError(f"{case}: missing data or a different CT grid for {organ}")
            masks[organ] = np.asanyarray(image.dataobj) > 0
    pairs = []
    for proximal, distal in zip(GI[:2], GI[1:3]):
        a, b = masks[proximal], masks[distal]
        _, bounds = crop_mask(a | b)
        a, b = a[bounds], b[bounds]
        overlap = int(np.count_nonzero(a & b))
        spacing = nib.affines.voxel_sizes(ct.get_best_affine())
        distances = ndimage.distance_transform_edt(~a, sampling=spacing)
        pairs.append({"labels": [proximal, distal], "overlap_voxels": overlap,
                      "minimum_voxel_center_distance_mm": round(float(distances[b].min()), 3)})
    return {"case": case, "review": "pending", "whole_organ_label_pairs": pairs}


def screen_airway(path):
    with ZipFile(path) as archive:
        cases = sorted(int(match[1]) for name in archive.namelist()
                       if (match := re.fullmatch(r"AeroPath/(\d+)/\1_CT_HR_label_airways\.nii\.gz", name)))
        for case in cases:
            ct, mask = airway_members(case)
            yield {"case": case, "mask": measure(read_nifti(archive, mask),
                                                 read_nifti(archive, ct, header_only=True))}


def mask_surface(image):
    from skimage.measure import marching_cubes

    crop, bounds = crop_mask(np.asanyarray(image.dataobj) > 0)
    if crop is None:
        raise ValueError("Cannot export an empty mask")
    labels, _ = ndimage.label(crop)
    largest = 1 + np.argmax(np.bincount(labels.ravel())[1:])
    vertices, faces, _, _ = marching_cubes(np.pad(labels == largest, 1), level=0.5,
                                           gradient_direction="ascent", allow_degenerate=False)
    vertices += np.array([span.start - 1 for span in bounds])
    if np.linalg.det(image.affine[:3, :3]) < 0:
        faces = faces[:, ::-1]
    return nib.affines.apply_affine(image.affine, vertices), faces


def export_airway(archive_path, case, output):
    with ZipFile(archive_path) as archive:
        ct_member, mask_member = airway_members(case)
        image = read_nifti(archive, mask_member)
        metrics = measure(image, read_nifti(archive, ct_member, header_only=True))
        if not metrics["ct_grid_matches"]:
            raise ValueError("Airway mask grid differs from its CT grid")
        vertices, faces = mask_surface(image)
    with output.open("x", encoding="utf-8") as stream:
        stream.write(f"# AeroPath case {case}, CC BY 4.0, https://doi.org/10.5281/zenodo.10069289\n")
        stream.write("# RAS+ mm; largest 6-connected mask component, marching cubes with zero padding\n")
        stream.write("# Unreviewed research surface; mask truncations may be capped by the extraction\n")
        np.savetxt(stream, vertices, fmt="v %.5f %.5f %.5f")
        np.savetxt(stream, faces + 1, fmt="f %d %d %d")
    return {"case": case, "mask_member": mask_member, "ct_member": ct_member,
            "vertices": len(vertices), "triangles": len(faces), "mask": metrics,
            "asset": str(output), "coordinate_frame": "RAS+ mm",
            "review": "pending", "source": "https://doi.org/10.5281/zenodo.10069289",
            "license": "https://creativecommons.org/licenses/by/4.0/",
            "processing": "largest 6-connected mask component; zero padding; marching cubes at 0.5"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--totalseg", type=Path)
    parser.add_argument("--aeropath", type=Path)
    parser.add_argument("--airway-case", type=int)
    parser.add_argument("--gi-case", action="append", help="Inspect label adjacency for a case")
    parser.add_argument("--obj", type=Path)
    args = parser.parse_args()
    if args.obj or args.airway_case is not None:
        if not args.aeropath or not args.obj or not args.airway_case or args.totalseg or args.gi_case:
            parser.error("export requires --aeropath, --airway-case and --obj")
        report = export_airway(args.aeropath, args.airway_case, args.obj)
    elif args.gi_case:
        if not args.totalseg or args.aeropath:
            parser.error("--gi-case requires only the --totalseg archive")
        report = [gi_review(args.totalseg, case) for case in args.gi_case]
    else:
        if not (args.totalseg or args.aeropath):
            parser.error("provide --totalseg and/or --aeropath")
        report = {"review": "pending"}
        if args.totalseg:
            report["totalseg"] = list(screen_gi(args.totalseg))
        if args.aeropath:
            report["aeropath"] = list(screen_airway(args.aeropath))
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
