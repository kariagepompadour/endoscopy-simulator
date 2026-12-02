// All cubes use the same body diagonal, so tetrahedra agree on shared faces.
const tetrahedra = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7],
  [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];
const partitionThickness = .975;
export const LUMEN_GRID_STEP = .52;

// region (optional): {bounds: {min, max}, blend(x, y, z, coarse)} replaces the
// synthetic field inside a box. The mesh then also offers sampleCoarse(), the
// synthetic field before replacement, for building a finer wall in that box.
export function buildLumenMesh(paths, step = LUMEN_GRID_STEP, region) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const fieldLimit = Math.max(3 * step, partitionThickness + step);
  const padding = fieldLimit + step;
  for (const {points, radius, endRadius = radius} of paths) {
    const maxRadius = Math.max(radius, endRadius);
    for (const point of points) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis], point[axis] - maxRadius - padding);
        max[axis] = Math.max(max[axis], point[axis] + maxRadius + padding);
      }
    }
  }
  const [nx, ny, nz] = max.map((end, axis) => 1 + Math.ceil((end - min[axis]) / step));
  const plane = nx * ny, count = plane * nz;
  const fields = {};
  for (const group of ['shared', 'airway', 'digestive']) {
    fields[group] = new Float32Array(count);
    fields[group].fill(fieldLimit);
  }
  const gridIndex = (x, y, z) => x + nx * y + plane * z;

  // A capsule around each short centerline span contributes to a single
  // inside/outside field. The minimum removes all interior overlap surfaces.
  for (const {points, radius, endRadius = radius, yScale, group = 'shared'} of paths) {
    const field = fields[group];
    const band = Math.max(radius, endRadius) + fieldLimit;
    const radiusStep = (endRadius - radius) / (points.length - 1);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], delta = b.map((v, axis) => v - a[axis]);
      const [dx, dy, dz] = delta;
      if (dx === 0 && dy === 0 && dz === 0) continue;
      const startRadius = radius + (i - 1) * radiusStep;
      const low = a.map((v, axis) => Math.ceil((Math.min(v, b[axis]) - band - min[axis]) / step));
      const high = a.map((v, axis) => Math.floor((Math.max(v, b[axis]) + band - min[axis]) / step));
      for (let z = low[2]; z <= high[2]; z++) {
        const worldZ = min[2] + z * step;
        const pz = worldZ - a[2];
        const yWeight = yScale ? 1 / yScale(worldZ) : 1;
        const spanY = dy * yWeight;
        const lengthSquared = dx * dx + spanY * spanY + dz * dz;
        for (let y = low[1]; y <= high[1]; y++) {
          const py = (min[1] + y * step - a[1]) * yWeight;
          for (let x = low[0]; x <= high[0]; x++) {
            const px = min[0] + x * step - a[0];
            const t = Math.max(0, Math.min(1, (px * dx + py * spanY + pz * dz) / lengthSquared));
            const distance = Math.hypot(px - t * dx, py - t * spanY, pz - t * dz);
            const id = gridIndex(x, y, z);
            field[id] = Math.min(field[id], distance - (startRadius + radiusStep * t));
          }
        }
      }
    }
  }

  const joined = fields.shared;
  for (let id = 0; id < count; id++) {
    // Preserve the bronchial wall. Trim overlapping digestive geometry
    // outside a separating shell. The shared pharynx
    // still opens both routes at their intended junction.
    const air = fields.airway[id];
    const gi = Math.max(fields.digestive[id], partitionThickness - air);
    joined[id] = Math.min(joined[id], air, gi);
  }

  let sampleCoarse = null;
  const cell = region && region.bounds.min.map((v, axis) => [
    Math.max(0, Math.floor((v - min[axis]) / step) - 1),
    Math.min([nx, ny, nz][axis] - 1, Math.ceil((region.bounds.max[axis] - min[axis]) / step) + 1)]);
  const inRegion = (x, y, z) => cell && x >= cell[0][0] && x <= cell[0][1] &&
    y >= cell[1][0] && y <= cell[1][1] && z >= cell[2][0] && z <= cell[2][1];
  if (region) {
    const [[x0, x1], [y0, y1], [z0, z1]] = cell;
    const bx = x1 - x0 + 1, by = y1 - y0 + 1, bz = z1 - z0 + 1;
    const raw = new Float32Array(bx * by * bz);
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const id = gridIndex(x, y, z);
      raw[(x - x0) + bx * ((y - y0) + by * (z - z0))] = joined[id];
      joined[id] = region.blend(min[0] + x * step, min[1] + y * step, min[2] + z * step, joined[id]);
    }
    sampleCoarse = (px, py, pz) => {
      const g = [px, py, pz].map((v, axis) => (v - min[axis]) / step - [x0, y0, z0][axis]);
      const i = g.map((v, axis) => Math.max(0, Math.min([bx, by, bz][axis] - 2, Math.floor(v))));
      const t = g.map((v, axis) => Math.max(0, Math.min(1, v - i[axis])));
      const at = (dx, dy, dz) => raw[(i[0] + dx) + bx * ((i[1] + dy) + by * (i[2] + dz))];
      const lerp = (a, b, s) => a + (b - a) * s;
      return lerp(
        lerp(lerp(at(0, 0, 0), at(1, 0, 0), t[0]), lerp(at(0, 1, 0), at(1, 1, 0), t[0]), t[1]),
        lerp(lerp(at(0, 0, 1), at(1, 0, 1), t[0]), lerp(at(0, 1, 1), at(1, 1, 1), t[0]), t[1]), t[2]);
    };
  }

  const localOffsets = [-plane, 0, plane].flatMap(z =>
    [-nx, 0, nx].flatMap(y => [-1, 0, 1].map(x => x + y + z))).filter(Boolean);
  // Smooth the level set near the wall before extracting it. Preserve the
  // inside/outside classification, except for isolated samples inside the
  // replaced region, where the coarse grid cannot resolve fine tissue.
  const field = joined.slice();
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const id = gridIndex(x,y,z);
        if (Math.abs(joined[id]) >= 2*step) continue;
        const neighbors = joined[id-1]+joined[id+1]+joined[id-nx]+joined[id+nx]+joined[id-plane]+joined[id+plane];
        const smoothed = .57*joined[id] + .43*neighbors/6;
        const inside = joined[id] < 0;
        if (inRegion(x, y, z) && localOffsets.every(offset => (joined[id+offset] < 0) !== inside)) {
          field[id] = neighbors/6;
        } else {
          field[id] = (smoothed < 0) === inside ? smoothed : joined[id]*.5;
        }
      }
    }
  }

  const vertices = [], normals = [], indices = [], edges = new Map();
  const corners = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
  const position = id => [min[0] + id % nx * step, min[1] + Math.floor(id / nx) % ny * step,
    min[2] + Math.floor(id / plane) * step];
  const awayFromZero = value => value < 0 ? Math.min(-1e-4, value) : Math.max(1e-4, value);
  function intersection(a, b) {
    const key = Math.min(a, b) * count + Math.max(a, b);
    if (edges.has(key)) return edges.get(key);
    // Keep level-set vertices off exact lattice corners to avoid collapsed faces.
    const va = awayFromZero(field[a]), vb = awayFromZero(field[b]);
    const t = va / (va - vb), p = position(a), q = position(b);
    const index = vertices.length / 3;
    const v = p.map((coordinate, axis) => coordinate + t*(q[axis]-coordinate));
    vertices.push(...v);
    const gradient = [1,nx,plane].map(offset=>(
      (field[a+offset]-field[a-offset])*(1-t) + (field[b+offset]-field[b-offset])*t
    ));
    const length = Math.hypot(...gradient);
    normals.push(...gradient.map(g=>g/(length || 1)));
    edges.set(key, index);
    return index;
  }
  function face(a, b, c, outward) {
    const x = vertices[b * 3] - vertices[a * 3], y = vertices[b * 3 + 1] - vertices[a * 3 + 1];
    const z = vertices[b * 3 + 2] - vertices[a * 3 + 2];
    const u = vertices[c * 3] - vertices[a * 3], v = vertices[c * 3 + 1] - vertices[a * 3 + 1];
    const w = vertices[c * 3 + 2] - vertices[a * 3 + 2];
    const dot = (y * w - z * v) * outward[0] + (z * u - x * w) * outward[1] + (x * v - y * u) * outward[2];
    if (dot > 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  }
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const base = gridIndex(x, y, z);
        let mask = 0;
        for (let i = 0; i < 8; i++) if (field[base + corners[i]] < 0) mask |= 1 << i;
        if (mask === 0 || mask === 255) continue;
        for (const tetra of tetrahedra) {
          const inside = [], outside = [];
          for (const corner of tetra) ((mask & 1 << corner) ? inside : outside).push(base + corners[corner]);
          if (!inside.length || !outside.length) continue;
          const a = position(inside[0]);
          const outward = position(outside[0]).map((v, axis) => v - a[axis]);
          if (inside.length === 2) {
            const [i, j] = inside, [k, l] = outside;
            const p = intersection(i, k), q = intersection(i, l);
            const r = intersection(j, l), s = intersection(j, k);
            face(p, q, r, outward);
            face(p, r, s, outward);
          } else {
            const [one, others] = inside.length === 1 ? [inside[0], outside] : [outside[0], inside];
            const [p, q, r] = others.map(node => intersection(one, node));
            face(p, q, r, outward);
          }
        }
      }
    }
  }
  return {vertices: new Float32Array(vertices), normals: new Float32Array(normals),
    indices: new Uint32Array(indices), sampleCoarse};
}
