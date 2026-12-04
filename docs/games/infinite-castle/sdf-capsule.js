// Minimize the owning SDF over a cardinal segment, then subtract the capsule radius.
import { CHAMFER, FRAME, FLIGHT, HANDRAIL, TREAD_RISE, TREAD_RUN, TREAD_HALF, boxDistance } from './sdf-joinery.js';
import { DIFFERENCE, TURNED, operandCount, primitiveDistance, primitiveKind, solidDistance } from './sdf-kernel.js';
import { collisionTree, primitives } from './sdf-shape.js';

const ACCURACY = .00015;
const MAX_SPLITS = 96;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, k) => Math.min(a, b) - (k > 0 ? Math.max(0, k - Math.abs(a - b)) ** 2 / (4 * k) : 0);
const project = (a, p, k) => (p[0] - a[0]) * a[k] + (p[1] - a[1]) * a[k + 1] + (p[2] - a[2]) * a[k + 2];
// Flute relief adds radial slope inside half radius. The upright tapered
// coordinate is monotone, but a sideways segment needs the wider bound.
const slopeBound = (a, axis) => primitiveKind(a) === TURNED && Math.abs(a[8 + axis]) !== 1 ? 1.3 : 1;

function stockAxis(a, axis) {
  const kind = primitiveKind(a);
  if (Math.abs(a[8 + axis]) === 1 && (kind === 0 || kind === 1 || kind === CHAMFER || kind === FRAME || kind === TURNED))
    return 8;
  if (kind !== 0 && kind !== 1 && kind !== CHAMFER) return -1;
  if (Math.abs(a[4 + axis]) === 1) return 4;
  if (Math.abs(a[12 + axis]) === 1) return 12;
  return -1;
}
function stockMinimum(a, axis, align, lo, hi) {
  let center = a[axis];
  if (align === 4 && a[18] > 0) {
    const side = a[4 + axis], pitch = a[18], n = a[19];
    const copy = clamp(Math.round(side * ((lo + hi) * .5 - center) / pitch + n), 0, 2 * n) - n;
    center += side * copy * pitch;
  }
  return clamp(center, lo, hi);
}

// Enumerate the same rounded tread boxes as the kernel. A segment parallel to
// the risers can choose one ordinate per tread instead of sampling its height.
function flightMinimum(a, p, axis, lo, hi) {
  const u = project(a, p, 4), w = project(a, p, 12), side = a[8 + axis];
  const r = Math.min(a[17], a[7], TREAD_HALF, TREAD_RUN / 2), half = (a[19] - 1) * .5;
  const x = Math.abs(u) - a[7] + r;
  let d = Infinity;
  for (let j = -half; j <= half; j++) {
    const center = a[axis] + side * j * TREAD_RISE;
    const y = Math.max(lo - center, center - hi, 0) - TREAD_HALF + r;
    const z = Math.abs(w - j * a[18] * TREAD_RUN) - TREAD_RUN / 2 + r;
    d = Math.min(d, boxDistance(x, y, z) - r);
  }
  return d;
}

// On the upright axis a sloping rail is the maximum of two pairs of
// affine planes and constants. Its minimum is an opposing-plane crossing.
function railMinimum(a, p, axis, lo, hi) {
  const side = a[8 + axis], pitch = a[18], n = a[19], u = project(a, p, 4), w = project(a, p, 12);
  const vCenter = a[axis], sCenter = vCenter + side * pitch * w, inverse = 1 / Math.hypot(1, pitch);
  let vLo = vCenter - a[11], vHi = vCenter + a[11];
  if (axis === 1) { vLo = Math.max(vLo, -3); vHi = Math.min(vHi, 3); }
  const sLo = sCenter - n, sHi = sCenter + n;
  const a0 = clamp((vLo + vHi) * .5, lo, hi), a1 = clamp(sCenter, lo, hi);
  const a2 = clamp((vLo + sHi * inverse) / (1 + inverse), lo, hi);
  const a3 = clamp((vHi + sLo * inverse) / (1 + inverse), lo, hi);
  const at = t => Math.max(vLo - t, t - vHi, (sLo - t) * inverse, (t - sHi) * inverse);
  return Math.max(Math.abs(u) - a[7], Math.abs(w) - a[15], axis === 1 ? -Infinity : Math.abs(p[1]) - 3,
    Math.min(at(a0), at(a1), at(a2), at(a3)));
}

export function solidAxisDistance(parts, i, p, axis, lo, hi, limit) {
  const root = parts[i], count = operandCount(root), align = stockAxis(root, axis);
  const primitiveAt = (a, t) => { p[axis] = t; return primitiveDistance(a, p[0], p[1], p[2]); };
  if (!count && align >= 0) return Math.min(limit, primitiveAt(root, stockMinimum(root, axis, align, lo, hi)));
  if (!count && primitiveKind(root) === FLIGHT && Math.abs(root[8 + axis]) === 1)
    return Math.min(limit, flightMinimum(root, p, axis, lo, hi));
  if (!count && primitiveKind(root) === HANDRAIL && Math.abs(root[8 + axis]) === 1)
    return Math.min(limit, railMinimum(root, p, axis, lo, hi));
  const at = t => { p[axis] = t; return solidDistance(parts, i, p[0], p[1], p[2]); };
  if (lo === hi) return Math.min(limit, at(lo));
  let best = Math.min(limit, at(align >= 0 ? stockMinimum(root, axis, align, lo, hi) : (lo + hi) * .5));
  let splits = MAX_SPLITS, slope = slopeBound(root, axis);
  for (let j = 1; j <= count; j++) slope = Math.max(slope, slopeBound(parts[i + j], axis));
  function lower(a, l, r) {
    const k = stockAxis(a, axis);
    if (k >= 0) return primitiveAt(a, stockMinimum(a, axis, k, l, r));
    if (primitiveKind(a) === FLIGHT && Math.abs(a[8 + axis]) === 1) return flightMinimum(a, p, axis, l, r);
    if (primitiveKind(a) === HANDRAIL && Math.abs(a[8 + axis]) === 1) return railMinimum(a, p, axis, l, r);
    return primitiveAt(a, (l + r) * .5) - slopeBound(a, axis) * (r - l) * .5;
  }
  function upper(a, l, r) {
    const k = stockAxis(a, axis);
    if (primitiveKind(a) === HANDRAIL || (k >= 0 && !(k === 4 && a[18] > 0)))
      return Math.max(primitiveAt(a, l), primitiveAt(a, r));
    return primitiveAt(a, (l + r) * .5) + slopeBound(a, axis) * (r - l) * .5;
  }
  function visit(l, r, dl, dr) {
    const m = (l + r) * .5, dm = at(m), reach = slope * (r - l);
    best = Math.min(best, dl, dm, dr);
    let bound = Math.max((dl + dr - reach) * .5, dm - reach * .5);
    if (count) {
      let d = lower(root, l, r);
      for (let j = 1; j <= count; j++) {
        const a = parts[i + j];
        d = a[3] & DIFFERENCE ? Math.max(d, -upper(a, l, r)) : smooth(d, lower(a, l, r), a[17]);
      }
      bound = Math.max(bound, d);
    }
    if (bound >= best - ACCURACY || r - l <= ACCURACY || splits-- <= 0) return Math.min(best, bound);
    if (dl < dr) return Math.min(visit(l, m, dl, dm), visit(m, r, dm, dr));
    return Math.min(visit(m, r, dm, dr), visit(l, m, dl, dm));
  }
  const a = at(lo), b = at(hi);
  return visit(lo, hi, a, b);
}

// The BVH lower bound for a segment differs from a point only along axis.
export function axisBoxDistance(p, axis, lo, hi, x0, y0, z0, x1, y1, z1) {
  return Math.max(axis === 0 ? x0 - hi : x0 - p[0], axis === 0 ? lo - x1 : p[0] - x1,
    axis === 1 ? y0 - hi : y0 - p[1], axis === 1 ? lo - y1 : p[1] - y1,
    axis === 2 ? z0 - hi : z0 - p[2], axis === 2 ? lo - z1 : p[2] - z1);
}

export function moduleCapsuleDistance(id, p, axis, lo, hi, limit, fixtures) {
  const tree = collisionTree, header = tree[id];
  let best = limit, j = header[3];
  while (j < header[7]) {
    const node = tree[j];
    if (axisBoxDistance(p, axis, lo, hi, node[0], node[1], node[2], node[4], node[5], node[6]) >= best) {
      j = node[7]; continue;
    }
    const i = node[3] - 1;
    if (i >= 0 && (fixtures || !(primitives[i][3] & 2)))
      best = solidAxisDistance(primitives, i, p, axis, lo, hi, best);
    j++;
  }
  return best;
}
