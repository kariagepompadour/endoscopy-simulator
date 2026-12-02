// Laryngopharynx as one continuous mucosal surface.
//
// Local coordinates (synthetic model units):
//   x: patient's left is +x (screen right in the standard upper-GI view)
//   y: anterior / ventral is +y (screen up)
//   z: toward the oral side is +z. The free margins of the vocal folds lie at z = 0.
//
// The floor seen from above is a height field h(x, y). Overhanging parts
// (epiglottic leaf, the shelf of the vocal folds above the subglottis) are
// added as 3D distance fields. The field is negative in air and positive in tissue.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const bump = (dx, sx, dy, sy) => Math.exp(-((dx / sx) ** 2) - ((dy / sy) ** 2));
function smax(a, b, k) {
  const h = clamp(.5 + .5 * (a - b) / k, 0, 1);
  return a * h + b * (1 - h) + k * h * (1 - h);
}
const smin = (a, b, k) => -smax(-a, -b, k);

// Glottis: apex (anterior commissure) at the top of the screen, opening toward the arytenoids.
export const ANTERIOR_COMMISSURE = 1.7;
export const VOCAL_PROCESS = -2.2;

export function glotticHalfWidth(y, opening = 1) {
  const maxWidth = .55 + .45 * opening;
  if (y > ANTERIOR_COMMISSURE) return -(y - ANTERIOR_COMMISSURE);
  if (y >= VOCAL_PROCESS) return maxWidth * (ANTERIOR_COMMISSURE - y) / (ANTERIOR_COMMISSURE - VOCAL_PROCESS);
  // Rounded posterior end between the arytenoids.
  const t = (VOCAL_PROCESS - y) / .5;
  return t >= 1 ? -(t - 1) : maxWidth * Math.sqrt(1 - t * t);
}

// Laryngeal inlet: an oval rim formed by the epiglottis (front),
// aryepiglottic folds (sides) and arytenoids (back).
const INLET_CENTER_Y = -.2, INLET_HALF_LENGTH = 3.35;
function inletRadius(x, y) {
  const halfWidth = 2.45 + .3 * smooth(-3, 2, y);
  return Math.hypot(x / halfWidth, (y - INLET_CENTER_Y) / INLET_HALF_LENGTH);
}
const RIM_HEIGHT = 1.85;

// Floor of the vestibule as a function of distance from the free margin.
function vestibuleFloor(x, y) {
  const d = Math.abs(x) - Math.max(0, glotticHalfWidth(y));
  const trueFold = -.22 * (1 - smooth(0, .24, d));
  const ventricle = -.38 * Math.exp(-(((d - .7) / .11) ** 2));
  const falseFold = .72 * smooth(.76, 1.2, d);
  const anteriorRise = 1.5 * smooth(ANTERIOR_COMMISSURE - .3, ANTERIOR_COMMISSURE + 1.9, y);
  const posteriorRise = .55 * smooth(-2.5, -3.4, y);
  return trueFold + ventricle + falseFold + anteriorRise + posteriorRise;
}

function outerFloor(x, y) {
  const ax = Math.abs(x);
  let h = .55;
  // Tongue base in front of the valleculae.
  h += 3.4 * smooth(3.9, 6.6, y);
  // Valleculae and the median glossoepiglottic fold.
  h -= 1.5 * bump(ax - 1.35, .78, y - 4.6, .62);
  h += .55 * bump(x, .24, y - 4.75, .85);
  // Piriform sinuses: blind troughs between the aryepiglottic folds and the
  // lateral pharyngeal walls, deepest at their posterior apex.
  const along = smooth(2.7, 1.1, y) * smooth(-4.5, -2.7, y);
  const depth = 6.5 + 2.5 * smooth(1, -3, y);
  h -= depth * along * Math.exp(-(((ax - 4.75 + .12 * y) / .85) ** 2));
  // Postcricoid mucosa converging on the closed esophageal inlet.
  const medial = smooth(2.7, 1.5, ax);
  h -= 1.05 * medial * Math.exp(-(((y + 5.1) / .2) ** 2));
  h += .1 * medial * Math.sin(x * 5.2) * bump(0, 1, y + 4.75, .45);
  // Posterior pharyngeal wall rises behind the inlet.
  h += 4 * smooth(-5.3, -6.4, y);
  return h;
}

export function floorHeight(x, y) {
  const s = inletRadius(x, y);
  // The arytenoids belong to the posterior rim; the notch between them stays lower.
  const arytenoids = 1.25 * bump(Math.abs(x) - 1.1, .8, y + 2.85, .85);
  if (s < 1) {
    const toRim = smooth(.66, 1, s);
    return vestibuleFloor(x, y) * (1 - toRim) + RIM_HEIGHT * toRim + arytenoids;
  }
  return RIM_HEIGHT + (outerFloor(x, y) - RIM_HEIGHT) * smooth(1, 1.46, s) + arytenoids;
}

// Thin, curved epiglottic leaf. Its free margin arches over the inlet.
function epiglottisArch(x, z) {
  return 3.6 - .21 * x * x + .12 * (z - 2);
}
export function epiglottisTop(x) {
  return 3.35 - .09 * x * x - .6 * smooth(2.2, 3.1, Math.abs(x));
}
export function epiglottisDistance(x, y, z) {
  const across = (y - epiglottisArch(x, z)) / Math.hypot(1, .34 * x);
  const r = .14;
  const q = [Math.abs(across) - .22 + r, z - epiglottisTop(x) + r, Math.abs(x) - 3.15 + r];
  const outside = Math.hypot(...q.map(v => Math.max(v, 0)));
  return outside + Math.min(Math.max(...q), 0) - r;
}

// Near the top of the region the wall approaches the synthetic pharynx tube.
function pharyngealWall(x, y, z) {
  const t = smooth(6, 14, z);
  const rx = 6.7 + (5.8 - 6.7) * t, ry = 6 + (5.8 - 6) * t, cy = -.3 + (-2.3 + .3) * t;
  return (Math.hypot(x / rx, (y - cy) / ry) - 1) * Math.min(rx, ry);
}

// Subglottis and upper trachea widen toward the synthetic trachea below the region.
function subglotticAir(x, y, z) {
  const radius = 2.35 + 2.1 * smooth(-1.5, -10, z);
  const center = -.25 + 1.5 * smooth(-1, -10, z);
  return Math.max(Math.hypot(x, y - center) - radius, z + .36 + .55 * Math.max(0, Math.abs(x) - .7));
}

// Behind the closed inlet the esophagus begins as a flattened tube.
const ESOPHAGEAL_INLET_Y = -5.1;
function esophagealAir(x, y, z) {
  const open = smooth(-.3, -6, z);
  const rx = 2.2 + .8 * open, ry = .3 + .45 * open;
  const center = ESOPHAGEAL_INLET_Y - 1.1 * smooth(-.3, -10, z);
  return Math.max((Math.hypot(x / rx, (y - center) / ry) - 1) * ry, z + .3);
}

// Negative in air, positive in tissue.
export function laryngopharynxField(x, y, z, opening = 1) {
  let air = smax(pharyngealWall(x, y, z), (floorHeight(x, y) - z) * .45, .5);
  air = smax(air, -epiglottisDistance(x, y, z), .4);

  // Glottic slit through the fold shelf, continuing into the subglottis and trachea.
  const slit = Math.max(Math.abs(x) - glotticHalfWidth(y, opening), z - .9);
  const subglottis = subglotticAir(x, y, z);
  air = smin(air, Math.min(slit, subglottis), .1);
  // Keep a party wall between the airway and the esophagus.
  return Math.min(air, Math.max(esophagealAir(x, y, z), .6 - subglottis));
}

export const LARYNGOPHARYNX_BOUNDS = {min: [-7.4, -6.9, -20], max: [7.4, 6.3, 13]};

// Placement inside the simulator: world = local + offset.
export const LARYNX_OFFSET = [0, .3, -37];
// Region replaced by this model. Its top and bottom bands blend into the
// synthetic tubes, so both meshes describe the same wall there.
export const REGION = {min: [-8, -8.6, -10], max: [8, 7.6, 16], bottomBand: [-10, -6], topBand: [12, 16]};
const KEEP_FINE = [-8.6, 14.6], KEEP_COARSE = [-8, 14];

export function regionWeight(localZ) {
  return smooth(REGION.bottomBand[0], REGION.bottomBand[1], localZ) *
    smooth(REGION.topBand[1], REGION.topBand[0], localZ);
}

export const REST_OPENING = .45;

// Label anchors. A surface anchor lies just under the mucosa and is shown when
// the first wall hit is that surface; the others lie in air and are shown when unobstructed.
export const landmarks = {
  epiglottis: {points: [[0, 3.76, 3.25]], surface: true},
  rightPiriform: {points: [[-5, -.8, .5], [-4.9, -.6, -1.5]]},
  leftPiriform: {points: [[5, -.8, .5], [4.9, -.6, -1.5]]},
  arytenoids: {points: [[0, -3.2, 1.35]], surface: true},
  esophagealInlet: {points: [[0, -4.85, .15]], surface: true},
};
export const worldPoint = point => point.map((v, axis) => v + LARYNX_OFFSET[axis]);

export function sampleField(fieldFn, {min, max}, step) {
  const dims = min.map((v, axis) => 1 + Math.ceil((max[axis] - v) / step));
  const [nx, ny, nz] = dims;
  const values = new Float32Array(nx * ny * nz);
  let id = 0;
  for (let k = 0; k < nz; k++) {
    const z = min[2] + k * step;
    for (let j = 0; j < ny; j++) {
      const y = min[1] + j * step;
      for (let i = 0; i < nx; i++) values[id++] = fieldFn(min[0] + i * step, y, z);
    }
  }
  return {values, dims, min, step};
}

// Same marching-tetrahedra convention as lumen-mesh.mjs: normals follow the
// field gradient (into tissue), so the material is rendered with BackSide.
const tetrahedra = [[0, 1, 3, 7], [0, 3, 2, 7], [0, 2, 6, 7],
  [0, 6, 4, 7], [0, 4, 5, 7], [0, 5, 1, 7]];

export function extractSurface({values: field, dims: [nx, ny, nz], min, step}) {
  const plane = nx * ny, count = plane * nz;
  const vertices = [], normals = [], indices = [], edges = new Map();
  const corners = [0, 1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
  const position = id => [min[0] + id % nx * step, min[1] + Math.floor(id / nx) % ny * step,
    min[2] + Math.floor(id / plane) * step];
  const awayFromZero = v => v < 0 ? Math.min(-1e-5, v) : Math.max(1e-5, v);
  const gradientAt = (id, axisOffset, axis) => {
    const coord = axis === 0 ? id % nx : axis === 1 ? Math.floor(id / nx) % ny : Math.floor(id / plane);
    const limit = [nx, ny, nz][axis] - 1;
    const lo = coord > 0 ? id - axisOffset : id, hi = coord < limit ? id + axisOffset : id;
    return field[hi] - field[lo];
  };
  function intersection(a, b) {
    const key = Math.min(a, b) * count + Math.max(a, b);
    if (edges.has(key)) return edges.get(key);
    const va = awayFromZero(field[a]), vb = awayFromZero(field[b]);
    const t = va / (va - vb), p = position(a), q = position(b);
    const index = vertices.length / 3;
    vertices.push(...p.map((c, axis) => c + t * (q[axis] - c)));
    const g = [1, nx, plane].map((offset, axis) =>
      gradientAt(a, offset, axis) * (1 - t) + gradientAt(b, offset, axis) * t);
    const length = Math.hypot(...g) || 1;
    normals.push(...g.map(v => v / length));
    edges.set(key, index);
    return index;
  }
  function face(a, b, c, outward) {
    const v = vertices;
    const e1 = [0, 1, 2].map(i => v[b * 3 + i] - v[a * 3 + i]);
    const e2 = [0, 1, 2].map(i => v[c * 3 + i] - v[a * 3 + i]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if (n[0] * outward[0] + n[1] * outward[1] + n[2] * outward[2] > 0) indices.push(a, b, c);
    else indices.push(a, c, b);
  }
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const base = x + nx * y + plane * z;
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
    indices: new Uint32Array(indices)};
}

// Mucosal color by region (linear RGB weights are applied by the caller).
export function regionWeights(x, y, z) {
  const d = Math.abs(x) - Math.max(0, glotticHalfWidth(y));
  const onFoldLevel = Math.exp(-((z / .42) ** 2));
  const alongGlottis = smooth(ANTERIOR_COMMISSURE + .2, ANTERIOR_COMMISSURE - .2, y) *
    smooth(VOCAL_PROCESS - .55, VOCAL_PROCESS - .1, y);
  const vocalFold = onFoldLevel * alongGlottis * (1 - smooth(.42, .62, d)) * smooth(-.35, -.05, d);
  const falseFold = Math.exp(-(((d - 1.0) / .32) ** 2)) * Math.exp(-(((z - .65) / .5) ** 2)) * alongGlottis;
  const epiglottis = Math.max(0, 1 - Math.max(0, epiglottisDistance(x, y, z)) / .35);
  const freeMargin = epiglottis * smooth(epiglottisTop(x) - 1.1, epiglottisTop(x) - .1, z);
  const larynx = Math.exp(-((inletRadius(x, y) / 1.25) ** 6)) * smooth(-4, -1, z + 2);
  const arytenoid = bump(Math.abs(x) - 1.15, .7, y + 2.95, .8) * smooth(.8, 1.8, z);
  // The piriform recesses receive little light.
  const ax = Math.abs(x);
  const cavity = smooth(2.9, 1.3, y) * smooth(-4.7, -2.9, y) *
    Math.exp(-(((ax - 4.75 + .12 * y) / 1.35) ** 2)) * smooth(.6, -5, z) * smooth(1, 1.25, inletRadius(x, y));
  return {vocalFold, falseFold, epiglottis, freeMargin, larynx, arytenoid, cavity};
}

// Lateral motion of the free margins between rest and full abduction.
export function breathingOffsetX(x, y, z) {
  const rest = glotticHalfWidth(y, REST_OPENING), open = glotticHalfWidth(y, 1);
  if (rest <= 0 || open <= 0) return 0;
  const d = Math.abs(x) - rest;
  const falloff = 1 - smooth(.1, .95, d);
  const level = Math.exp(-(((z + .25) / .95) ** 4));
  return Math.sign(x) * (open - rest) * falloff * level;
}

// Fine mesh for the region, blended with the synthetic tubes in its bands.
// coarseField(x, y, z) returns the synthetic lumen field at a world point.
export function blendRegion(x, y, z, coarse) {
  const lx = x - LARYNX_OFFSET[0], ly = y - LARYNX_OFFSET[1], lz = z - LARYNX_OFFSET[2];
  const w = regionWeight(lz);
  if (w <= 0) return coarse;
  const local = laryngopharynxField(lx, ly, lz, REST_OPENING);
  return w >= 1 ? local : w * local + (1 - w) * coarse;
}
export function regionField(coarseField) {
  return (x, y, z) => {
    const w = regionWeight(z - LARYNX_OFFSET[2]);
    return blendRegion(x, y, z, w >= 1 ? 0 : coarseField(x, y, z));
  };
}

export const regionBounds = () => ({
  min: REGION.min.map((v, axis) => v + LARYNX_OFFSET[axis]),
  max: REGION.max.map((v, axis) => v + LARYNX_OFFSET[axis]),
});

function keepTriangles(mesh, keep) {
  const {vertices, normals, indices} = mesh;
  const remap = new Int32Array(vertices.length / 3).fill(-1);
  const outV = [], outN = [], outI = [];
  for (let i = 0; i < indices.length; i += 3) {
    const tri = [indices[i], indices[i + 1], indices[i + 2]];
    const centroid = [0, 1, 2].map(axis => (vertices[tri[0] * 3 + axis] + vertices[tri[1] * 3 + axis] +
      vertices[tri[2] * 3 + axis]) / 3 - LARYNX_OFFSET[axis]);
    if (!keep(...centroid)) continue;
    for (const v of tri) {
      if (remap[v] < 0) {
        remap[v] = outV.length / 3;
        outV.push(vertices[v * 3], vertices[v * 3 + 1], vertices[v * 3 + 2]);
        outN.push(normals[v * 3], normals[v * 3 + 1], normals[v * 3 + 2]);
      }
      outI.push(remap[v]);
    }
  }
  return {vertices: outV, normals: outN, indices: outI};
}

// Replace the coarse wall inside the region with the fine one. The two overlap
// by a fraction of a unit in the blend bands, where they follow the same field.
export function mergeRegion(coarse, fine) {
  const insideXY = (x, y) => x > REGION.min[0] && x < REGION.max[0] && y > REGION.min[1] && y < REGION.max[1];
  const outer = keepTriangles(coarse, (x, y, z) =>
    !insideXY(x, y) || z <= KEEP_COARSE[0] || z >= KEEP_COARSE[1]);
  const inner = keepTriangles(fine, (x, y, z) => z > KEEP_FINE[0] && z < KEEP_FINE[1]);
  const base = outer.vertices.length / 3;
  const fineStart = base;
  return {
    vertices: new Float32Array([...outer.vertices, ...inner.vertices]),
    normals: new Float32Array([...outer.normals, ...inner.normals]),
    indices: new Uint32Array([...outer.indices, ...inner.indices.map(i => i + base)]),
    fineStart,
  };
}
