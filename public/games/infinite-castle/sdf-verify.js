// Dev-only geometry audit. No renderer, BVH, atlas, collision proxies or DOM.
import { CELL, SIDE, FACE, ROT, SHAFT, local, socketFitsFace, socketKind,
  stateOf, topologyWord, waves } from './sdf-lattice.js';
import { CHAMFER, FRAME, FLIGHT, HANDRAIL, GABLE, TREAD_RISE, TREAD_RUN, TREAD_HALF,
  RIDGE_HALF, RIDGE_RISE, boxDistance, sectionFor } from './sdf-joinery.js';
import { DIFFERENCE, SMOOTH_UNION, ROOF, TURNED, EAVE, operandCount, primitiveKind,
  primitiveBounds, solidBounds, solidDistance } from './sdf-kernel.js';
import { assembleRows, shapes } from './sdf-assembly.js';
import { primitives, spans } from './sdf-shape.js';
import { solveChunk } from './sdf-world.js';

const HALF = CELL / 2;
const GEOMETRY_EPS = 1e-9;
const FACE_INSET = 1e-7;
const EDGE_EPS = 2e-6;
const AXES = [0, 1, 2];
const FACE_AXES = [[2, 1], [0, 2], [0, 1]];
const MATERIAL = { deck: 1, 'cap-rail': 2, 'mid-rail': 1, header: 1, roof: 4,
  core: 2, rib: 1, bearing: 2, tread: 1, 'stair-rail': 2, newel: 2, stringer: 1 };
const FULL_SEEDS = [0, 8745, 8981265, 73293];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const midpoint = (a, b) => (a + b) * .5;
const center = b => AXES.map(k => midpoint(b[k], b[k + 3]));
const offset = (p, d) => p.map((v, k) => v + d[k]);
const key = p => p.join(',');

// A span counts records, including adjacent operands. Do not treat cutters as solids.
function catalogRoots(parts, ranges, modules) {
  let next = 0;
  if (ranges.length !== modules.length) throw new RangeError('Geometry spans do not match the module catalogue');
  const catalogue = ranges.map(([start, count], id) => {
    const roots = [];
    if (start !== next || !Number.isInteger(count) || count < 0 || start + count > parts.length)
      throw new RangeError(`Invalid shape ${id} span [${start}, ${count}]`);
    next = start + count;
    for (let i = start; i < next;) {
      const a = parts[i], n = operandCount(a);
      if ((a[3] & (DIFFERENCE | SMOOTH_UNION)) || i + n >= next)
        throw new RangeError(`Invalid CSG root ${id}:${i - start}`);
      for (let j = 1; j <= n; j++) {
        const operand = parts[i + j], op = operand[3] & (DIFFERENCE | SMOOTH_UNION);
        if ((op !== DIFFERENCE && op !== SMOOTH_UNION) || operandCount(operand))
          throw new RangeError(`Invalid CSG operand ${id}:${i + j - start}`);
      }
      const bounds = solidBounds(parts, i);
      if (!bounds.every(Number.isFinite) || AXES.some(k => bounds[k] > bounds[k + 3]))
        throw new RangeError(`Invalid bounds for ${id}:${i - start}: ${bounds}`);
      if (!Number.isInteger(a[16]) || a[16] < 1 || a[16] > 16)
        throw new RangeError(`Invalid material at ${id}:${i - start}: ${a[16]}`);
      roots.push({ i, slot: i - start, kind: primitiveKind(a), material: a[16], bounds });
      i += 1 + n;
    }
    return { id, family: modules[id].family, roots };
  });
  if (next !== parts.length) throw new RangeError(`Unclaimed geometry records: ${parts.length - next}`);
  return catalogue;
}

const bit = material => {
  if (!Number.isInteger(material) || material < 1 || material > 16) throw new RangeError(`Unknown material ${material}`);
  return 1 << (material - 1);
};
function roofHeight(p, u) {
  const t = Math.abs(u) / p.half;
  return p.center + .16 - .60 * t + .21 * t * t + .012 * (1 - Math.cos(2 * Math.PI * u / p.pitch));
}
function roofRidge(u, half, rise) {
  return rise * Math.max(0, 1 - (u / half) ** 2) ** 2;
}
function roofEdges(p, u) {
  const y = roofHeight(p, u);
  return [y - p.thickness, y + p.thickness + roofRidge(u, p.ridgeHalf, p.ridgeRise)];
}
function profile(label, basis, axis) {
  const pieces = sectionFor(label);
  return {
    at(u, v) {
      if (axis === 1 && socketKind(label) === SHAFT) [u, , v] = local(basis, [u, 0, v]);
      let mask = 0;
      for (const p of pieces) {
        let inside;
        if (p.kind === 'rect') inside = u > p.u0 && u < p.u1 && v > p.v0 && v < p.v1;
        else if (p.kind === 'roof') {
          const [lo, hi] = roofEdges(p, u);
          inside = Math.abs(u) < p.half && v > lo && v < hi;
        } else throw new Error(`Unknown face profile piece ${p.kind}`);
        if (inside) mask |= bit(MATERIAL[p.role]);
      }
      return mask;
    },
    curves: pieces.filter(p => p.kind === 'roof').flatMap(p => {
      const limit = p.half - 3 * EDGE_EPS, ridge = p.ridgeHalf;
      const uValues = [...Array.from({ length: 41 }, (_, i) => (i / 20 - 1) * limit),
        -ridge - 3 * EDGE_EPS, -ridge + 3 * EDGE_EPS, -ridge * .75, -ridge * .5, -ridge * .25,
        ridge * .25, ridge * .5, ridge * .75, ridge - 3 * EDGE_EPS, ridge + 3 * EDGE_EPS];
      return uValues.flatMap(u => {
        const [lo, hi] = roofEdges(p, u);
        return [midpoint(lo, hi), lo - 3 * EDGE_EPS, lo + 3 * EDGE_EPS,
          hi - 3 * EDGE_EPS, hi + 3 * EDGE_EPS].map(v => [u, v]);
      });
    }),
    targets: pieces.map(p => {
      if (p.kind === 'roof') return [-p.half, p.center - .25, p.half, p.center + .30];
      if (axis !== 1 || socketKind(label) !== SHAFT) return [p.u0, p.v0, p.u1, p.v1];
      const q = transformBounds([p.u0, 0, p.v0, p.u1, 0, p.v1], basis);
      return [q[0], q[2], q[3], q[5]];
    }),
  };
}

function transformBounds(b, basis) {
  const result = Array(6);
  for (const k of AXES) {
    const j = basis.findIndex(a => a[k] !== 0), sign = basis[j][k];
    result[k] = (sign < 0 ? b[j + 3] : b[j]) * sign;
    result[k + 3] = (sign < 0 ? b[j] : b[j + 3]) * sign;
  }
  return result;
}

function subBox(a, u, v, w, hx, hy, hz) {
  const b = [];
  for (const k of AXES) {
    const c = a[k] + a[4 + k] * u + a[8 + k] * v + a[12 + k] * w;
    const r = Math.abs(a[4 + k]) * hx + Math.abs(a[8 + k]) * hy + Math.abs(a[12 + k]) * hz;
    b[k] = c - r;
    b[k + 3] = c + r;
  }
  return b;
}

// Target thin repeated slats/treads, frame rails, individual CSG cutters, and
// their boundaries; a regular grid need not hit even one point in a narrow strip.
function* featureBounds(a) {
  const kind = primitiveKind(a), [hx, hy, hz] = [a[7], a[11], a[15]], pitch = a[18], n = a[19];
  yield primitiveBounds(a);
  if (kind === FRAME) for (const sign of [-1, 1]) {
    yield subBox(a, 0, 0, sign * pitch, hx, hy, n);
    yield subBox(a, sign * pitch, 0, 0, n, hy, hx);
  } else if (kind === FLIGHT) for (let i = -(n - 1) / 2; i <= (n - 1) / 2; i++)
    yield subBox(a, 0, i * TREAD_RISE, pitch * i * TREAD_RUN, hx, TREAD_HALF, TREAD_RUN / 2);
  else if (kind <= CHAMFER && pitch > 0) for (let i = -n; i <= n; i++)
    yield subBox(a, i * pitch, 0, 0, hx, hy, hz);
}

const insideBounds = (b, axis, p) => p >= b[axis] - GEOMETRY_EPS && p <= b[axis + 3] + GEOMETRY_EPS;
function makeTrace(parts, roots, id, basis, face, label, yaw) {
  const axis = face >> 1, [uAxis, vAxis] = FACE_AXES[axis], sign = face % 2 ? -1 : 1;
  const plane = sign * HALF, inward = plane - sign * FACE_INSET;
  const uv = [0, 0, 0];
  const atDepth = p => { uv[axis] = p; return local(basis, uv); };
  const targets = [], rows = [];
  for (const root of roots) {
    const b = transformBounds(root.bounds, basis);
    if (!insideBounds(b, axis, plane)) continue;
    rows.push({ i: root.i, material: bit(root.material), b });
    targets.push([b[uAxis], b[vAxis], b[uAxis + 3], b[vAxis + 3]]);
    for (let i = root.i; i <= root.i + operandCount(parts[root.i]); i++) for (const feature of featureBounds(parts[i])) {
      const box = transformBounds(feature, basis);
      if (insideBounds(box, axis, plane)) targets.push([box[uAxis], box[vAxis], box[uAxis + 3], box[vAxis + 3]]);
    }
  }
  if (!rows.length) return { id, yaw, face, label, at: () => 0, targets };
  // Small buckets avoid walking every root for each sample in a dense face grid.
  const size = 16, buckets = Array.from({ length: size * size }, () => []);
  const bin = v => clamp(Math.floor((v + HALF) * size / CELL), 0, size - 1);
  for (const row of rows) {
    const { b } = row;
    for (let u = bin(b[uAxis] - GEOMETRY_EPS); u <= bin(b[uAxis + 3] + GEOMETRY_EPS); u++)
      for (let v = bin(b[vAxis] - GEOMETRY_EPS); v <= bin(b[vAxis + 3] + GEOMETRY_EPS); v++)
        buckets[u + v * size].push(row);
  }
  return {
    id, yaw, face, label, targets,
    at(u, v) {
      const candidates = buckets[bin(u) + bin(v) * size];
      if (!candidates.length) return 0;
      uv[uAxis] = u; uv[vAxis] = v;
      const p = atDepth(inward), q = atDepth(plane);
      let mask = 0;
      for (const { i, material, b } of candidates) {
        if (!(mask & material) && insideBounds(b, uAxis, u) && insideBounds(b, vAxis, v) &&
            solidDistance(parts, i, ...p) < -GEOMETRY_EPS && solidDistance(parts, i, ...q) <= GEOMETRY_EPS)
          mask |= material;
      }
      return mask;
    },
  };
}

const faceDescriptor = ({ id, yaw, face, label }) => ({ id, yaw, face, label });
const withinFace = (u, v) => Math.abs(u) < HALF && Math.abs(v) < HALF;
const edgeShifts = [-1, 0, 1].flatMap(u => [-1, 0, 1].filter(v => u || v).map(v => [u * EDGE_EPS, v * EDGE_EPS]));
// Disagreement exactly on a tangent edge (including a zero-width material
// contact) is not a gap. A witness needs a stable in-plane neighborhood.
function stableMismatch(a, b, u, v, ma, mb) {
  return ma !== mb && edgeShifts.every(([du, dv]) => {
    const x = u + du, y = v + dv;
    return withinFace(x, y) && a(x, y) === ma && b(x, y) === mb;
  });
}

function targetPoints(targets) {
  const points = new Map();
  const steps = (a, b) => [a - 3 * EDGE_EPS, a, a + 3 * EDGE_EPS,
    midpoint(a, b), b - 3 * EDGE_EPS, b, b + 3 * EDGE_EPS];
  for (const [a, b, c, d] of targets) for (const u of steps(a, c)) for (const v of steps(b, d)) {
    if (withinFace(u, v)) points.set(`${u.toFixed(9)},${v.toFixed(9)}`, [u, v]);
  }
  return [...points.values()];
}

// Using one trace per opposing side as an anchor avoids repeated 3-D work.
// Every geometry/yaw/face is checked against the declared 2-D section and an
// actual facing trace. World tangents are frozen across the pair, which
// exercises each required reflection and rotation without mirroring the cell.
export function verifyFaceContracts({ parts = primitives, ranges = spans, modules = shapes,
  smoke = false, diagnosticLimit = 32, useProfiles = true } = {}) {
  const catalogue = catalogRoots(parts, ranges, modules), groups = new Map();
  const stats = { traces: 0, closedTraces: 0, comparisons: 0, denseSamples: 0, featureSamples: 0,
    mismatches: 0, missingOppositeGroups: 0 };
  const issues = [], size = smoke ? 20 : 96, grid = [];
  for (let i = 0; i < size; i++) for (let j = 0; j < size; j++)
    grid.push([(i + .5) * CELL / size - HALF, (j + .5) * CELL / size - HALF]);
  const issue = row => { if (issues.length < diagnosticLimit) issues.push(row); };
  for (const { id, roots } of catalogue) for (const [yaw, basis] of ROT.entries()) for (let face = 0; face < 6; face++) {
    const axis = face >> 1, localFace = FACE.findIndex(d => key(d) === key(local(basis, FACE[face])));
    const canonical = modules[id].sockets[localFace], label = canonical === SHAFT ? SHAFT + yaw : canonical;
    if (!socketFitsFace(label, face)) throw new Error(`Invalid face label ${id}:${yaw}:${face} = ${label}`);
    if (modules === shapes && stateOf(topologyWord(id, yaw))?.ports[face] !== label)
      throw new Error(`Packed topology disagrees with geometry face ${id}:${yaw}:${face}`);
    const trace = makeTrace(parts, roots, id, basis, face, label, yaw);
    trace.expected = useProfiles ? profile(label, basis, axis) : null;
    stats.traces++;
    if (!label) stats.closedTraces++;
    const g = `${axis}:${label}`;
    if (!groups.has(g)) groups.set(g, [[], []]);
    groups.get(g)[face & 1].push(trace);
  }
  const gridCache = new WeakMap();
  const gridOf = trace => {
    if (!gridCache.has(trace)) gridCache.set(trace, Uint16Array.from(grid, ([u, v]) => trace.at(u, v)));
    return gridCache.get(trace);
  };
  function compare(a, b, type, targets, curves) {
    stats.comparisons++;
    const da = gridOf(a), db = gridOf(b);
    let mismatch;
    function check(u, v, ma, mb, source) {
      if (!stableMismatch(a.at, b.at, u, v, ma, mb)) return;
      mismatch ??= { type, source, a: faceDescriptor(a), b: type === 'opposite' ? faceDescriptor(b) : undefined,
        u, v, actualMask: ma, expectedMask: mb };
    }
    for (let i = 0; i < grid.length; i++) {
      const [u, v] = grid[i];
      if (da[i] !== db[i]) check(u, v, da[i], db[i], 'dense');
    }
    stats.denseSamples += grid.length;
    const features = targetPoints(targets);
    if (curves) features.push(...curves);
    for (const [u, v] of features) check(u, v, a.at(u, v), b.at(u, v), 'feature');
    stats.featureSamples += features.length;
    if (mismatch) { stats.mismatches++; issue(mismatch); }
  }
  for (const [group, [positive, negative]] of groups) {
    if (!positive.length || !negative.length) { stats.missingOppositeGroups++; issue({ type: 'missing-opposite', group }); }
    for (const side of [positive, negative]) for (const trace of side) {
      if (trace.expected) compare(trace, trace.expected, 'profile', [...trace.targets, ...trace.expected.targets], trace.expected.curves);
      const other = (side === positive ? negative : positive)[0];
      if (other && !(trace === negative[0] && side === negative))
        compare(trace, other, 'opposite', [...trace.targets, ...other.targets], trace.expected?.curves);
    }
  }
  return { stats, issues };
}

// Conservative signed intervals for the common flat stock and its CSG.
// Other kinds use the kernel's normalized slopes. Keeping an interval for
// each operand is important: an exact rebate can remove an entire AABB.
const shift = ([a, b], t) => [a + t, b + t];
const scale = ([a, b], t) => t >= 0 ? [a * t, b * t] : [b * t, a * t];
const plus = ([a, b], [c, d]) => [a + c, b + d];
const abs = ([a, b]) => [a <= 0 && b >= 0 ? 0 : Math.min(Math.abs(a), Math.abs(b)), Math.max(Math.abs(a), Math.abs(b))];
const min = (...rows) => [Math.min(...rows.map(p => p[0])), Math.min(...rows.map(p => p[1]))];
const max = (...rows) => [Math.max(...rows.map(p => p[0])), Math.max(...rows.map(p => p[1]))];
const norm2 = (u, w) => [Math.hypot(u[0], w[0]), Math.hypot(u[1], w[1])];
const boxRange = (x, y, z) => [boxDistance(x[0], y[0], z[0]), boxDistance(x[1], y[1], z[1])];
const projection = (a, b, j, l = j, factor = 0) => AXES.reduce((r, k) =>
  plus(r, scale([b[k] - a[k], b[k + 3] - a[k]], a[j + k] + factor * a[l + k])), [0, 0]);
function cosine([a, b]) {
  const tau = 2 * Math.PI, c = Math.cos(a), d = Math.cos(b);
  return [Math.ceil((a - Math.PI) / tau) <= (b - Math.PI) / tau ? -1 : Math.min(c, d),
    Math.ceil(a / tau) <= b / tau ? 1 : Math.max(c, d)];
}
function repeatAbs([lo, hi], pitch, n) {
  const nearest = u => clamp(Math.round(u / pitch + n), 0, 2 * n) - n;
  const da = Math.abs(lo - nearest(lo) * pitch), db = Math.abs(hi - nearest(hi) * pitch);
  const centerIn = Math.ceil(Math.max(-n, lo / pitch) + n) - n <= Math.min(n, hi / pitch);
  const cuspIn = Math.ceil(Math.max(-n, lo / pitch - .5) + n) - n <= Math.min(n - 1, hi / pitch - .5);
  return [centerIn ? 0 : Math.min(da, db), Math.max(da, db, cuspIn ? pitch / 2 : 0)];
}
function primitiveInterval(a, b) {
  const kind = primitiveKind(a), hx = a[7], hy = a[11], hz = a[15], pitch = a[18], n = a[19];
  const u = projection(a, b, 4), v = projection(a, b, 8), w = projection(a, b, 12);
  const au = abs(u), av = abs(v), aw = abs(w);
  const x = shift(au, -hx), y = shift(av, -hy), z = shift(aw, -hz);
  if (kind === FRAME) return min(boxRange(x, y, shift(abs(shift(aw, -pitch)), -n)),
    boxRange(shift(abs(shift(au, -pitch)), -n), y, shift(aw, -hx)));
  if (kind === HANDRAIL) return max(x, y, z, shift(abs([b[1], b[4]]), -HALF),
    scale(shift(abs(projection(a, b, 8, 12, -pitch)), -n), 1 / Math.hypot(1, pitch)));
  if (kind === GABLE) return max(boxRange(x, y, z),
    scale(shift(plus(v, scale(aw, pitch)), -hy), 1 / Math.hypot(1, pitch)));
  if (kind === FLIGHT) {
    const h = (n - 1) / 2, k = Math.min(a[17], TREAD_HALF, TREAD_RUN / 2, hx);
    const reach = 1 / (TREAD_RISE ** 2 + TREAD_RUN ** 2);
    const near = shift(scale(plus(scale(v, TREAD_RISE), scale(w, pitch * TREAD_RUN)), reach), h)
      .map(t => clamp(Math.round(t), 0, n - 1));
    let lower = Infinity, upper = -Infinity;
    for (let i = Math.max(0, near[0] - 1); i <= Math.min(n - 1, near[1] + 1); i++) {
      const j = i - h, d = shift(boxRange(shift(x, k), shift(abs(shift(v, -j * TREAD_RISE)), k - TREAD_HALF),
        shift(abs(shift(w, -pitch * j * TREAD_RUN)), k - TREAD_RUN / 2)), -k);
      lower = Math.min(lower, d[0]);
      if (i >= near[0] && i <= near[1]) upper = Math.max(upper, d[1]);
    }
    return [lower, upper];
  }
  if (kind === ROOF || kind === EAVE) {
    const period = Math.abs(pitch), freq = period ? 2 * Math.PI / period : 0;
    const curve = t => .16 - .60 * t + .21 * t * t;
    const [t0, t1] = au.map(t => Math.min(1, t / hx));
    const roof = plus([curve(t1), curve(t0)], scale(shift(scale(cosine(scale(u, freq)), -1), 1), .012));
    const gradient = .60 / hx + .012 * freq, delta = plus(v, scale(roof, -1));
    const slope = 1 / Math.hypot(1, gradient);
    if (kind === EAVE) return max(boxRange(x, y, z), scale(shift(delta, -n), slope));
    const ridge = [roofRidge(au[1], RIDGE_HALF, RIDGE_RISE), roofRidge(au[0], RIDGE_HALF, RIDGE_RISE)];
    const topSlope = 1 / Math.hypot(1, gradient + 8 / (3 * Math.sqrt(3)) * RIDGE_RISE / RIDGE_HALF);
    const upper = scale(shift(plus(delta, scale(ridge, -1)), -n), topSlope);
    const lower = scale(shift(scale(delta, -1), -n), slope);
    const range = max(x, z, shift(v, -.184 - RIDGE_RISE - n), shift(scale(v, -1), -.23 - n), upper, lower);
    return pitch < 0 ? range : max(range, scale(shift(plus(au, scale(w, -1)), -hz), Math.SQRT1_2));
  }
  if (kind === TURNED) {
    const radial = norm2(au, aw);
    let angles = [-1, 1];
    if (au[0] > 0 || aw[0] > 0) {
      const theta = Math.atan2(midpoint(...w), midpoint(...u)), tau = 2 * Math.PI;
      const corners = u.flatMap(x => w.map(z => Math.atan2(z, x) - theta)).map(t => t - tau * Math.round(t / tau) + theta);
      angles = cosine(scale([Math.min(...corners), Math.max(...corners)], 12));
    }
    const relief = radial.map(r => Math.min(1, 4 * (r / hx) ** 2));
    const fluting = [1 - .018 * relief[1] * (1 - angles[0]), 1 - .018 * relief[0] * (1 - angles[1])];
    const [t0, t1] = av.map(t => Math.min(1, t / hy));
    const radius = [hx * (1 - .22 * t1 ** 2) * fluting[0], hx * (1 - .22 * t0 ** 2) * fluting[1]];
    return max(x, y, z, scale(plus(radial, scale(radius, -1)), 1 / Math.hypot(1, .44 * hx / hy, .30)));
  }
  if (kind !== 0 && kind !== 1 && kind !== CHAMFER) return [-Infinity, Infinity];
  const ur = pitch > 0 ? repeatAbs(u, pitch, n) : au;
  if (kind === CHAMFER) {
    const xr = shift(ur, -hx);
    return max(boxRange(xr, y, z), scale(shift(plus(xr, z), a[17]), Math.SQRT1_2));
  }
  const cyl = kind === 1, r = Math.min(a[17], hx, hy, hz);
  return shift(boxRange(shift(cyl ? norm2(ur, aw) : ur, -hx + r), shift(y, r), cyl ? [-1000, -1000] : shift(z, r)), -r);
}

function smooth(a, b, k) {
  return Math.min(a, b) - (k > 0 ? Math.max(k - Math.abs(a - b), 0) ** 2 / (4 * k) : 0);
}
function solidInterval(parts, i, b) {
  let d = primitiveInterval(parts[i], b);
  for (let j = 1; j <= operandCount(parts[i]); j++) {
    const p = parts[i + j], s = primitiveInterval(p, b);
    if (p[3] & DIFFERENCE) d = max(d, scale(s, -1));
    else d = [smooth(d[0], s[0], p[17]), smooth(d[1], s[1], p[17])];
  }
  return d;
}
const aabbIntersection = (a, b) => [...AXES.map(k => Math.max(a[k], b[k])), ...AXES.map(k => Math.min(a[k + 3], b[k + 3]))];
const sharedVolume = (a, b) => AXES.every(k => Math.min(a[k + 3], b[k + 3]) > Math.max(a[k], b[k]) + GEOMETRY_EPS);

function broadPieces(parts, i, bounds) {
  const a = parts[i], n = operandCount(a), kind = primitiveKind(a);
  if ((kind !== FRAME && !(kind === 0 && a[18] > 0)) || parts.slice(i + 1, i + 1 + n).some(p => p[3] & SMOOTH_UNION))
    return [bounds];
  // Repeated axis-aligned slats and the four bars of a frame can prove
  // separation even when their union envelopes overlap another component.
  return [...featureBounds(a)].slice(1);
}

function cutBy(parts, root, other) {
  // A trailing difference is a subset of the complement of its cutter, so
  // an exact duplicate used as a tenon cannot overlap this component.
  const a = parts[root.i], b = parts[other.i];
  for (let j = 1; j <= operandCount(b); j++) if (!(parts[other.i + j][3] & DIFFERENCE)) return false;
  for (let j = operandCount(a); j > 0; j--) {
    const cutter = parts[root.i + j];
    if (!(cutter[3] & DIFFERENCE)) return false;
    if (primitiveKind(cutter) === primitiveKind(b) && cutter.every((v, k) => k === 3 || k === 16 || v === b[k]))
      return true;
  }
  return false;
}

const mayExpand = (parts, i) => parts.slice(i + 1, i + 1 + operandCount(parts[i])).some(p => p[3] & SMOOTH_UNION);
const projectedCenter = (p, j) => AXES.reduce((v, k) => v + p[k] * p[j + k], 0);
const sameAxis = (a, b, j, sign) => AXES.every(k => a[j + k] === sign * b[j + k]);
function roofLimits(a) {
  if (primitiveKind(a) !== ROOF || a[18] < 0) return [];
  return [-1, 1].map(s => {
    const normal = AXES.map(k => s * a[4 + k] - a[12 + k]);
    const limit = AXES.reduce((v, k) => v + a[k] * normal[k], a[15]);
    return { normal, limit };
  });
}
function roofSeparated(a, b) {
  // Opposite miter half-spaces admit contact, not volume intersection.
  for (const p of roofLimits(a)) for (const q of roofLimits(b))
    if (p.limit + q.limit <= GEOMETRY_EPS && p.normal.every((v, k) => v === -q.normal[k])) return true;
  if (primitiveKind(b) === EAVE) [a, b] = [b, a];
  if (primitiveKind(a) !== EAVE || primitiveKind(b) !== ROOF) return false;
  // Eave stock uses the same transverse profile as the tile's underside.
  // If those two graphs are ordered, no point can be below one and above the other.
  const sameForward = sameAxis(a, b, 4, 1) && projectedCenter(a, 4) === projectedCenter(b, 4);
  const sameMirrored = sameAxis(a, b, 4, -1) && projectedCenter(a, 4) === -projectedCenter(b, 4);
  return (sameForward || sameMirrored) && sameAxis(a, b, 8, 1) && a[7] === b[7] && Math.abs(a[18]) === Math.abs(b[18]) &&
    projectedCenter(a, 8) + a[19] <= projectedCenter(b, 8) - b[19] + GEOMETRY_EPS;
}

function searchInterior(parts, roots, region, stats, budget) {
  const queue = [region];
  let visited = 0, unresolved = false;
  while (queue.length) {
    if (visited++ >= budget) { unresolved = true; break; }
    const b = queue.pop(), p = center(b);
    stats.witnessSamples++;
    const distances = roots.map(({ i }) => solidDistance(parts, i, ...p));
    if (distances.every(d => d < -GEOMETRY_EPS)) return { p, distances };
    // Reject a whole region if one member's interval rules out penetration.
    if (roots.some(({ i }) => solidInterval(parts, i, b)[0] >= -GEOMETRY_EPS)) continue;
    const axis = AXES.reduce((m, k) => b[k + 3] - b[k] > b[m + 3] - b[m] ? k : m, 0);
    if (b[axis + 3] - b[axis] < 4 * GEOMETRY_EPS) { unresolved = true; continue; }
    const lo = [...b], hi = [...b];
    lo[axis + 3] = hi[axis] = p[axis];
    // Visit the half nearest the root center first, deterministically.
    if (parts[roots[0].i][axis] < p[axis]) queue.push(hi, lo);
    else queue.push(lo, hi);
  }
  return unresolved ? null : false;
}

// Broad phase proves separation where AABBs don't share volume. For every
// other pair, interval subdivision either excludes every box, finds a real
// negative witness in both CSG expressions, or explicitly reports unresolved.
export function verifyComponentGeometry({ parts = primitives, ranges = spans, modules = shapes,
  smoke = false, diagnosticLimit = 32 } = {}) {
  const catalogue = catalogRoots(parts, ranges, modules), issues = [], unresolved = [];
  const stats = { modules: catalogue.length, roots: 0, pairs: 0, broadSeparated: 0, candidates: 0,
    featureSeparated: 0, csgSeparated: 0, analyticSeparated: 0, intervalSeparated: 0, unresolvedPairs: 0, penetrations: 0,
    boundsContained: 0, intervalContained: 0, unresolvedBounds: 0, outside: 0,
    operands: 0, operandsContained: 0, unresolvedOperands: 0, outsideOperands: 0, witnessSamples: 0 };
  const budget = smoke ? 256 : 4096;
  const describe = ({ slot, kind, material }) => ({ slot, kind, material });
  const save = (list, detail) => { if (list.length < diagnosticLimit) list.push(detail); };
  function boundStatus(root, reporter) {
    const { bounds } = root;
    if (!bounds.every(Number.isFinite) || AXES.some(k => bounds[k] > bounds[k + 3]))
      throw new RangeError(`Invalid bounds for record ${root.i}: ${bounds}`);
    let status = 'bounds';
    for (const axis of AXES) for (const sign of [-1, 1]) {
      if ((sign < 0 ? -bounds[axis] : bounds[axis + 3]) <= HALF + GEOMETRY_EPS) continue;
      if (status === 'bounds') status = 'interval';
      const region = [...bounds];
      region[axis + (sign < 0 ? 3 : 0)] = sign * (HALF + GEOMETRY_EPS);
      const result = searchInterior(parts, [root], region, stats, budget);
      if (result === null && status !== 'outside') status = 'unresolved';
      if (result) status = 'outside';
      if (result !== false) reporter(result, axis, sign);
    }
    return status;
  }
  for (const { id, family, roots } of catalogue) {
    stats.roots += roots.length;
    for (const root of roots) {
      root.pieces = broadPieces(parts, root.i, root.bounds);
      const check = (r, type) => boundStatus(r, (result, axis, sign) => {
        const detail = { type, id, family, root: describe(r), axis, sign };
        if (result) save(issues, { ...detail, ...result });
        else save(unresolved, detail);
      });
      const status = check(root, 'outside');
      stats[{ bounds: 'boundsContained', interval: 'intervalContained', unresolved: 'unresolvedBounds', outside: 'outside' }[status]]++;
      for (let j = 1; j <= operandCount(parts[root.i]); j++) {
        const i = root.i + j, a = parts[i];
        const operand = { i, slot: root.slot + j, kind: primitiveKind(a), material: a[16], bounds: primitiveBounds(a) };
        const operandStatus = check(operand, 'operand-outside');
        stats.operands++;
        if (operandStatus === 'outside') stats.outsideOperands++;
        else if (operandStatus === 'unresolved') stats.unresolvedOperands++;
        else stats.operandsContained++;
      }
    }
    for (let i = 0; i < roots.length; i++) for (let j = i + 1; j < roots.length; j++) {
      stats.pairs++;
      const a = roots[i], b = roots[j];
      if (!sharedVolume(a.bounds, b.bounds)) { stats.broadSeparated++; continue; }
      stats.candidates++;
      if (!a.pieces.some(p => b.pieces.some(q => sharedVolume(p, q)))) { stats.featureSeparated++; continue; }
      if (cutBy(parts, a, b) || cutBy(parts, b, a)) { stats.csgSeparated++; continue; }
      if (!mayExpand(parts, a.i) && !mayExpand(parts, b.i) && roofSeparated(parts[a.i], parts[b.i])) {
        stats.analyticSeparated++;
        continue;
      }
      const region = aabbIntersection(a.bounds, b.bounds);
      const result = searchInterior(parts, [a, b], region, stats, budget);
      const detail = { type: 'penetration', id, family, a: describe(a), b: describe(b) };
      if (result) { stats.penetrations++; save(issues, { ...detail, ...result }); }
      else if (result === null) { stats.unresolvedPairs++; save(unresolved, detail); }
      else stats.intervalSeparated++;
    }
  }
  return { stats, issues, unresolved };
}

const STRIDES = [1, SIDE, SIDE * SIDE];
const CHUNK_LENGTH = SIDE ** 3;
const along = (i, axis) => Math.floor(i / STRIDES[axis]) % SIDE;
export const verificationPages = smoke => {
  const side = smoke ? [-1, 0] : [-1, 0, 1];
  return side.flatMap(x => side.flatMap(y => side.map(z => [x, y, z])));
};

// Cold solves use separate noise objects and caches for each page. Compare them
// to a reverse-order, cache-sharing replay with actual neighbors' input words.
// Validate the full packed values (not only the socket labels).
export function verifyChunkContracts({ smoke = false, seeds = smoke ? [73293] : FULL_SEEDS,
  positions = verificationPages(smoke), solve = solveChunk, makeField = waves,
  assemble = assembleRows, diagnosticLimit = 32 } = {}) {
  const stats = { seeds: seeds.length, pages: 0, cells: 0, internalFaces: 0, crossChunkFaces: 0,
    replayPages: 0, replayBorders: 0, openCrossChunkFaces: 0, assembledCells: 0, mismatches: 0 };
  const issues = [], crossChunkLabels = new Set();
  function fail(issue) {
    stats.mismatches++;
    if (issues.length < diagnosticLimit) issues.push(issue);
  }
  for (const seed of seeds) {
    const pages = new Map(), neighbors = new Map(), sharedField = makeField(seed);
    for (const position of positions) {
      let words;
      try { words = solve(seed, makeField(seed), ...position); }
      catch (error) { fail({ type: 'cold-solve', seed, position, error: String(error) }); continue; }
      if (!(words instanceof Uint32Array) || words.length !== CHUNK_LENGTH) {
        fail({ type: 'packet-size', seed, position, actual: words?.length });
        continue;
      }
      pages.set(key(position), words);
      stats.pages++;
      stats.cells += words.length;
    }
    function match(seed, position, face, i, j, a, b, type) {
      const first = stateOf(a), second = stateOf(b);
      const label = first?.ports[face], opposite = second?.ports[face ^ 1];
      if (!first || !second || !socketFitsFace(label, face) || label !== opposite)
        fail({ type, seed, position, face, i, j, first: a, second: b, label, opposite });
      return label;
    }
    for (const position of positions) {
      const pkey = key(position), words = pages.get(pkey);
      if (!words) continue;
      const borders = [];
      neighbors.set(pkey, borders);
      for (let face = 0; face < 6; face++) {
        const axis = face >> 1, step = STRIDES[axis], sign = face % 2 ? -1 : 1;
        const neighbor = pages.get(key(offset(position, FACE[face])));
        for (let i = 0; i < CHUNK_LENGTH; i++) {
          if (along(i, axis) === (sign > 0 ? SIDE - 1 : 0)) {
            if (!neighbor) continue;
            const j = i - sign * (SIDE - 1) * step;
            borders.push([i, face, neighbor[j]]);
            if (sign < 0) continue;
            const label = match(seed, position, face, i, j, words[i], neighbor[j], 'cross-chunk');
            stats.crossChunkFaces++;
            if (label) { stats.openCrossChunkFaces++; crossChunkLabels.add(label); }
          } else if (sign > 0) {
            match(seed, position, face, i, i + step, words[i], words[i + step], 'internal');
            stats.internalFaces++;
          }
        }
      }
    }
    for (const position of [...positions].reverse()) {
      const pkey = key(position), words = pages.get(pkey);
      if (!words) continue;
      const borders = neighbors.get(pkey);
      let replay;
      try { replay = solve(seed, sharedField, ...position, borders); }
      catch (error) { fail({ type: 'border-replay', seed, position, error: String(error) }); continue; }
      stats.replayPages++;
      stats.replayBorders += borders.length;
      if (!(replay instanceof Uint32Array) || replay.length !== words.length) {
        fail({ type: 'replay-size', seed, position, actual: replay?.length }); continue;
      }
      const i = words.findIndex((word, i) => replay[i] !== word);
      if (i !== -1) fail({ type: 'determinism', seed, position, i, first: words[i], second: replay[i] });
      const packet = assemble(words,
        pages.get(key(offset(position, FACE[2]))), pages.get(key(offset(position, FACE[3]))));
      if (!(packet instanceof Uint32Array) || packet.length !== CHUNK_LENGTH * 2) {
        fail({ type: 'assembly-size', seed, position, actual: packet?.length }); continue;
      }
      for (let i = 0; i < words.length; i++) {
        const state = stateOf(words[i]);
        if (!state || packet[i * 2] !== (state.id | (state.r << 16)) || packet[i * 2 + 1] !== words[i])
          fail({ type: 'assembly', seed, position, i, topology: words[i], geometry: packet[i * 2], word: packet[i * 2 + 1] });
        stats.assembledCells++;
      }
    }
  }
  return { stats, crossChunkLabels: [...crossChunkLabels].sort((a, b) => a - b), issues };
}
