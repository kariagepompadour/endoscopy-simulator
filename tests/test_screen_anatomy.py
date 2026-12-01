import gzip
import io
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

try:
    from scripts.screen_anatomy import mask_surface, measure, nib, np, screen_airway
    from scripts.review_spl_atlas import read_volume
    from scripts.check_gi_lumen import analyze_pair
    from scripts.trace_airway import build_graph, segment_radius_bound, swept_tip_edges, trace, verify_swept_tip
    from scripts.review_upper_junction import ct_coverage, ct_coverage_inventory, parse_obj
    from scripts.render_anatomy_review import PLANES, axial_stack, closest_focus, low_attenuation_bridge, panel
    from scripts.extract_upper_air_components import components_summary, segment_candidates
    from scripts.review_upper_air_gap import first_connected_threshold, review_crop
    from scripts.compare_upper_air_extension import compare_case
    from skimage import measure as _mesh_dependency
except ModuleNotFoundError as exc:
    if exc.name not in {"nibabel", "numpy", "scipy", "skimage", "PIL"}:
        raise
    raise unittest.SkipTest("Install requirements-analysis.txt to test mask analysis") from exc


class MaskScreeningTests(unittest.TestCase):
    def test_exact_tip_edge_mask_matches_independent_segment_checks(self):
        mask = np.ones((5, 6, 7), dtype=bool)
        mask[1:4, 2:4, 2:5] = False
        spacing = np.array([1., 1.5, 2.])
        graph = build_graph(mask, spacing, (0, 0, 0), [(4, 5, 6)])
        for radius in (0.49, 0.5, 0.8, 1.25):
            expected = [verify_swept_tip(mask, graph.points[[row, col]], spacing, radius)
                        for row, col in zip(graph.rows, graph.cols)]
            np.testing.assert_array_equal(swept_tip_edges(mask, graph, radius), expected)

    def test_tracheal_extension_ignores_unconnected_air_above_reference_label(self):
        ct = np.zeros((9, 9, 10), dtype=np.int16)
        trachea = np.zeros_like(ct, dtype=bool)
        trachea[3:6, 3:6, 1:4] = True
        ct[4, 4, 1:5] = -900
        ct[5, 4, 5] = -900  # Edge contact only with the axial run.
        ct[8, 8, 7:] = -950  # An unrelated superior air pocket.
        affine = np.diag([1., 1., 2., 1.])
        report = compare_case(ct, trachea, affine)
        self.assertEqual(report["seed_ijk"], [4, 4, 3])
        self.assertEqual(report["seed_ras_mm"], [4., 4., 6.])
        for crop in report["crops"].values():
            face, diagonal = crop["results"][:2]
            self.assertEqual(face["beyond_label_mm"], 2)
            self.assertEqual(diagonal["beyond_label_mm"], 4)
            self.assertEqual(face["mask_overlap_voxels"], 3)
            self.assertEqual(diagonal["axial_voxels_above_label"], [1, 1, 0, 0, 0, 0])
        self.assertIsNone(compare_case(np.zeros_like(ct), trachea, affine)["seed_ijk"])

    def test_gap_review_measures_first_connected_hu_and_axial_mask_counts(self):
        ct = np.zeros((6, 6, 6), dtype=np.int16)
        ct[1, 1, 1] = ct[3, 2, 2] = -900
        ct[2, 1, 1] = -350
        seeds = {"lower": (1, 1, 1), "upper": (3, 2, 2)}
        self.assertEqual(first_connected_threshold(ct, seeds, 6), 0)
        self.assertEqual(first_connected_threshold(ct, seeds, 26), -350)
        trachea = ct < -500
        report = review_crop(ct, {"trachea": trachea}, (slice(1, 5),) * 3, seeds, [1, 2])
        self.assertEqual(report["connectivity"][1]["shared_component"]["voxels"], 3)
        self.assertEqual(report["axial"][0]["seed_components_minus500_hu_6_connected"],
                         {"lower": 1, "upper": 0})
        self.assertEqual(report["axial"][1]["original_mask_voxels"], {"trachea": 1})
        self.assertEqual(report["axial"][0]["all_voxels_at_or_below_hu"]["-300"], 2)

    def test_seeded_air_components_respect_threshold_and_connectivity(self):
        ct = np.zeros((5, 5, 5), dtype=np.int16)
        ct[0, 1, 1] = ct[2, 1, 1] = ct[3, 2, 1] = -900
        ct[1, 1, 1] = -400
        seeds = {"lower": (0, 1, 1), "upper": (2, 1, 1), "diagonal": (3, 2, 1), "tissue": (4, 4, 4)}
        components, ids = segment_candidates(ct, seeds, -500, 6)
        self.assertEqual(len(set(ids.values())), 4)
        self.assertIsNone(components["tissue"])
        self.assertEqual(components_summary(components, np.array([10, 20, 30]))["lower"],
                         {"voxels": 1, "bounds_ijk": [[10, 21, 31], [10, 21, 31]], "crop_faces": ["i-"]})
        _, ids = segment_candidates(ct, seeds, -500, 26)
        self.assertEqual(ids["upper"], ids["diagonal"])
        self.assertNotEqual(ids["lower"], ids["upper"])
        _, ids = segment_candidates(ct, seeds, -300, 6)
        self.assertEqual(ids["lower"], ids["upper"])
        self.assertNotEqual(ids["upper"], ids["diagonal"])
        with self.assertRaisesRegex(ValueError, "outside the review region"):
            segment_candidates(ct, {"outside": (-1, 0, 0)}, -500, 6)

    def test_upper_junction_obj_parses_native_geometry_and_checks_faces(self):
        mesh = (b"# File ID : FJ1234\n# English name : Tongue\n"
                b"v 1 2 3\nv 2 2 3\nv 1 3 3\nf 1//1 2//2 3//3\n")
        meta, vertices, faces = parse_obj(mesh)
        self.assertEqual(meta["File ID"], "FJ1234")
        np.testing.assert_array_equal(vertices[0], [1, 2, 3])
        np.testing.assert_array_equal(faces, [[1, 2, 3]])
        with self.assertRaisesRegex(ValueError, "index out of bounds"):
            parse_obj(mesh.replace(b"3//3", b"4//3"))

    def test_neck_scan_coverage_uses_canonical_superior_axis(self):
        data = np.zeros((7, 8, 10), dtype=np.uint8)
        data[3, 5, 2:5] = 1
        image = nib.Nifti1Image(data, np.diag([1.0, 1.0, -2.0, 1.0]))
        with tempfile.TemporaryDirectory() as tmp:
            archive = Path(tmp) / "neck.zip"
            with ZipFile(archive, "w") as z:
                for member in ["ct", "segmentations/trachea", "segmentations/esophagus"]:
                    z.writestr(f"s0001/{member}.nii.gz", gzip.compress(image.to_bytes()))
                z.writestr("s0002/ct.nii.gz", gzip.compress(image.to_bytes()))
            [row] = ct_coverage(archive, ["s0001"])
            self.assertEqual(row["trachea"]["scan_continues_superiorly_mm"], 4.0)
            self.assertEqual(row["esophagus"]["last_superior_label_slice"], 7)
            inventory = ct_coverage_inventory(archive)
            self.assertEqual(inventory["ct_count"], 2)
            self.assertEqual(inventory["ranked"], [row])
            self.assertEqual(inventory["excluded"][0]["case"], "s0002")
            self.assertIn("segmentations/trachea.nii.gz", inventory["excluded"][0]["reason"])

    def test_airway_branch_paths_include_one_identical_trunk(self):
        mask = np.zeros((15, 15, 15), dtype=bool)
        mask[4:11, 4:11, 2:12] = True
        mask[1:14, 4:11, 8:13] = True
        junction = (7, 7, 9)
        graph = build_graph(mask, [1, 1, 1], (7, 7, 4),
                            [junction, (3, 7, 10), (11, 7, 10)])
        first, second = [route[0] for route in graph.find_branch_routes(1)]
        stop = np.flatnonzero(np.all(first == junction, axis=1)).item()
        np.testing.assert_array_equal(first[:stop + 1], second[:stop + 1])
        for path in [first, second]:
            self.assertEqual(len(path), len({tuple(point) for point in path}))

    def test_finite_airway_tip_passes_wide_route_and_rejects_narrow_route(self):
        mask = np.zeros((17, 21, 13), dtype=bool)
        mask[1:16, 2:9, 3:10] = True
        mask[8, 9:18, 6] = True
        graph = build_graph(mask, [1, 1, 1], (5, 5, 6), [(11, 5, 6), (8, 16, 6)])
        self.assertTrue(all(route is not None for route in graph.find_routes()))
        wide, narrow = graph.find_routes(radius_mm=2)
        self.assertIsNone(narrow)
        points, _, distances = wide
        self.assertTrue(verify_swept_tip(mask, points, np.ones(3), 2))
        self.assertFalse(verify_swept_tip(mask, np.array([[8, 15, 6], [8, 16, 6]]),
                                          np.ones(3), 0.5))
        self.assertGreater(segment_radius_bound(distances[:-1], distances[1:],
                                                np.ones(len(points) - 1), np.ones(3)).min(), 2)

    def test_airway_routes_stay_in_foreground_and_reject_disconnected_targets(self):
        mask = np.zeros((13, 13, 13), dtype=bool)
        mask[4:9, 4:9, 2:10] = True
        mask[2:11, 4:9, 8:11] = True
        root, targets = (6, 6, 3), [(2, 6, 9), (10, 6, 9)]
        for (path, length, clearance), target in zip(trace(mask, np.ones(3), root, targets), targets):
            np.testing.assert_array_equal(path[0], root)
            np.testing.assert_array_equal(path[-1], target)
            self.assertTrue(mask[tuple(path.T)].all())
            np.testing.assert_array_equal(np.abs(np.diff(path, axis=0)).sum(axis=1), 1)
            self.assertEqual(length, len(path) - 1)
            self.assertTrue(np.all(clearance > 0))
        mask[6, 6, 12] = True
        with self.assertRaisesRegex(ValueError, "No face-connected route"):
            trace(mask, np.ones(3), root, [(6, 6, 12)])

    def test_lumen_sensitivity_distinguishes_boundary_and_interior_paths(self):
        ct = np.zeros((12, 9, 9), dtype=np.int16)
        first = np.zeros_like(ct, dtype=bool)
        second = first.copy()
        first[1:7, 1:8, 1:8] = True
        second[5:11, 1:8, 1:8] = True
        ct[2:10, 1, 4] = -700
        ct[2:5, 6:8, 6:8] = -700
        args = (ct, first, second, [5, 4, 4], np.ones(3))
        edge = analyze_pair(*args)["results"][0]
        self.assertEqual(len(edge["components"]), 1)
        self.assertEqual(edge["components_with_two_interior_seeds"], 0)
        self.assertFalse(edge["components"][0]["includes_largest_first_label_pocket"])
        ct[2:10, 3, 4] = -700
        interior = analyze_pair(*args)["results"][0]
        self.assertEqual(len(interior["components"]), 2)
        self.assertEqual(interior["components_after_union_erosion_with_two_interior_seeds"], 1)

    def test_atlas_nrrd_lps_transform_and_voxel_order(self):
        header = (b"NRRD0004\ntype: short\ndimension: 3\nspace: left-posterior-superior\n"
                  b"sizes: 2 3 2\nspace directions: (1,0,0) (0,-2,0) (0,0,-3)\n"
                  b"space origin: (4,5,6)\nendian: little\nencoding: gzip\n\n")
        data = np.arange(12, dtype="<i2").reshape(2, 3, 2, order="F")
        img = read_volume(io.BytesIO(header + gzip.compress(data.tobytes(order="F"))))
        np.testing.assert_array_equal(np.asanyarray(img.dataobj), data)
        np.testing.assert_allclose(nib.affines.apply_affine(img.affine, [1, 2, 1]), [-5, -1, 3])

    def test_bridge_requires_a_low_attenuation_path_inside_both_labels(self):
        ct = np.zeros((9, 9, 9))
        first = np.zeros_like(ct, dtype=bool)
        second = first.copy()
        first[2:5, 4, 4] = True
        second[4:7, 4, 4] = True
        ct[2:7, 4, 4] = -700
        args = (ct, first, second, [4, 4, 4], np.ones(3))
        self.assertTrue(all(r["shared_components_voxels"] == [5]
                            for r in low_attenuation_bridge(*args)["results"]))
        first[4, 4, 4] = second[4, 4, 4] = False
        self.assertTrue(all(not r["shared_components_voxels"]
                            for r in low_attenuation_bridge(*args)["results"]))
        self.assertEqual([center[2] for _, center in axial_stack([4, 4, 1], ct.shape)],
                         [0, 1, 2, 3, 4, 5])

    def test_review_slice_focus_and_overlay(self):
        ct = np.zeros((24, 24, 24), dtype=np.int16)
        first = np.zeros_like(ct, dtype=bool)
        second = first.copy()
        first[7:11, 7:13, 7:13] = True
        second[13:17, 7:13, 7:13] = True
        spacing = np.array([1., 1., 2.])
        focus = closest_focus(first, second, spacing)
        self.assertEqual(focus[0], 12)
        base = panel(ct, [first, second], focus, spacing, PLANES[0], 20, (-150, 250), False)
        overlay = panel(ct, [first, second], focus, spacing, PLANES[0], 20, (-150, 250), True)
        self.assertEqual(overlay.size, (370, 378))
        pixels = np.asarray(overlay)
        self.assertTrue(np.any(pixels[..., 0] > pixels[..., 2] + 40.0))
        self.assertFalse(np.any(np.asarray(base)[..., 0] > np.asarray(base)[..., 2] + 40.0))

    def test_fragment_and_boundary_detection(self):
        data = np.zeros((12, 12, 12), dtype=np.uint8)
        data[:3, 4:7, 4:7] = 1
        data[10, 10, 10] = 1
        image = nib.Nifti1Image(data, np.diag([1, 2, 3, 1]))
        result = measure(image, image.header)
        self.assertTrue(result["ct_grid_matches"])
        self.assertEqual(result["components_6_connected"], 2)
        self.assertEqual(result["voxels"], 28)
        self.assertEqual(result["image_boundary_faces"], ["i-"])
        self.assertAlmostEqual(result["largest_fraction"], 27 / 28, places=6)
        shifted = image.header.copy()
        shifted.set_sform(np.diag([2, 2, 3, 1]), code=2)
        self.assertFalse(measure(image, shifted)["ct_grid_matches"])

    def test_zip_screening_and_surface_world_coordinates(self):
        data = np.zeros((12, 12, 12), dtype=np.uint8)
        data[3:6, 4:7, 5:8] = 1
        data[10, 10, 10] = 1
        affine = np.array([[-2, 0, 0, 10], [0, 2, 0, 20], [0, 0, 3, 30], [0, 0, 0, 1]])
        image = nib.Nifti1Image(data, affine)
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "airway.zip"
            with ZipFile(path, "w") as archive:
                for suffix in ("", "_label_airways"):
                    archive.writestr(f"AeroPath/7/7_CT_HR{suffix}.nii.gz",
                                     gzip.compress(image.to_bytes()))
            self.assertEqual(list(screen_airway(path))[0]["mask"]["voxels"], 28)
        points, faces = mask_surface(image)
        np.testing.assert_allclose(points.min(axis=0), [-1, 27, 43.5])
        np.testing.assert_allclose(points.max(axis=0), [5, 33, 52.5])
        a, b, c = np.moveaxis(points[faces], 1, 0)
        signed_volume = np.sum(a * np.cross(b, c)) / 6
        self.assertGreater(signed_volume, 0)
