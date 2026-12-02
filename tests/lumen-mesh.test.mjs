import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildLumenMesh, LUMEN_GRID_STEP} from '../src/lumen-mesh.mjs';
import {esophagealInletScale, piriformRecesses, segments} from '../src/anatomy.js';
import {descendants} from '../src/learning.mjs';
import {breathingDisplacement, breathingOpening, laryngealTissue, vocalEdgeTint} from '../src/larynx.mjs';

function inspect(mesh) {
  const {vertices, indices} = mesh, edges = new Map();
  const parent = Array.from({length: vertices.length / 3}, (_, i) => i);
  function root(i) {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    assert.equal(new Set([a, b, c]).size, 3);
    for (const [from, to] of [[a, b], [b, c], [c, a]]) {
      const key = from < to ? `${from},${to}` : `${to},${from}`;
      const edge = edges.get(key) || {count: 0, winding: 0};
      edge.count++;
      edge.winding += from < to ? 1 : -1;
      edges.set(key, edge);
      parent[root(from)] = root(to);
    }
  }
  assert.ok(edges.size > 0);
  for (const {count, winding} of edges.values()) {
    assert.equal(count, 2, 'mesh contains an open or non-manifold edge');
    assert.equal(winding, 0, 'adjacent triangles have inconsistent winding');
  }
  return new Set(parent.map((_, i) => root(i))).size;
}

test('capsule overlap between airway and digestive routes leaves a wall', () => {
  const airway = {group: 'airway', points: [[-2, 0, 0], [-2, 0, -15]], radius: 3.6};
  const digestive = {group: 'digestive', points: [[2, 0, 0], [2, 0, -15]], radius: 3.6};
  const mesh = buildLumenMesh([airway, digestive]);
  assert.equal(inspect(mesh), 2);
  assert.ok(mesh.vertices.some((x, i) => i % 3 === 0 &&
    x > 1.45 && x < 1.75 && Math.abs(mesh.vertices[i+1]) < .5 &&
    Math.abs(mesh.vertices[i+2]+8) < 1 && mesh.normals[i] > .8),
  'digestive overlap must preserve the airway-facing wall at its expected radius');
  const pharynx = {points: [[0, 0, 10], [0, 0, 0]], radius: 4.1};
  assert.equal(inspect(buildLumenMesh([pharynx, airway, digestive])), 1);
});

test('the prototype centerline graph forms one closed wall through the junctions', () => {
  const airway = descendants(segments, 'larynx');
  const digestive = descendants(segments, 'hypopharynx');
  const paths = Object.entries(segments).map(([id, segment]) => ({
    group: airway.has(id) ? 'airway' : digestive.has(id) ? 'digestive' : 'shared',
    points: segment.points,
    radius: segment.r,
    yScale: segment.yScale,
  }));
  paths.push(...piriformRecesses);
  const tissue = {z:-40, sample:(x,y,z)=>laryngealTissue(x,y-3.1,-z-40)};
  assert.equal(inspect(buildLumenMesh(paths, LUMEN_GRID_STEP, tissue)), 1);
});

test('the esophageal inlet is a transverse slit that opens out down the route', () => {
  const mesh = buildLumenMesh([{
    points: [[0, 0, -43], [0, 0, -57]], radius: 3.2, yScale: esophagealInletScale,
  }]);
  const widthsAt = z => {
    const widths = [0, 0];
    for (let i = 0; i < mesh.vertices.length; i += 3) {
      if (Math.abs(mesh.vertices[i + 2] - z) >= .3) continue;
      for (const axis of [0, 1]) widths[axis] = Math.max(widths[axis], Math.abs(mesh.vertices[i + axis]));
    }
    return widths;
  };
  const [slitWidth, slitHeight] = widthsAt(-47);
  const [tubeWidth, tubeHeight] = widthsAt(-55);
  assert.ok(slitWidth > 2.9 && slitHeight > .45 && slitHeight < 1);
  assert.ok(tubeWidth > 2.9 && tubeHeight > 2.9);
});

test('the laryngeal folds narrow the open airway without closing the center path', () => {
  const paths = [{group: 'airway', radius: 3.4, points: [[0,0,-12],[0,0,12]]}];
  const mesh = buildLumenMesh(paths, LUMEN_GRID_STEP, {z:0, sample:laryngealTissue});
  assert.equal(inspect(mesh), 1);
  assert.ok(mesh.normals.every(Number.isFinite));
  assert.ok(mesh.foldTints.some(weight => weight > .6));
  assert.ok(laryngealTissue(-2.3,0,0).folds < 0);
  assert.ok(laryngealTissue(2.3,0,0).folds < 0);
  assert.ok(laryngealTissue(0,.88,-3.55).epiglottis < 0, 'free edge projects above the inlet');
  assert.ok(laryngealTissue(2.4,.88,-3.55).epiglottis < 0, 'the visible edge spans the inlet');
  assert.ok(laryngealTissue(0,5.2,-2.56).epiglottis < 0, 'leaf reaches the anterior wall');
  assert.ok(laryngealTissue(4.5,2.95,-3.59).epiglottis > 0, 'leaf tapers at the lateral edge');
  assert.ok(laryngealTissue(.7,1.15,0).folds < 0);
  assert.ok(laryngealTissue(.7,-1.15,0).folds > 0);
  for (let i=-8;i<=8;i++){
    assert.ok(Object.values(laryngealTissue(0,0,i)).every(value => value > 0));
  }
});

test('the true folds converge anteriorly and remain distinct from the vestibular folds', () => {
  assert.ok(laryngealTissue(.6,2.0,0).folds < 0);
  assert.ok(laryngealTissue(.6,-1.6,0).folds > 0);
  assert.ok(laryngealTissue(1.9,-1.6,0).folds < 0);
  assert.ok(laryngealTissue(2.2,0,-1.5).vestibular < 0);
  assert.ok(laryngealTissue(2.2,0,-1.5).folds > 0);
  assert.ok(laryngealTissue(1.5,0,-1.5).vestibular > 0);
  assert.ok(vocalEdgeTint(.45,2,0) > .9);
  assert.ok(vocalEdgeTint(1.3,2,0) < .05);
});

test('breathing widens both fold edges and returns them together, without moving the center', () => {
  const rest = breathingOpening(0);
  const peak = breathingOpening(4200*.42);
  assert.equal(rest, 0);
  assert.ok(peak > .999);
  assert.equal(breathingOpening(4200), rest);
  assert.ok(breathingOpening(4200*.65) < peak);
  assert.equal(breathingDisplacement(0,0,0), 0);
  const right = breathingDisplacement(.8,0,0);
  const left = breathingDisplacement(-.8,0,0);
  assert.ok(right > .4);
  assert.equal(left, -right);
  assert.equal(breathingDisplacement(.2,2.45,0), 0);
  assert.ok(breathingDisplacement(1.5,-1.3,0) > breathingDisplacement(.5,1.5,0));
  assert.ok(Math.abs(breathingDisplacement(.8,0,10)) < 1e-10);
  for (let i=-45;i<45;i++){
    const x = .1*i, xNext = x+.1;
    assert.ok(x+breathingDisplacement(x,0,0) < xNext+breathingDisplacement(xNext,0,0));
  }
});
