import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildLumenMesh} from '../src/lumen-mesh.mjs';
import {segments} from '../src/anatomy.js';
import {descendants} from '../src/learning.mjs';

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
  assert.equal(inspect(buildLumenMesh([airway, digestive])), 2);
  const pharynx = {points: [[0, 0, 10], [0, 0, 0]], radius: 4.1};
  assert.equal(inspect(buildLumenMesh([pharynx, airway, digestive])), 1);
});

test('the prototype centerline graph forms one closed wall through the junctions', () => {
  const airway = descendants(segments, 'larynx'), digestive = descendants(segments, 'esophagus');
  const paths = Object.entries(segments).map(([id, segment]) => ({
    group: airway.has(id) ? 'airway' : digestive.has(id) ? 'digestive' : 'shared',
    points: segment.points,
    radius: segment.r,
  }));
  assert.equal(inspect(buildLumenMesh(paths)), 1);
});
