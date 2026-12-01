#!/usr/bin/env python3
"""Assemble atlas landmarks and inventory same-scan neck CT coverage."""
import argparse
import hashlib
import json
from pathlib import Path
import re
from zipfile import ZipFile

import nibabel as nib
import numpy as np

if __package__:
    from .render_anatomy_review import PLANES, load_case, plate
    from .screen_anatomy import read_nifti
else:
    from render_anatomy_review import PLANES, load_case, plate
    from screen_anatomy import read_nifti


SOURCE = "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html"
LICENSE = "https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html"
ATTRIBUTION = ("BodyParts3D, © The Database Center for Life Science licensed "
               "under CC Attribution 4.0 International")
PARTS = {
    "FJ2761": "tongue", "FJ3289": "mandible",
    "FJ3273": "left_palatine_bone", "FJ3379": "right_palatine_bone",
    "FJ2747": "left_superior_constrictor", "FJ2759": "right_superior_constrictor",
    "FJ2754": "left_middle_constrictor", "FJ2742": "right_middle_constrictor",
    "FJ2740": "left_inferior_constrictor", "FJ2752": "right_inferior_constrictor",
    "FJ2772": "hyoid_bone", "FJ2770": "epiglottis", "FJ2769": "cricoid_cartilage",
    "FJ2808": "thyroid_cartilage", "FJ2775": "left_arytenoid", "FJ2792": "right_arytenoid",
    "FJ2787": "left_vocal_ligament", "FJ2805": "right_vocal_ligament",
    "FJ2541": "trachea", "FJ2563": "esophagus",
}
ALIASES = {"FJ2440": "FJ2769", "FJ3201": "FJ2772"}


def metadata(lines):
    result = {}
    for line in lines:
        if not line.startswith("#"):
            break
        if " : " in line:
            key, value = line[1:].split(" : ", 1)
            result[key.strip()] = value.strip()
    return result


def parse_obj(raw):
    lines = raw.decode("utf-8", errors="replace").splitlines()
    vertices, faces = [], []
    for line in lines:
        fields = line.split()
        if not fields or fields[0] not in ("v", "f"):
            continue
        if len(fields) != 4:
            raise ValueError("Expected three coordinates or a triangular face")
        if fields[0] == "v":
            vertices.append([float(v) for v in fields[1:]])
        else:
            faces.append([int(v.split("/")[0]) for v in fields[1:]])
    vertices, faces = np.asarray(vertices), np.asarray(faces)
    if not vertices.size or not faces.size or not np.isfinite(vertices).all():
        raise ValueError("Invalid or empty BodyParts3D geometry")
    if faces.min() < 1 or faces.max() > len(vertices):
        raise ValueError("BodyParts3D face index out of bounds")
    return metadata(lines), vertices, faces


def atlas_report(path, output):
    catalog, groups, aliases = [], [], []
    with ZipFile(path) as archive:
        found = {}
        for member in archive.namelist():
            if not member.lower().endswith(".obj"):
                continue
            with archive.open(member) as stream:
                header = metadata(stream.read(1600).decode("ascii", "replace").splitlines())
            if "File ID" not in header:
                continue
            file_id = header["File ID"]
            if file_id in found:
                raise ValueError(f"Duplicate archive ID: {file_id}")
            found[file_id] = member
            if "English name" in header:
                catalog.append({"id": file_id, "name": header["English name"]})
        for file_id, part in PARTS.items():
            header, vertices, faces = parse_obj(archive.read(found[file_id]))
            groups.append((part, vertices, faces, {
                "part": part, "member": found[file_id], "name": header["English name"],
                "concept_id": header["Concept ID"], "representation_id": header["Representation ID"],
                "vertices": len(vertices), "triangles": len(faces),
                "native_bounds_mm": [vertices.min(axis=0).tolist(), vertices.max(axis=0).tolist()],
            }))
        for duplicate, chosen in ALIASES.items():
            _, v_a, f_a = parse_obj(archive.read(found[duplicate]))
            _, v_b, f_b = parse_obj(archive.read(found[chosen]))
            aliases.append({"excluded": duplicate, "included": chosen,
                            "identical_coordinates_and_faces": bool(
                                np.array_equal(v_a, v_b) and np.array_equal(f_a, f_b))})
    with output.open("x", encoding="utf-8") as stream:
        stream.write(f"# {ATTRIBUTION}\n# Source: {SOURCE}\n# License: {LICENSE}\n")
        stream.write("# Selected original part coordinates in native atlas mm; faces reindexed; no added lumen.\n")
        offset = 0
        for part, vertices, faces, facts in groups:
            stream.write(f"# {facts['member']} {facts['concept_id']}\no {part}\n")
            np.savetxt(stream, vertices, fmt="v %.9g %.9g %.9g")
            np.savetxt(stream, faces + offset, fmt="f %d %d %d")
            offset += len(vertices)
    search = ("oral cavity", "cavity of mouth", "oropharynx", "hypopharynx",
              "laryngopharynx", "glottis", "vocal fold", "pharyngeal lumen", "soft palate")
    with output.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    return {
        "source": SOURCE, "license": LICENSE, "attribution": ATTRIBUTION,
        "archive": path.name, "atlas_catalog_entry_count": len(catalog),
        "native_coordinate_frame": "unchanged BodyParts3D mm, unregistered",
        "mesh": str(output), "mesh_sha256": digest,
        "parts": [facts for _, _, _, facts in groups], "excluded_variants": aliases,
        "catalog_search_by_name": {name: [row for row in catalog
                                          if re.search(r"\b" + re.escape(name) + r"\b",
                                                       row["name"], re.IGNORECASE)]
                                   for name in search},
    }


def ct_coverage(path, cases):
    rows = []
    with ZipFile(path) as archive:
        for case in cases:
            header = read_nifti(archive, f"{case}/ct.nii.gz", header_only=True)
            result = {"case": case}
            for organ in ("trachea", "esophagus"):
                member = f"{case}/segmentations/{organ}.nii.gz"
                raw = read_nifti(archive, member)
                if raw.shape != tuple(header.get_data_shape()) or not np.allclose(
                    raw.affine, header.get_best_affine(), rtol=0, atol=1e-4
                ):
                    raise ValueError(f"CT grid mismatch: {member}")
                image = nib.as_closest_canonical(raw)
                spacing = nib.affines.voxel_sizes(image.affine)
                if not np.allclose(image.affine[:3, :3], np.diag(spacing), atol=1e-3, rtol=0):
                    raise ValueError(f"Expected non-oblique CT for superior coverage: {case}")
                mask = np.asanyarray(image.dataobj) > 0
                occupied = np.flatnonzero(mask.any(axis=(0, 1)))
                if not len(occupied):
                    raise ValueError(f"Empty organ mask: {member}")
                last = int(occupied[-1])
                result[organ] = {"last_superior_label_slice": last,
                                 "scan_continues_superiorly_mm": round((mask.shape[2] - 1 - last) * spacing[2], 2)}
            rows.append(result)
    return rows


def ct_coverage_inventory(path):
    """Rank scans with both aligned, nonempty labels and record exclusions."""
    with ZipFile(path) as archive:
        cases = sorted({name.removesuffix("/ct.nii.gz") for name in archive.namelist()
                        if name.endswith("/ct.nii.gz")})
    ranked = []
    excluded = []
    for case in cases:
        try:
            ranked.extend(ct_coverage(path, [case]))
        except (KeyError, ValueError) as exc:
            excluded.append({"case": case, "reason": str(exc)})
    ranked.sort(key=lambda row: -row["trachea"]["scan_continues_superiorly_mm"])
    return {"ct_count": len(cases), "ranked": ranked, "excluded": excluded}


def neck_plate(path, case, output):
    """Display scan coverage above the tracheal label endpoint."""
    with ZipFile(path) as archive:
        ct, masks, affine = load_case(archive, f"{case}/ct.nii.gz",
                                      [f"{case}/segmentations/{name}.nii.gz"
                                       for name in ("trachea", "esophagus")])
    spacing = nib.affines.voxel_sizes(affine)
    trachea = masks[0]
    last = int(np.flatnonzero(trachea.any(axis=(0, 1)))[-1])
    start = max(0, last - round(6 / spacing[2]))
    coordinates = np.argwhere(trachea[:, :, start:last + 1])
    x, y = np.rint(np.median(coordinates[:, :2], axis=0)).astype(int).tolist()
    indices = {mm: last + round(mm / spacing[2]) for mm in (0, 12, 30, 48)}
    rows = [(PLANES[2], [x, y, min(indices[30], ct.shape[2] - 1)])]
    rows.extend((PLANES[0], [x, y, index]) for index in indices.values() if index < ct.shape[2])
    return plate(output, f"{case} | CT coverage above the tracheal mask",
                 "Cyan: trachea / Amber: esophagus / Review of scan coverage",
                 ct, masks, affine, rows, 110, (-180, 240))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bodyparts", type=Path)
    parser.add_argument("--obj", type=Path)
    parser.add_argument("--ct-inventory", action="store_true", help="Report coverage for every CT in the archive")
    parser.add_argument("--totalseg", type=Path)
    parser.add_argument("--case", action="append", default=[])
    parser.add_argument("--neck-case")
    parser.add_argument("--neck-png", type=Path)
    args = parser.parse_args()
    if args.ct_inventory:
        if not args.totalseg or any((args.bodyparts, args.obj, args.case, args.neck_case, args.neck_png)):
            parser.error("--ct-inventory requires --totalseg and takes no other arguments")
        print(json.dumps(ct_coverage_inventory(args.totalseg), indent=2))
        return
    if not args.bodyparts or not args.obj:
        parser.error("Provide --bodyparts and --obj for landmark export")
    if bool(args.totalseg) != bool(args.case) or any(not re.fullmatch(r"s\d+", case) for case in args.case):
        parser.error("Provide --totalseg and cases with IDs such as s1371 together")
    if bool(args.neck_case) != bool(args.neck_png) or (args.neck_case and args.neck_case not in args.case):
        parser.error("Provide --neck-case from the selected cases and --neck-png together")
    coverage = ct_coverage(args.totalseg, args.case) if args.totalseg else []
    report = atlas_report(args.bodyparts, args.obj)
    report["ct_coverage"] = coverage
    if args.neck_case:
        report["neck_review"] = neck_plate(args.totalseg, args.neck_case, args.neck_png)
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
