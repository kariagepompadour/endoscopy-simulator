import assert from 'node:assert/strict';
import {test} from 'node:test';
import {initialPosition, moveAlongRoute, selectBranch, wrapRoll} from '../src/navigation.mjs';

const lengths = {oral: 20, pharynx: 10, airway: 5, digestive: 30};
const next = {oral: ['pharynx'], pharynx: ['airway', 'digestive'], airway: [], digestive: []};
const travel = (position, distance, branch = 'airway') => moveAlongRoute(
  position, distance, lengths, id => next[id], (_, choices) => choices.includes(branch) ? branch : choices[0],
);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} != ${expected}`);

test('the nearest visible opening is ranked by angle in a wide viewport', () => {
  const openings = new Map([['horizontal', {x: .24, y: 0}], ['vertical', {x: 0, y: .3}]]);
  assert.equal(selectBranch(openings, 1, 96, false), 'horizontal');
  assert.equal(selectBranch(openings, 1.6, 96, false), 'vertical');
  assert.equal(selectBranch(new Map(), 1, 96, false), null);
});

test('training withholds a branch when the aim is off-center or ambiguous', () => {
  const choose = (points, training = true) => selectBranch(Object.entries(points), 1, 96, training);
  assert.equal(choose({larynx: {x: 0, y: .15}, esophagus: {x: .5, y: 0}}), 'larynx');
  assert.equal(choose({larynx: {x: 0, y: .52}}), null);
  assert.equal(choose({larynx: {x: 0, y: .52}}, false), 'larynx');
  assert.equal(choose({larynx: {x: 0, y: .1}, esophagus: {x: .11, y: 0}}), null);
});

test('a fork can hold forward travel until the next aim selects an opening', () => {
  const before = {segment: 'pharynx', history: ['oral'], u: .9, depth: 28.4};
  const stopped = moveAlongRoute(before, 4, lengths, id => next[id], (segment, choices, start) => {
    assert.equal(segment, 'pharynx');
    assert.deepEqual(choices, ['airway', 'digestive']);
    assert.equal(start, before.u);
    return null;
  });
  assert.equal(stopped.segment, 'pharynx');
  assert.equal(stopped.u, 1);
  close(stopped.depth, 29.4);
  assert.deepEqual(stopped.history, before.history);
  assert.equal(travel(stopped, -.5).u, .95);
  assert.equal(travel(stopped, .5, 'digestive').segment, 'digestive');
});

test('shaft rotation stays aligned with the slider across either end', () => {
  assert.equal(wrapRoll(180), 180);
  assert.equal(wrapRoll(-180), -180);
  assert.equal(wrapRoll(184), -176);
  assert.equal(wrapRoll(-184), 176);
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
