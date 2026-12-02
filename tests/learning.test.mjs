import assert from 'node:assert/strict';
import {test} from 'node:test';
import {segments} from '../src/anatomy.js';
import {landmarks} from '../src/laryngopharynx.mjs';
import {descendants, entryWarning, recordProgress, startAttempt, targets} from '../src/learning.mjs';

const airway = descendants(segments, 'larynx');
const digestive = descendants(segments, 'hypopharynx');

test('each training target is reachable in the intended route', () => {
  assert.equal(digestive.has(targets[0]), true);
  assert.equal(targets.slice(1).every(id => airway.has(id) && !segments[id].next.length), true);
  assert.equal(airway.has('pharynx'), false);
  assert.equal([...airway].some(id => digestive.has(id)), false);
  assert.deepEqual(segments.pharynx.next, ['larynx', 'hypopharynx']);
  assert.deepEqual(segments.hypopharynx.next, ['esophagus']);
  for (const id of Object.keys(landmarks)) {
    assert.equal(Object.hasOwn(segments, id), false);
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
  const entered = recordProgress(initial, 'pharynx', 'hypopharynx', .01);
  assert.equal(entered.wrongEntries, 1);
  assert.equal(recordProgress(entered, 'hypopharynx', 'esophagus', .01), entered);
  assert.equal(entryWarning('hypopharynx', 'training', 'RB1', airway, digestive), 'trainingGI');
  assert.equal(recordProgress(entered, 'RB2', 'RB2', .90).reached, false);
  assert.equal(recordProgress(entered, 'RB1', 'RB1', .5).reached, true);
  assert.equal(entryWarning('stomach', 'training', 'RB1', airway, digestive), 'trainingGI');
  assert.equal(entryWarning('RB1', 'training', 'duodenum', airway, digestive), 'trainingAirway');
  assert.equal(entryWarning('larynx', 'explore', 'duodenum', airway, digestive), 'exploreAirway');
  assert.equal(entryWarning('trachea', 'explore', 'duodenum', airway, digestive), '');
});
