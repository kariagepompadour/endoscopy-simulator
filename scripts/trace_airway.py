#!/usr/bin/env python3
"""Trace local review paths within a source airway mask."""
import argparse
from dataclasses import dataclass
import json
from pathlib import Path
from zipfile import ZipFile

import nibabel as nib
import numpy as np
from scipy.ndimage import binary_erosion
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra

if __package__:
    from .screen_anatomy import airway_members, interior_distance, read_nifti
else:
    from screen_anatomy import airway_members, interior_distance, read_nifti


def segment_radius_bound(first_distance, second_distance, step_length, spacing):
    """Conservative radius along an edge, including the space between centers."""
    # Every background cell lies within half a voxel diagonal of its center.
    # Every point on a graph edge lies within half a step of an endpoint.
    return (np.minimum(first_distance, second_distance)
            - np.linalg.norm(spacing) / 2 - step_length / 2)


@dataclass
class AirwayGraph:
    points: np.ndarray
    distances: np.ndarray
    rows: np.ndarray
    cols: np.ndarray
    weights: np.ndarray
    radius_bounds: np.ndarray
    seed_ids: np.ndarray
    spacing: np.ndarray

    def find_routes(self, radius_mm=0, source_index=0, target_indices=None, blocked=None, allowed_edges=None):
        """Return one route per target, with None for an unreachable target."""
        start_id = self.seed_ids[source_index]
        target_ids = self.seed_ids[1:] if target_indices is None else self.seed_ids[target_indices]
        allowed = self.radius_bounds > radius_mm if radius_mm else np.ones(len(self.rows), dtype=bool)
        if allowed_edges is not None:
            allowed &= allowed_edges
        if blocked is not None:
            allowed &= ~blocked[self.rows] & ~blocked[self.cols]
        graph = coo_matrix((self.weights[allowed], (self.rows[allowed], self.cols[allowed])),
                           shape=(len(self.points), len(self.points))).tocsr()
        costs, predecessors = dijkstra(graph, directed=False, indices=start_id,
                                       return_predecessors=True)
        routes = []
        endpoint_bounds = self.distances - np.linalg.norm(self.spacing) / 2
        for target in target_ids:
            if (not np.isfinite(costs[target]) or
                    (radius_mm and min(endpoint_bounds[start_id], endpoint_bounds[target]) <= radius_mm)):
                routes.append(None)
                continue
            path = [target]
            while path[-1] != start_id:
                path.append(predecessors[path[-1]])
            ids = path[::-1]
            points = self.points[ids]
            steps = np.linalg.norm(np.diff(points, axis=0) * self.spacing, axis=1)
            routes.append((points, float(steps.sum()), self.distances[ids]))
        return routes

    def find_branch_routes(self, radius_mm):
        """Use seed 1 as the shared stopping point without doubling back."""
        trunk, = self.find_routes(radius_mm, target_indices=[1])
        if trunk is None:
            return [None] * (len(self.seed_ids) - 2)
        blocked_points = set(map(tuple, trunk[0][:-1]))
        blocked = np.array([tuple(point) in blocked_points for point in self.points])
        tails = self.find_routes(radius_mm, source_index=1, target_indices=list(range(2, len(self.seed_ids))),
                                 blocked=blocked)
        return [
            None if tail is None else (
                np.concatenate((trunk[0], tail[0][1:])), trunk[1] + tail[1],
                np.concatenate((trunk[2], tail[2][1:])),
            )
            for tail in tails
        ]


def build_graph(mask, spacing, root, targets, margin_mm=30):
    """Use face-adjacent voxels and favor routes further from background."""
    spacing = np.asarray(spacing, dtype=float)
    seeds = np.array([root, *targets], dtype=int)
    extent = np.array(mask.shape)
    if np.any(seeds < 0) or np.any(seeds >= extent) or not mask[tuple(seeds.T)].all():
        raise ValueError("All route seeds must lie inside the mask")
    pad = np.ceil(margin_mm / spacing).astype(int)
    start = np.maximum(0, seeds.min(axis=0) - pad)
    stop = np.minimum(extent, seeds.max(axis=0) + pad + 1)
    bounds = tuple(slice(lo, hi) for lo, hi in zip(start, stop))
    crop = mask[bounds]
    points = np.argwhere(crop)
    distance = interior_distance(crop, spacing)
    lookup = np.full(crop.shape, -1, dtype=np.int32)
    lookup[tuple(points.T)] = np.arange(len(points), dtype=np.int32)
    rows, cols, weights, radius_bounds = [], [], [], []
    for axis in range(3):
        low, high = [slice(None)] * 3, [slice(None)] * 3
        low[axis], high[axis] = slice(None, -1), slice(1, None)
        low, high = tuple(low), tuple(high)
        edge = crop[low] & crop[high]
        rows.append(lookup[low][edge])
        cols.append(lookup[high][edge])
        first, second = distance[low][edge], distance[high][edge]
        clearance = np.minimum(first, second)
        weights.append(spacing[axis] * (1 + 12 / clearance**2))
        radius_bounds.append(segment_radius_bound(first, second, spacing[axis], spacing))
    return AirwayGraph(points + start, distance[tuple(points.T)],
                       np.concatenate(rows), np.concatenate(cols), np.concatenate(weights),
                       np.concatenate(radius_bounds), lookup[tuple((seeds - start).T)], spacing)


def trace(mask, spacing, root, targets, margin_mm=30):
    routes = build_graph(mask, spacing, root, targets, margin_mm).find_routes()
    if any(route is None for route in routes):
        raise ValueError("No face-connected route between seeds inside the cropped mask")
    return routes


def verify_swept_tip(mask, points, spacing, radius):
    """Check axis-aligned segments directly against boxes of background voxels."""
    extent = np.asarray(mask.shape)
    spacing = np.asarray(spacing)
    pad = np.ceil(radius / spacing + 0.5).astype(int)
    for a, b in zip(points, points[1:] if len(points) > 1 else points):
        if np.count_nonzero(a != b) > 1:
            raise ValueError("Swept-tip verification requires axis-aligned segments")
        lo, hi = np.minimum(a, b), np.maximum(a, b)
        if np.any(np.minimum(lo + 0.5, extent - 0.5 - hi) * spacing <= radius):
            return False
        start = np.maximum(0, lo - pad)
        stop = np.minimum(extent, hi + pad + 1)
        bounds = tuple(slice(l, h) for l, h in zip(start, stop))
        background = np.argwhere(~mask[bounds]) + start
        # The segment is a degenerate axis-aligned box. Interval gaps on each
        # axis give the distance to a closed background voxel box.
        gaps = np.maximum(0, np.maximum(lo - background - 0.5, background - 0.5 - hi))
        if np.any(np.sum((gaps * spacing)**2, axis=1) <= radius**2):
            return False
    return True


def swept_tip_edges(mask, graph, radius):
    """Find every face edge whose swept sphere clears closed background voxel boxes."""
    steps = graph.points[graph.cols] - graph.points[graph.rows]
    pad = np.ceil(radius / graph.spacing + 1.5).astype(int)
    offsets = np.moveaxis(np.indices(tuple(2 * pad + 1)), 0, -1) - pad
    allowed = np.zeros(len(steps), dtype=bool)
    for axis, direction in enumerate(np.eye(3, dtype=int)):
        # Use the same box-to-segment distance as verify_swept_tip. Erosion
        # requires every intersecting voxel to be foreground, including at crop edges.
        gaps = np.maximum(0, np.maximum(-offsets - 0.5, offsets - direction - 0.5))
        footprint = np.sum((gaps * graph.spacing)**2, axis=-1) <= radius**2
        fits = binary_erosion(mask, structure=footprint, border_value=0)
        edges = steps[:, axis] == 1
        allowed[edges] = fits[tuple(graph.points[graph.rows[edges]].T)]
    return allowed


def route_record(route, target, image, spacing):
    points, length, distances = route
    steps = np.linalg.norm(np.diff(points, axis=0) * spacing, axis=1)
    if steps.size:
        radius = segment_radius_bound(distances[:-1], distances[1:], steps, spacing).min()
    else:
        radius = distances[0] - np.linalg.norm(spacing) / 2
    return {
        "target_ijk": target, "path_ijk": points.tolist(), "length_mm": round(length, 3),
        "minimum_distance_to_background_voxel_center_mm": round(float(distances.min()), 3),
        "guaranteed_diameter_lower_bound_mm": float(2 * max(0, radius)),
        "path_ras_mm": nib.affines.apply_affine(image.affine, points).round(3).tolist(),
    }


def seed(text):
    try:
        xyz = tuple(map(int, text.split(",")))
        if len(xyz) == 3:
            return xyz
    except ValueError:
        pass
    raise argparse.ArgumentTypeError("Use voxel coordinates i,j,k")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--aeropath", type=Path, required=True)
    parser.add_argument("--case", type=int, required=True)
    parser.add_argument("--root", type=seed, required=True)
    parser.add_argument("--target", type=seed, required=True, action="append")
    parser.add_argument("--junction", type=seed, help="Optional common stopping point before route selection")
    parser.add_argument("--diameter-mm", action="append", type=float, default=[],
                        help="Require a spherical tip of this test diameter to fit")
    args = parser.parse_args()
    if any(not np.isfinite(diameter) or diameter <= 0 for diameter in args.diameter_mm):
        parser.error("--diameter-mm must be positive and finite")
    if args.junction and args.junction in [args.root, *args.target]:
        parser.error("--junction must differ from both the root and the targets")
    ct_name, mask_name = airway_members(args.case)
    with ZipFile(args.aeropath) as archive:
        original = read_nifti(archive, mask_name)
        ct = read_nifti(archive, ct_name, header_only=True)
    if original.shape != tuple(ct.get_data_shape()) or not np.allclose(
        original.affine, ct.get_best_affine(), rtol=0, atol=1e-4
    ):
        raise ValueError("CT and mask grids differ")
    image = nib.as_closest_canonical(original)
    mask = np.asanyarray(image.dataobj) > 0
    spacing = nib.affines.voxel_sizes(image.affine)
    unit_axes = image.affine[:3, :3] / spacing
    if not np.allclose(unit_axes.T @ unit_axes, np.eye(3), atol=1e-6, rtol=0):
        raise ValueError("The clearance calculation requires an orthogonal voxel grid")
    seeds = [args.junction, *args.target] if args.junction else args.target
    graph = build_graph(mask, spacing, args.root, seeds)
    find_routes = graph.find_branch_routes if args.junction else graph.find_routes
    routes = find_routes(0)
    if any(route is None for route in routes):
        raise ValueError("No face-connected route between seeds inside the cropped mask")
    output = [route_record(route, target, image, spacing)
              for route, target in zip(routes, args.target)]
    diameter_checks = []
    for diameter in args.diameter_mm:
        items = []
        for route, target in zip(find_routes(diameter / 2), args.target):
            if route and not verify_swept_tip(mask, route[0], spacing, diameter / 2):
                raise RuntimeError("Conservative graph result failed the background-box check")
            items.append({"target_ijk": target,
                          "status": "verified_in_mask" if route else "not_verified",
                          "route": route_record(route, target, image, spacing) if route else None})
        diameter_checks.append({"diameter_mm": diameter, "targets": items})
    print(json.dumps({
        "case": args.case, "root_ijk": args.root, "mask_member": mask_name,
        "junction_ijk": args.junction,
        "junction_ras_mm": (nib.affines.apply_affine(image.affine, args.junction).round(3).tolist()
                            if args.junction else None),
        "coordinate_frame": "closest canonical voxel grid and RAS+ mm", "review": "pending",
        "source": "https://doi.org/10.5281/zenodo.10069289",
        "license": "https://creativecommons.org/licenses/by/4.0/",
        "method": "6-connected distance-weighted voxel paths; 30 mm seed-box margin",
        "verification": "passing segments independently checked against background voxel boxes",
        "tip_model": "sphere swept along straight voxel-center edges; no shaft or deformation",
        "routes": output,
        "diameter_checks": diameter_checks,
    }, indent=2))


if __name__ == "__main__":
    main()
