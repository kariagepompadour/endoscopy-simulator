const START_U = 0.03;
const TERMINAL_U = 0.995;

export function initialPosition() {
  return {segment: 'oral', u: START_U, history: [], depth: 0};
}

export function selectBranch(openings, aspect, verticalFov, training) {
  const projectionScale = Math.tan(verticalFov * Math.PI / 360);
  const ranked = [...openings].map(([id, point]) => ({
    id,
    angle: Math.atan(Math.hypot(point.x * aspect, point.y) * projectionScale) * 180 / Math.PI,
  })).sort((a, b) => a.angle - b.angle);
  const [nearest, other] = ranked;
  if (!nearest || (training && (nearest.angle > 24 || (other && other.angle - nearest.angle < 2)))) {
    return null;
  }
  return nearest.id;
}

export function wrapRoll(angle) {
  if (angle >= -180 && angle <= 180) return angle;
  return ((angle + 180) % 360 + 360) % 360 - 180;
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
    const start = u;
    const toBoundary = Math.abs(boundary - start) * lengths[segment];
    const used = Math.min(remaining, toBoundary);
    const end = used === toBoundary ? boundary : u + (forward ? used : -used) / lengths[segment];
    spans.push({segment, from: u, to: end});
    u = end;
    remaining -= used;
    if (used < toBoundary) break;

    if (forward && choices.length) {
      const selected = choices.length === 1 ? choices[0] : chooseNext(segment, choices, start);
      if (!selected) break;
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
