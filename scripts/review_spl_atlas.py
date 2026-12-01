#!/usr/bin/env python3
"""Check the SPL stomach/duodenum label and export its local reference surface."""
import argparse
import gzip
import json
from pathlib import Path
import re
from zipfile import ZipFile

import nibabel as nib
import numpy as np

if __package__:
    from .screen_anatomy import mask_surface, measure, read_nifti
else:
    from screen_anatomy import mask_surface, measure, read_nifti


SOURCE = "https://nac.spl.harvard.edu/publications/ct-based-atlas-abdomen"
LICENSE = "https://github.com/Slicer/Slicer/blob/master/License.txt"
PREFIX = "abdomen-2016-09/Data/"


def read_volume(stream):
    """Read the attached, gzip-compressed signed-short NRRD used by this atlas."""
    if not stream.readline().startswith(b"NRRD"):
        raise ValueError("Expected a NRRD header")
    fields = {}
    for line in stream:
        if not line.strip():
            break
        if not line.startswith(b"#"):
            key, value = line.decode("ascii").strip().split(":", 1)
            fields[key] = value.strip()
    expected = {"type": "short", "dimension": "3", "encoding": "gzip",
                "endian": "little", "space": "left-posterior-superior"}
    if any(fields.get(key) != value for key, value in expected.items()):
        raise ValueError("Unsupported atlas NRRD storage or coordinate system")
    if "data file" in fields:
        raise ValueError("Expected an attached NRRD data payload")
    shape = tuple(map(int, fields["sizes"].split()))
    affine = np.eye(4)
    directions = re.findall(r"\(([^)]+)\)", fields["space directions"])
    affine[:3, :3] = np.array([[float(x) for x in direction.split(",")]
                               for direction in directions]).T
    affine[:3, 3] = [float(x) for x in fields["space origin"].strip("()").split(",")]
    affine = np.diag([-1, -1, 1, 1]) @ affine
    values = np.frombuffer(gzip.decompress(stream.read()), dtype="<i2").reshape(shape, order="F")
    return nib.Nifti1Image(values, affine)


def source_vertices(stream):
    version, _, encoding, dataset, points = (stream.readline().strip() for _ in range(5))
    fields = points.split()
    if (not version.startswith(b"# vtk DataFile Version")
            or encoding != b"BINARY" or dataset != b"DATASET POLYDATA"
            or len(fields) != 3 or fields[0] != b"POINTS" or fields[2] != b"float"):
        raise ValueError("Unexpected SPL legacy VTK header")
    count = int(fields[1])
    return np.frombuffer(stream.read(count * 12), dtype=">f4").reshape(count, 3)


def mesh_bounds(vertices):
    return np.stack((vertices.min(axis=0), vertices.max(axis=0))).round(3).tolist()


def review(archive_path, obj_path):
    with ZipFile(archive_path) as archive:
        with archive.open(PREFIX + "I.nrrd") as stream:
            ct = read_volume(stream)
        with archive.open(PREFIX + "seg.nrrd") as stream:
            labels = read_volume(stream)
        with archive.open(PREFIX + "AbdominalAtlasColors.ctbl") as stream:
            row = next(line.split() for line in stream
                       if b"stomach_and_duodenum" in line.split())
        with archive.open(PREFIX + "Model_13_stomach_and_duodenum.vtk") as stream:
            original = source_vertices(stream)
        license_note = archive.read("abdomen-2016-09/LICENSE.md").decode("utf-8").strip()

    label = int(row[0])
    selected = np.asanyarray(labels.dataobj) == label
    mask = nib.Nifti1Image(selected.astype(np.uint8), labels.affine)
    metrics = measure(mask, ct.header)
    if not metrics["ct_grid_matches"] or not metrics["voxels"]:
        raise ValueError("Combined atlas label is empty or does not match the CT grid")
    # The extractor keeps the largest component. Record the source component count.
    vertices, faces = mask_surface(mask)
    # Follow the abdominal simulator's conversion of this archive's stored CT.
    hu_offset = -1024
    ct_in_label = np.asanyarray(ct.dataobj)[selected].astype(np.int32) + hu_offset
    if obj_path:
        with obj_path.open("x", encoding="utf-8") as stream:
            stream.write(f"# SPL Abdominal Atlas, Talos, Jakab and Kikinis. {SOURCE}\n")
            stream.write(f"# Atlas data license: {LICENSE}\n")
            stream.write("# Label 13, largest component; marching cubes; RAS+ mm; external reference\n")
            np.savetxt(stream, vertices, fmt="v %.5f %.5f %.5f")
            np.savetxt(stream, faces + 1, fmt="f %d %d %d")
    return {
        "source": SOURCE, "license_notice_from_archive": license_note,
        "label_id": label, "label_name": row[1].decode("ascii"), "mask": metrics,
        "stored_ct_to_hu_offset": hu_offset,
        "hu_quantiles_in_label": dict(zip(("p01", "p10", "p50", "p90", "p99"),
                                                np.percentile(ct_in_label, [1, 10, 50, 90, 99]).tolist())),
        "ct_fraction_at_or_below_minus_500": float(np.mean(ct_in_label <= -500)),
        "published_vtk_vertices": len(original), "published_vtk_native_bounds": mesh_bounds(original),
        "derived_obj_vertices": len(vertices), "derived_obj_triangles": len(faces),
        "derived_obj_bounds_ras_mm": mesh_bounds(vertices),
        "asset": str(obj_path) if obj_path else None,
        "role": "combined external shape reference; lumen review pending",
    }


def candidate_metrics(path, cases):
    with ZipFile(path) as archive:
        for case in cases:
            if not re.fullmatch(r"s\d+", case):
                raise ValueError(f"Invalid TotalSegmentator case: {case}")
            ct = read_nifti(archive, f"{case}/ct.nii.gz", header_only=True)
            stomach, duodenum = [read_nifti(archive, f"{case}/segmentations/{organ}.nii.gz")
                                for organ in ("stomach", "duodenum")]
            if any(img.shape != tuple(ct.get_data_shape()) or
                   not np.allclose(img.affine, ct.get_best_affine(), atol=1e-4, rtol=0)
                   for img in (stomach, duodenum)):
                raise ValueError(f"CT grid mismatch for {case}")
            a, b = [np.asanyarray(img.dataobj) > 0 for img in (stomach, duodenum)]
            if not a.any() or not b.any():
                raise ValueError(f"Empty stomach or duodenum mask for {case}")
            image = nib.Nifti1Image((a | b).astype(np.uint8), stomach.affine)
            yield {"case": case, "combined_organ_label": measure(image, ct)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--spl", type=Path, required=True)
    parser.add_argument("--obj", type=Path)
    parser.add_argument("--totalseg", type=Path)
    parser.add_argument("--case", action="append")
    args = parser.parse_args()
    if bool(args.totalseg) != bool(args.case):
        parser.error("--totalseg and --case must be supplied together")
    report = review(args.spl, args.obj)
    if args.case:
        report["totalseg_comparison"] = list(candidate_metrics(args.totalseg, args.case))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
