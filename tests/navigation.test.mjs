import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialPosition, moveAlongRoute, selectBranch} from '../src/navigation.mjs';

const lengths = {oral: 20, pharynx: 10, airway: 5, digestive: 30};
const next = {oral: ['pharynx'], pharynx: ['airway', 'digestive'], airway: [], digestive: []};
const travel = (position, distance, branch = 'airway') => moveAlongRoute(
  position, distance, lengths, id => next[id], (_, choices) => choices.includes(branch) ? branch : choices[0],
);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

test('branch choice uses the vertical threshold at the pharynx and lateral slots in the airway', () => {
  const pharynx = ['esophagus', 'larynx'];
  assert.equal(selectBranch('pharynx', pharynx, 60, 8), 'esophagus');
  assert.equal(selectBranch('pharynx', pharynx, -60, 9), 'larynx');
  const rightUpper = ['RB1', 'RB2', 'RB3'];
  assert.deepEqual([-60, 0, 60].map(x => selectBranch('rUpper', rightUpper, x, 60)), rightUpper);
});

test('one input preserves its distance and reports the spans across unequal segments', () => {
  const end = travel(initialPosition(), 31);
  assert.equal(end.segment, 'airway');
  close(end.u, .32);
  close(end.depth, 31);
  assert.deepEqual(end.history, ['oral', 'pharynx']);
  assert.deepEqual(end.spans.map(span => span.segment), ['oral', 'pharynx', 'airway']);
  const back = travel(end, -3);
  assert.equal(back.segment, 'pharynx');
  close(back.depth, 28);
  close(back.u, .86);
});

test('overshoot stops at either endpoint and reversing can choose a different branch', () => {
  const end = travel(initialPosition(), 500);
  const again = travel(end, 10);
  close(end.depth, 34.375);
  close(again.depth, end.depth);
  assert.equal(again.u, end.u);
  const back = travel(again, -6);
  const switched = travel(back, 7, 'digestive');
  assert.equal(switched.segment, 'digestive');
  close(switched.depth, 35.375);
  const root = travel(switched, -500);
  const {spans, ...position} = root;
  assert.deepEqual(position, initialPosition());
  assert.equal(travel(root, -80).depth, 0);
});

test('landing exactly on a junction logs entry and a zero or invalid input does not cross it', () => {
  const junction = {segment: 'pharynx', history: ['oral'], u: .5, depth: 24.4};
  const end = travel(junction, 5);
  assert.equal(end.segment, 'airway');
  assert.equal(end.u, 0);
  assert.deepEqual(end.spans.at(-1), {segment: 'airway', from: 0, to: 0});
  assert.deepEqual(travel(end, NaN).spans, []);
  const back = travel(end, -2);
  assert.equal(back.segment, 'pharynx');
  close(back.u, .8);
});
