const distance = (a, b) => Math.hypot(...a.map((value, axis) => value - b[axis]));

export function caseFilePair(files) {
  const chosen = Array.from(files);
  if (chosen.length !== 2) return null;
  const mesh = chosen.find(file => /\.obj$/i.test(file.name));
  const report = chosen.find(file => /\.json$/i.test(file.name));
  return mesh && report ? {mesh, report} : null;
}

export function routePath(points) {
  if (!Array.isArray(points) || points.length < 2 || points.length > 20000 ||
      points.some(point => !Array.isArray(point) || point.length !== 3 ||
        !point.every(value => Number.isFinite(value) && Math.abs(value) < 100000))) {
    throw new Error("Invalid path coordinates");
  }
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    const step = distance(points[i], points[i - 1]);
    if (step <= 0 || step > 10) throw new Error("Invalid path step");
    distances.push(distances.at(-1) + step);
  }
  return {points, distances, length: distances.at(-1)};
}

export function pointAt(path, requested) {
  const offset = Math.max(0, Math.min(path.length, requested));
  let low = 0;
  let high = path.distances.length - 1;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (path.distances[middle] <= offset) low = middle;
    else high = middle;
  }
  const t = (offset - path.distances[low]) / (path.distances[high] - path.distances[low]);
  return path.points[low].map((a, i) => a + t * (path.points[high][i] - a));
}

export function traversedPoints(path, offset) {
  const stop = Math.max(0, Math.min(path.length, offset));
  if (stop === 0) return [path.points[0]];
  const visited = [];
  for (let i = 0; i < path.points.length && path.distances[i] < stop; i++) {
    visited.push(path.points[i]);
  }
  visited.push(pointAt(path, stop));
  return visited;
}

function sharedTrunk(targets, junction) {
  const paths = targets.filter(Boolean);
  if (!paths.length) return null;
  const prefix = paths[0].points;
  const matches = (point, other) => other?.every((value, axis) => value === point[axis]);
  const stop = prefix.findIndex(point => matches(point, junction));
  if (stop < 1 || paths.some(({points}) => points.length <= stop + 1 ||
      !prefix.slice(0, stop + 1).every((point, index) => matches(point, points[index])))) {
    throw new Error("Paths do not share the declared trunk and junction");
  }
  return routePath(prefix.slice(0, stop + 1));
}

export function reviewPosition(check, choice, requested) {
  const trunk = check.trunk;
  const selected = trunk && requested < trunk.length ? null : choice;
  const path = check.targets[selected] || trunk;
  if (!path) return {path: null, offset: 0, selected, atJunction: false};
  const offset = Math.max(0, Math.min(path.length, requested));
  return {path, offset, selected, atJunction: Boolean(trunk && offset === trunk.length)};
}

export function startPractice(target) {
  return {target, wrongEntries: 0, entered: null, complete: false};
}

export function updatePractice(practice, check, position) {
  if (practice.target === null || practice.complete || !check.trunk) return practice;
  const entered = position.offset > check.trunk.length ? position.selected : null;
  const complete = Boolean(position.path && entered === practice.target &&
    position.offset >= position.path.length);
  if (entered === practice.entered && !complete) return practice;
  return {
    ...practice, entered, complete,
    wrongEntries: practice.wrongEntries + Number(entered !== null &&
      entered !== practice.target && entered !== practice.entered),
  };
}

export function branchAimPoints(check, lookAhead = 12) {
  if (!check.trunk) return [];
  return check.targets.flatMap((path, index) => path ?
    [{index, point: pointAt(path, check.trunk.length + lookAhead)}] : []);
}

export function aimedBranch(directions, forward, maximumAngle = 18, separation = 4) {
  const ranked = directions.map(({index, direction}) => ({
    index,
    angle: Math.acos(Math.max(-1, Math.min(1,
      direction.reduce((sum, value, axis) => sum + value * forward[axis], 0)))) * 180 / Math.PI,
  })).sort((a, b) => a.angle - b.angle);
  const [nearest, other] = ranked;
  if (!nearest || nearest.angle > maximumAngle ||
      (other && other.angle - nearest.angle < separation)) return null;
  return nearest.index;
}

export function parseReport(text) {
  const raw = JSON.parse(text);
  if (!Number.isInteger(raw.case) || raw.case < 1 || raw.case > 27 ||
      !raw.coordinate_frame?.includes("RAS+ mm") ||
      !Array.isArray(raw.diameter_checks) || !raw.diameter_checks.length ||
      raw.diameter_checks.length > 20) throw new Error("Invalid clearance report");
  const seen = new Set();
  const checks = raw.diameter_checks.map(({diameter_mm: diameter, targets}) => {
    if (!Number.isFinite(diameter) || diameter <= 0 || seen.has(diameter) ||
        !Array.isArray(targets) || !targets.length || targets.length > 16) {
      throw new Error("Invalid diameter or targets");
    }
    seen.add(diameter);
    const paths = targets.map(target => {
      if (target.status === "not_verified" && target.route === null) return null;
      if (target.status !== "verified_in_mask" ||
          !Number.isFinite(target.route?.guaranteed_diameter_lower_bound_mm) ||
          target.route.guaranteed_diameter_lower_bound_mm < diameter) {
        throw new Error("Invalid route verification");
      }
      return routePath(target.route.path_ras_mm);
    });
    const trunk = raw.junction_ras_mm ? sharedTrunk(paths, raw.junction_ras_mm) : null;
    return {diameter, targets: paths, trunk};
  });
  return {caseId: raw.case, checks};
}

export function parseMesh(text) {
  const vertices = [];
  const faces = [];
  let caseId;
  for (const line of text.split(/\r?\n/)) {
    if (line.startsWith("# AeroPath case ")) {
      caseId = Number(line.match(/^# AeroPath case (\d+),/)?.[1]);
    } else if (line.startsWith("v ")) {
      const v = line.trim().split(/\s+/).slice(1).map(Number);
      if (v.length !== 3 || v.some(n => !Number.isFinite(n) || Math.abs(n) >= 100000)) {
        throw new Error("Invalid mesh vertex");
      }
      vertices.push(...v);
    } else if (line.startsWith("f ")) {
      const face = line.trim().split(/\s+/).slice(1).map(Number);
      if (face.length !== 3 || face.some(i => !Number.isInteger(i) || i < 1 || i > vertices.length / 3) ||
          new Set(face).size !== 3) throw new Error("Invalid mesh face");
      faces.push(...face.map(i => i - 1));
    }
  }
  if (!Number.isInteger(caseId) || caseId < 1 || caseId > 27 || !vertices.length ||
      !faces.length || vertices.length > 1500000 || faces.length > 4500000) {
    throw new Error("Invalid AeroPath mesh");
  }
  return {caseId, vertices: new Float32Array(vertices), faces: new Uint32Array(faces)};
}
