import assert from 'node:assert/strict';
import {test} from 'node:test';
import {piriformIds, segments} from '../src/anatomy.js';
import {descendants, entryWarning, recordProgress, startAttempt, targets} from '../src/learning.mjs';

const airway = descendants(segments, 'larynx');
const digestive = new Set([...piriformIds, ...descendants(segments, 'esophagus')]);

test('each training target is reachable in the intended route', () => {
  assert.equal(digestive.has(targets[0]), true);
  assert.equal(targets.slice(1).every(id => airway.has(id) && !segments[id].next.length), true);
  assert.equal(airway.has('pharynx'), false);
  assert.equal([...airway].some(id => digestive.has(id)), false);
  assert.equal(segments.pharynx.next.includes('esophagus'), false);
  for (const recess of piriformIds) {
    assert.ok(segments.pharynx.next.includes(recess));
    assert.ok(descendants(segments, recess).has('duodenum'));
  }
});

test('upper GI task counts distinct wrong-lumen entries, without blocking recovery', () => {
  const initial = startAttempt('duodenum');
  const entered = recordProgress(initial, 'pharynx', 'larynx', .01);
  assert.equal(entered.wrongEntries, 1);
  assert.equal(recordProgress(entered, 'larynx', 'trachea', .01), entered);
  assert.equal(recordProgress(entered, 'larynx', 'pharynx', .98), entered);
  const secondEntry = recordProgress(entered, 'pharynx', 'larynx', .01);
  assert.equal(secondEntry.wrongEntries, 2);
  assert.equal(recordProgress(secondEntry, 'pylorus', 'duodenum', .01).reached, false);
  const complete = recordProgress(secondEntry, 'duodenum', 'duodenum', .50);
  assert.deepEqual(complete, {target: 'duodenum', wrongEntries: 2, reached: true});
  assert.equal(recordProgress(complete, 'pharynx', 'larynx', .01), complete);
});

test('bronchoscopy tasks warn on the digestive route and require the selected segment', () => {
  const initial = startAttempt('RB1');
  for (const recess of piriformIds) {
    const viaRecess = recordProgress(initial, 'pharynx', recess, .01);
    assert.equal(viaRecess.wrongEntries, 1);
    assert.equal(recordProgress(viaRecess, recess, 'esophagus', .01), viaRecess);
    assert.equal(entryWarning(recess, 'training', 'RB1', airway, digestive), 'trainingGI');
  }
  const entered = recordProgress(initial, 'pharynx', 'rightPiriform', .01);
  assert.equal(entered.wrongEntries, 1);
  assert.equal(recordProgress(entered, 'RB2', 'RB2', .90).reached, false);
  assert.equal(recordProgress(entered, 'RB1', 'RB1', .5).reached, true);
  assert.equal(entryWarning('stomach', 'training', 'RB1', airway, digestive), 'trainingGI');
  assert.equal(entryWarning('RB1', 'training', 'duodenum', airway, digestive), 'trainingAirway');
  assert.equal(entryWarning('larynx', 'explore', 'duodenum', airway, digestive), 'exploreAirway');
  assert.equal(entryWarning('trachea', 'explore', 'duodenum', airway, digestive), '');
});
