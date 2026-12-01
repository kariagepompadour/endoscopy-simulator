const START_U = 0.03;
const TERMINAL_U = 0.995;

export function initialPosition() {
  return {segment: 'oral', u: START_U, history: [], depth: 0};
}

export function selectBranch(segment, choices, bendX, bendY) {
  if (choices.length === 1) return choices[0];
  if (segment === 'pharynx') return bendY > 8 ? 'larynx' : 'esophagus';
  const slot = Math.floor((bendX + 60) / 120 * choices.length);
  return choices[Math.max(0, Math.min(choices.length - 1, slot))];
}

export function moveAlongRoute(position, distance, lengths, nextIds, chooseNext) {
  let {segment, u} = position;
  const history = [...position.history];
  const spans = [];
  const forward = distance > 0;
  let remaining = Number.isFinite(distance) ? Math.abs(distance) : 0;

  while (remaining > 0) {
    const choices = nextIds(segment);
    const boundary = forward ? (choices.length ? 1 : TERMINAL_U) : (history.length ? 0 : START_U);
    const toBoundary = Math.abs(boundary - u) * lengths[segment];
    const used = Math.min(remaining, toBoundary);
    const end = used === toBoundary ? boundary : u + (forward ? used : -used) / lengths[segment];
    spans.push({segment, from: u, to: end});
    u = end;
    remaining -= used;
    if (used < toBoundary) break;

    if (forward && choices.length) {
      const selected = chooseNext(segment, choices);
      history.push(segment);
      segment = selected;
      u = 0;
      if (remaining === 0) spans.push({segment, from: 0, to: 0});
    } else if (!forward && history.length && remaining > 0) {
      segment = history.pop();
      u = 1;
    } else {
      break;
    }
  }

  const distanceToSegment = history.reduce((total, id) => total + lengths[id], 0);
  const depth = Math.max(0, distanceToSegment + lengths[segment] * u - lengths.oral * START_U);
  return {segment, u, history, depth, spans};
}
