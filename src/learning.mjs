import {piriformIds} from './anatomy.js';

export const targets = ['duodenum', 'RB1', 'RB4', 'RB6', 'LB1_2', 'LB6'];

export function descendants(segments, root) {
  const ids = new Set();
  const pending = [root];
  while (pending.length) {
    const id = pending.pop();
    if (ids.has(id)) continue;
    ids.add(id);
    pending.push(...segments[id].next);
  }
  return ids;
}

export function startAttempt(target) {
  if (!targets.includes(target)) throw new RangeError('Unknown training target');
  return {target, wrongEntries: 0, reached: false};
}

export function entryWarning(segment, mode, target, airway, digestive) {
  if (mode === 'explore') return segment === 'larynx' ? 'exploreAirway' : '';
  if (target === 'duodenum') return airway.has(segment) ? 'trainingAirway' : '';
  return digestive.has(segment) ? 'trainingGI' : '';
}

export function recordProgress(attempt, previous, segment, position) {
  if (attempt.reached) return attempt;
  if (previous === 'pharynx' && (attempt.target === 'duodenum' ? segment === 'larynx' : piriformIds.includes(segment))) {
    return {...attempt, wrongEntries: attempt.wrongEntries + 1};
  }
  if (segment === attempt.target && position >= 0.5) return {...attempt, reached: true};
  return attempt;
}
