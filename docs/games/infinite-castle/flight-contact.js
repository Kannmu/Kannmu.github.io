import { BAND_HEIGHT, SIZE, TILE, WIDTH, bandAt, bandBase, coord } from '../foldlight/grid.js';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const at = (p, v, t) => [p[0] + v[0] * t, p[1] + v[1] * t, p[2] + v[2] * t];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const bin = x => clamp(Math.floor(x / TILE), 0, SIZE - 1);
const EPS = 0.00001;

function nearestOnTriangle(p, a, b, c, ab, ac) {
  const ap = sub(p, a),
    d1 = dot(ab, ap),
    d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return at(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return at(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return at(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
  const s = 1 / (va + vb + vc);
  return at(at(a, ab, vb * s), ac, vc * s);
}

// Nearest vector from a triangle edge to the capsule's vertical line segment.
function edgeVector(p, height, a, b) {
  const e = sub(b, a),
    den = dot(e, e),
    flat = e[0] * e[0] + e[2] * e[2];
  let t = flat > 1e-14 ? clamp(((p[0] - a[0]) * e[0] + (p[2] - a[2]) * e[2]) / flat, 0, 1) : 0.5;
  const low = p[1] - height,
    high = p[1] + height;
  const y = a[1] + e[1] * t;
  if (y < low || y > high) {
    t = clamp(dot(sub([p[0], clamp(y, low, high), p[2]], a), e) / (den || 1), 0, 1);
  }
  const q = at(a, e, t);
  return [p[0] - q[0], clamp(q[1], low, high) - q[1], p[2] - q[2]];
}

export function triangleDistance(a, b, c, span = 0) {
  const ab = sub(b, a),
    ac = sub(c, a),
    normal = cross(ab, ac);
  if (!span) return p => sub(p, nearestOnTriangle(p, a, b, c, ab, ac));
  return p => {
    const lo = [p[0], p[1] - span, p[2]],
      hi = [p[0], p[1] + span, p[2]];
    // The feature pairs below assume the capsule axis does not pierce the face.
    if (Math.abs(normal[1]) > 1e-10) {
      const offset = dot(sub(a, p), normal) / normal[1];
      if (Math.abs(offset) <= span) {
        const q = [p[0], p[1] + offset, p[2]],
          n = sub(q, nearestOnTriangle(q, a, b, c, ab, ac));
        if (dot(n, n) < 1e-14) return [0, 0, 0];
      }
    }
    let best = sub(lo, nearestOnTriangle(lo, a, b, c, ab, ac));
    for (const n of [
      sub(hi, nearestOnTriangle(hi, a, b, c, ab, ac)),
      edgeVector(p, span, a, b),
      edgeVector(p, span, b, c),
      edgeVector(p, span, c, a),
    ]) {
      if (dot(n, n) < dot(best, best)) best = n;
    }
    return best;
  };
}

// Conservative advancement projects onto the current separating normal. It
// cannot step across the first contact of two convex primitives. Rounded edge
// and corner normals are retained for the subsequent sliding displacement.
export function sweep(p, v, radius, distance, hit) {
  let t = 0,
    normal;
  for (let i = 0; i < 32 && t < hit.fraction; i++) {
    const delta = distance(at(p, v, t)),
      length = Math.hypot(...delta);
    if (length > 1e-12) normal = delta.map(n => n / length);
    else if (!normal) return; // Spawned inside: allow escape instead of trapping the camera.
    const approach = -dot(v, normal);
    if (approach <= 1e-9) return;
    const gap = length - radius;
    if (gap < EPS || i === 31) {
      hit.fraction = t;
      hit.normal = normal;
      return;
    }
    t += gap / approach;
  }
}

export function boxDistance(x0, y0, z0, x1, y1, z1, span = 0) {
  return p => [p[0] - clamp(p[0], x0, x1), p[1] - clamp(p[1], y0 - span, y1 + span), p[2] - clamp(p[2], z0, z1)];
}

function visit(bins, data, stride, ax, az, bx, bz, test) {
  if (!data?.length) return;
  if (!bins) {
    for (let i = 0; i < data.length; i += stride) test(i);
    return;
  }
  const seen = ax === bx && az === bz ? null : new Set();
  for (let z = az; z <= bz; z++)
    for (let x = ax; x <= bx; x++) {
      const tile = z * SIZE + x;
      for (let j = bins[tile]; j < bins[tile + 1]; j++) {
        const i = bins[j];
        if (seen?.has(i)) continue;
        seen?.add(i);
        test(i);
      }
    }
}

export function visitLand(land, p, v, radius, halfHeight, box, triangle, nearChunk, holdUnloaded = true) {
  const span = Math.max(0, halfHeight - radius),
    extent = span + radius;
  const xmin = Math.min(p[0], p[0] + v[0]) - radius,
    xmax = Math.max(p[0], p[0] + v[0]) + radius;
  const ymin = Math.min(p[1], p[1] + v[1]) - extent,
    ymax = Math.max(p[1], p[1] + v[1]) + extent;
  const zmin = Math.min(p[2], p[2] + v[2]) - radius,
    zmax = Math.max(p[2], p[2] + v[2]) + radius;
  // Long braces and wall-mounted keeps can project beyond the owning tile.
  // Include adjacent districts; their clamped edge bins still own the geometry.
  const halo = land.collisionHalo ?? TILE;
  for (let cz = Math.floor((zmin - halo) / WIDTH); cz <= Math.floor((zmax + halo) / WIDTH); cz++) {
    for (let cx = Math.floor((xmin - halo) / WIDTH); cx <= Math.floor((xmax + halo) / WIDTH); cx++) {
      const ox = cx * WIDTH,
        oz = cz * WIDTH,
        stack = land.columns.get(coord(cx, cz));
      const x0 = xmin - ox,
        x1 = xmax - ox,
        z0 = zmin - oz,
        z1 = zmax - oz;
      const ax = bin(x0),
        bx = bin(x1),
        az = bin(z0),
        bz = bin(z1);
      if (holdUnloaded && x0 < WIDTH && x1 > 0 && z0 < WIDTH && z1 > 0) {
        for (let cy = bandAt(ymin); cy <= bandAt(ymax); cy++)
          if (!stack?.get(cy)?.detail) {
            box(p, [ox, bandBase(cy), oz, ox + WIDTH, bandBase(cy + 1), oz + WIDTH]);
          }
      }
      if (!stack) continue;
      for (const chunk of stack.values()) {
        if (!chunk.detail) continue;
        const oy = (chunk.cy ?? 0) * BAND_HEIGHT,
          local = [p[0] - ox, p[1] - oy, p[2] - oz];
        const y0 = ymin - oy,
          y1 = ymax - oy,
          b = chunk.boxes,
          f = chunk.flightFaces;
        nearChunk?.(chunk, local, [x0, y0, z0, x1, y1, z1]);
        for (const door of chunk.doors ?? []) {
          const d = door.box;
          if (d[0] <= x1 && d[3] >= x0 && d[1] <= y1 && d[4] >= y0 && d[2] <= z1 && d[5] >= z0) box(local,d);
        }
        visit(chunk.boxBins, b, 6, ax, az, bx, bz, i => {
          const n = i / 6;
          if (
            chunk.flightSkip?.[n >>> 5] & (1 << (n & 31)) ||
            b[i] > x1 ||
            b[i + 3] < x0 ||
            b[i + 1] > y1 ||
            b[i + 4] < y0 ||
            b[i + 2] > z1 ||
            b[i + 5] < z0
          )
            return;
          box(local, b.subarray(i, i + 6));
        });
        visit(chunk.flightBins, f, 9, ax, az, bx, bz, i => {
          if (
            Math.min(f[i], f[i + 3], f[i + 6]) > x1 ||
            Math.max(f[i], f[i + 3], f[i + 6]) < x0 ||
            Math.min(f[i + 1], f[i + 4], f[i + 7]) > y1 ||
            Math.max(f[i + 1], f[i + 4], f[i + 7]) < y0 ||
            Math.min(f[i + 2], f[i + 5], f[i + 8]) > z1 ||
            Math.max(f[i + 2], f[i + 5], f[i + 8]) < z0
          )
            return;
          const vertex = j => [f[j], f[j + 1], f[j + 2]];
          triangle(local, vertex(i), vertex(i + 3), vertex(i + 6));
        });
      }
    }
  }
}

export function sweepLand(land, p, v, radius, halfHeight) {
  const hit = { fraction: 1, normal: null }, span = Math.max(0, halfHeight - radius);
  visitLand(land, p, v, radius, halfHeight,
    (local,b) => sweep(local,v,radius,boxDistance(...b,span),hit),
    (local,a,b,c) => sweep(local,v,radius,triangleDistance(a,b,c,span),hit));
  return hit;
}
