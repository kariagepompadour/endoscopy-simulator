#!/usr/bin/env python3
"""Export local CT slice review plates with aligned mask overlays."""
import argparse
import json
from pathlib import Path
import re
from zipfile import ZipFile

import nibabel as nib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from scipy.spatial import cKDTree

if __package__:
    from .screen_anatomy import airway_members, crop_mask, read_nifti
else:
    from screen_anatomy import airway_members, crop_mask, read_nifti


COLORS = [(85, 210, 252), (255, 190, 70), (242, 118, 197)]
PLANES = ((2, 0, 1, "Axial", "L", "R", "A", "P"),
          (1, 0, 2, "Coronal", "L", "R", "S", "I"),
          (0, 1, 2, "Sagittal", "P", "A", "S", "I"))


def load_case(archive, ct_name, mask_names):
    original = read_nifti(archive, ct_name)
    ct = nib.as_closest_canonical(original)
    affine = ct.affine
    directions = affine[:3, :3] / nib.affines.voxel_sizes(affine)
    if np.max(np.abs(directions - np.eye(3))) > 0.03:
        raise ValueError("Oblique voxel grid: orthogonal reformat is required before rendering")
    masks = []
    for name in mask_names:
        image = read_nifti(archive, name)
        if image.shape != original.shape or not np.allclose(
            image.affine, original.affine, atol=1e-4, rtol=0
        ):
            raise ValueError(f"CT grid mismatch: {name}")
        mask = np.asanyarray(nib.as_closest_canonical(image).dataobj) > 0
        if not mask.any():
            raise ValueError(f"Empty mask: {name}")
        masks.append(mask)
    return np.asanyarray(ct.dataobj), masks, affine


def closest_focus(a, b, spacing):
    _, bounds = crop_mask(a | b)
    a, b = a[bounds], b[bounds]
    pa = np.argwhere(a & ~ndimage.binary_erosion(a))
    pb = np.argwhere(b & ~ndimage.binary_erosion(b))
    distances, nearest = cKDTree(pa * spacing).query(pb * spacing)
    close = np.flatnonzero(distances <= distances.min() + 1.5)
    middle = (pb[close] + pa[nearest[close]]) / 2
    # Choose an actual surface-pair midpoint instead of averaging remote contacts.
    index = np.argmin(np.linalg.norm((middle - np.median(middle, axis=0)) * spacing, axis=1))
    focus = middle[index] + [span.start for span in bounds]
    return np.rint(focus).astype(int).tolist()


def panel(ct, masks, center, spacing, plane, fov, window, overlay):
    axis, x, y, name, left, right, top, bottom = plane
    bounds = [slice(None)] * 3
    bounds[axis] = int(center[axis])
    for d in (x, y):
        radius = int(np.ceil(fov / (2 * spacing[d])))
        bounds[d] = slice(max(0, center[d] - radius), min(ct.shape[d], center[d] + radius + 1))
    bounds = tuple(bounds)
    lo, hi = window
    pixels = np.rint(np.clip((ct[bounds].T[::-1].astype(np.float32) - lo) / (hi - lo),
                             0, 1) * 255).astype(np.uint8)
    rgb = np.repeat(pixels[..., None], 3, axis=-1)
    base = Image.fromarray(rgb)
    physical = np.array([pixels.shape[1] * spacing[x], pixels.shape[0] * spacing[y]])
    size = tuple(np.maximum(1, np.rint(328 * physical / fov)).astype(int))
    base = base.resize(size, Image.Resampling.BILINEAR)
    if overlay:
        for mask, color in zip(masks, COLORS):
            full_slice = np.take(mask, center[axis], axis=axis)
            full_edge = full_slice & ~ndimage.binary_erosion(full_slice)
            mm = mask[bounds].T[::-1]
            edge = full_edge[tuple(bounds[d] for d in range(3) if d != axis)].T[::-1]
            alpha = Image.fromarray(np.where(edge, 234, np.where(mm, 45, 0)).astype(np.uint8))
            base.paste(color, (0, 0, *size), alpha.resize(size, Image.Resampling.NEAREST))
    tile = Image.new("RGB", (370, 378), "#111923")
    tile.paste(base, ((370 - size[0]) // 2, (348 - size[1]) // 2 + 16))
    draw = ImageDraw.Draw(tile)
    draw.text((10, 5), f"{name} | slice {center[axis]} | {'overlay' if overlay else 'CT'}", fill="white")
    for position, direction in [((177, 23), top), ((177, 360), bottom),
                                ((7, 182), left), ((353, 182), right)]:
        draw.text(position, direction, fill="white", stroke_width=1, stroke_fill="black")
    bar_mm = 20 if fov < 100 else 50
    bar_px = round(328 * bar_mm / fov)
    draw.line((18, 365, 18 + bar_px, 365), fill="white", width=2)
    draw.text((23 + bar_px, 358), f"{bar_mm} mm", fill="white")
    return tile


def plate(path, title, subtitle, ct, masks, affine, rows, fov, window):
    spacing = nib.affines.voxel_sizes(affine)
    sheet = Image.new("RGB", (760, 72 + 382 * len(rows)), "#070d14")
    draw = ImageDraw.Draw(sheet)
    draw.text((10, 9), title, fill="white", font_size=19)
    draw.text((10, 39), subtitle, fill="#c8d8e5", font_size=12)
    for row, (plane, center) in enumerate(rows):
        for col in range(2):
            tile = panel(ct, masks, center, spacing, plane, fov, window, bool(col))
            sheet.paste(tile, (8 + 374 * col, 67 + 382 * row))
    sheet.save(path, optimize=True)
    return {"image": path.name, "window": list(window), "fov_mm": fov,
            "slices": [{"plane": plane[3], "focus_ijk": center,
                        "focus_ras_mm": nib.affines.apply_affine(affine, center).round(2).tolist()}
                       for plane, center in rows]}


def airway_rows(mask):
    crop, bounds = crop_mask(mask)
    starts = np.array([s.start for s in bounds])
    middle = ((np.array(crop.shape) - 1) // 2).tolist()
    ap = int(np.argmax(crop.sum(axis=(0, 2))))
    rows = [(PLANES[1], (starts + [middle[0], ap, middle[2]]).tolist())]
    for fraction in (0.88, 0.65, 0.42):
        z = round(fraction * (crop.shape[2] - 1))
        rows.append((PLANES[0], (starts + [middle[0], middle[1], z]).tolist()))
    return rows


def axial_stack(center, shape, radius=4):
    return [(PLANES[0], [*center[:2], index]) for index in
            range(max(0, center[2] - radius), min(shape[2], center[2] + radius + 1))]


def low_attenuation_bridge(ct, first, second, center, spacing, radius_mm=12):
    """Count shared low-attenuation components within the local label union."""
    radii = np.ceil(radius_mm / spacing).astype(int)
    bounds = tuple(slice(max(0, point - radius), min(size, point + radius + 1))
                   for point, radius, size in zip(center, radii, ct.shape))
    a, b = first[bounds], second[bounds]
    within = np.ogrid[tuple(slice(span.start, span.stop) for span in bounds)]
    sphere = sum(((axis - point) * step) ** 2
                 for axis, point, step in zip(within, center, spacing)) <= radius_mm ** 2
    union = (a | b) & sphere
    report = []
    for threshold in (-500, -300):
        low = (ct[bounds] <= threshold) & union
        for connectivity in (1, 3):
            labels, _ = ndimage.label(low, structure=ndimage.generate_binary_structure(3, connectivity))
            first_labels = np.unique(labels[a & ~b & low])
            second_labels = np.unique(labels[b & ~a & low])
            shared = np.intersect1d(first_labels, second_labels)
            components = []
            for label in shared:
                component = labels == label
                components.append({"first_only": int((component & a & ~b).sum()),
                                   "overlap": int((component & a & b).sum()),
                                   "second_only": int((component & b & ~a).sum())})
            report.append({"threshold": threshold, "connectivity": 6 if connectivity == 1 else 26,
                           "shared_components_voxels": [sum(c.values()) for c in components],
                           "distribution_by_label": components})
    return {"radius_mm": radius_mm, "results": report}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sources = parser.add_mutually_exclusive_group(required=True)
    sources.add_argument("--totalseg", type=Path)
    sources.add_argument("--aeropath", type=Path)
    parser.add_argument("--case", action="append", required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--gi-stack", action="store_true", help="Review consecutive axial slices and local low attenuation")
    args = parser.parse_args()
    if args.gi_stack and not args.totalseg:
        parser.error("--gi-stack requires --totalseg")
    args.out.mkdir(parents=True, exist_ok=True)
    records = []
    with ZipFile(args.totalseg or args.aeropath) as archive:
        for case in args.case:
            if args.totalseg:
                if not re.fullmatch(r"s\d+", case):
                    parser.error("TotalSegmentator cases have the form s0461")
                organs = ("esophagus", "stomach", "duodenum")
                ct_name = f"{case}/ct.nii.gz"
                names = [f"{case}/segmentations/{organ}.nii.gz" for organ in organs]
                ct, masks, affine = load_case(archive, ct_name, names)
                spacing = nib.affines.voxel_sizes(affine)
                for i, junction in enumerate(("esophagus-stomach", "stomach-duodenum")):
                    center = closest_focus(masks[i], masks[i + 1], spacing)
                    suffix = "-axial-stack" if args.gi_stack else ""
                    name = args.out / f"totalseg-{case}-{junction}{suffix}.png"
                    rows = axial_stack(center, ct.shape) if args.gi_stack else [(p, center) for p in PLANES]
                    record = plate(name, f"{case} | {junction} label proximity",
                                   "Cyan: esophagus  /  Amber: stomach  /  Pink: duodenum  |  local review",
                                   ct, masks, affine, rows, 92, (-150, 250))
                    if args.gi_stack:
                        record["low_attenuation"] = low_attenuation_bridge(
                            ct, masks[i], masks[i + 1], center, spacing
                        )
                    records.append(record)
                del ct, masks
            else:
                if not case.isdecimal() or not 1 <= int(case) <= 27:
                    parser.error("AeroPath cases are numbered 1–27")
                ct_name, mask_name = airway_members(int(case))
                ct, masks, affine = load_case(archive, ct_name, [mask_name])
                name = args.out / f"aeropath-{int(case):02d}-airway.png"
                records.append(plate(name, f"AeroPath {case} | Airway review",
                                     "Cyan: source airway mask  |  local review",
                                     ct, masks, affine, airway_rows(masks[0]), 250, (-1000, 100)))
                del ct, masks
    (args.out / "slices.json").write_text(json.dumps(records, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
