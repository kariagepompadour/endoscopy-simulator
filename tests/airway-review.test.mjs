import test from 'node:test';
import assert from 'node:assert/strict';
import {aimedBranch, branchAimPoints, caseFilePair, pointAt, routePath, parseReport, parseMesh,
        reviewPosition, startPractice, traversedPoints, updatePractice} from '../src/airway-review-data.mjs';

test('the case picker accepts one OBJ and one JSON in either order', () => {
  const mesh = {name: 'case.OBJ'};
  const report = {name: 'case.json'};
  assert.deepEqual(caseFilePair([report, mesh]), {mesh, report});
  assert.deepEqual(caseFilePair([mesh, report]), {mesh, report});
  assert.equal(caseFilePair([mesh]), null);
  assert.equal(caseFilePair([mesh, mesh]), null);
  assert.equal(caseFilePair([mesh, report, {name: 'extra.json'}]), null);
});

test('practice records entries rather than choices and completes only at the target endpoint', () => {
  const trunk = routePath([[0, 0, 0], [0, 0, 2]]);
  const check = {trunk, targets: [
    routePath([...trunk.points, [4, 0, 2]]),
    routePath([...trunk.points, [-4, 0, 2]]),
  ]};
  let practice = startPractice(1);
  const move = (route, offset) => {
    practice = updatePractice(practice, check, reviewPosition(check, route, offset));
  };
  move(0, 2);
  assert.equal(practice.wrongEntries, 0);
  move(0, 3);
  move(0, 6);
  assert.equal(practice.wrongEntries, 1);
  assert.equal(practice.complete, false);
  move(0, 1);
  move(0, 3);
  assert.equal(practice.wrongEntries, 2);
  move(0, 1);
  move(1, 5);
  assert.equal(practice.complete, false);
  move(1, 6);
  assert.equal(practice.complete, true);
  move(0, 6);
  assert.equal(practice.wrongEntries, 2);
});

test('the overview trail follows the exact path and shrinks on withdrawal', () => {
  const path = routePath([[0, 0, 0], [2, 0, 0], [2, 4, 0]]);
  assert.deepEqual(traversedPoints(path, 4), [[0, 0, 0], [2, 0, 0], [2, 2, 0]]);
  assert.deepEqual(traversedPoints(path, 1), [[0, 0, 0], [1, 0, 0]]);
  assert.deepEqual(traversedPoints(path, 2), [[0, 0, 0], [2, 0, 0]]);
  assert.deepEqual(traversedPoints(path, 0), [[0, 0, 0]]);
  assert.deepEqual(traversedPoints(path, 10), path.points);
});

test('aiming selects a single aligned and verified candidate', () => {
  const directions = [{index: 0, direction: [1, 0, 0]},
                      {index: 1, direction: [0, 0, -1]}];
  assert.equal(aimedBranch(directions, [0, 0, -1]), 1);
  assert.equal(aimedBranch(directions, [0, 1, 0]), null);
  assert.equal(aimedBranch([directions[0], {...directions[0], index: 2}], [1, 0, 0]), null);
  const trunk = routePath([[0, 0, 0], [0, 0, 2]]);
  assert.deepEqual(branchAimPoints({trunk, targets: [null,
    routePath([[0, 0, 0], [0, 0, 2], [2, 0, 2]])]}, 1), [{index: 1, point: [1, 0, 2]}]);
});

test('the declared junction gates forward travel and resets choice on withdrawal', () => {
  const encode = (points) => ({status: 'verified_in_mask', route: {
    guaranteed_diameter_lower_bound_mm: 6.4, path_ras_mm: points,
  }});
  const paths = [encode([[0, 0, 0], [0, 0, 2], [1, 0, 2]]),
                 encode([[0, 0, 0], [0, 0, 2], [-1, 0, 2]])];
  const report = {case: 4, coordinate_frame: 'RAS+ mm', junction_ras_mm: [0, 0, 2],
                  diameter_checks: [{diameter_mm: 6, targets: paths}]};
  const [check] = parseReport(JSON.stringify(report)).checks;
  const stop = reviewPosition(check, null, 7);
  assert.equal(stop.offset, 2);
  assert.equal(stop.atJunction, true);
  assert.equal(reviewPosition(check, 1, 7).offset, 3);
  assert.equal(reviewPosition(check, 1, 1).selected, null);
  paths[1].route.path_ras_mm[0] = [0, 1, 0];
  assert.throws(() => parseReport(JSON.stringify(report)), /declared trunk/);
});

test('the camera stays on straight path segments and clamps at either end', () => {
  const path = routePath([[0, 0, 0], [3, 0, 0], [3, 4, 0]]);
  assert.equal(path.length, 7);
  assert.deepEqual(pointAt(path, -5), [0, 0, 0]);
  assert.deepEqual(pointAt(path, 2), [2, 0, 0]);
  assert.deepEqual(pointAt(path, 5), [3, 2, 0]);
  assert.deepEqual(pointAt(path, 8), [3, 4, 0]);
  assert.throws(() => routePath([[0, 0, 0], [0, 0, 0]]), /Invalid path step/);
});

test('only clearance-verified diameter routes are exposed', () => {
  const report = {case: 4, coordinate_frame: 'RAS+ mm', diameter_checks: [
    {diameter_mm: 6, targets: [{status: 'verified_in_mask',
      route: {guaranteed_diameter_lower_bound_mm: 6.4, path_ras_mm: [[0, 0, 0], [0, 0, 2]]}}]},
    {diameter_mm: 7, targets: [{status: 'not_verified', route: null}]},
  ]};
  const result = parseReport(JSON.stringify(report));
  assert.equal(result.checks[0].targets[0].length, 2);
  assert.equal(result.checks[1].targets[0], null);
  report.diameter_checks[0].targets[0].route.guaranteed_diameter_lower_bound_mm = 5.9;
  assert.throws(() => parseReport(JSON.stringify(report)), /Invalid route verification/);
});

test('AeroPath triangulated OBJ checks indices and source case', () => {
  const mesh = '# AeroPath case 4, CC BY 4.0\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n';
  assert.equal(parseMesh(mesh).caseId, 4);
  assert.deepEqual([...parseMesh(mesh).faces], [0, 1, 2]);
  assert.throws(() => parseMesh(mesh.replace('f 1 2 3', 'f 1 2 4')), /Invalid mesh face/);
});
