import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildMucosaCoordinates} from '../src/mucosa.mjs';

test('esophageal and tracheal profiles remain separate at the same depth', () => {
  const paths = [
    {id:'esophagus', radius:3, points:[[0,-5,-4],[0,-5,-24]]},
    {id:'trachea', radius:4, points:[[0,5,-4],[0,5,-24]]},
    {id:'stomach', radius:8, points:[[0,-5,-40],[0,-5,-64]]},
    {id:'duodenum', radius:3, points:[[0,-8,-68],[0,-8,-92]]},
  ];
  const {weights, radials} = buildMucosaCoordinates(new Float32Array([
    [3,-5,-14], [0,9,-14], [0,1,-14], [3,-5,-4],
  ].flat()), paths);
  assert.equal(weights[0], 1);
  assert.equal(weights[3], 0);
  assert.equal(weights[4], 0);
  assert.equal(weights[7], 1);
  assert.equal(radials[7], 1, 'the anterior side of the trachea has positive radial Y');
  assert.equal(radials[11], -1, 'the posterior membrane has negative radial Y');
  assert.equal(weights[12], 0, 'the esophageal texture fades in at the entrance');
});
