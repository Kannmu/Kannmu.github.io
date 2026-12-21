import { compileScalar } from '../shared/scalar-expression.mjs';
import {
  tau,
  add,
  sub,
  mul,
  length,
  rotate,
  rotation,
  wrap,
  clamp,
  byte,
  phase,
  modulation,
  amplitude,
  illumination,
  pose,
  targets,
  rawFrame,
  dynamicTrapFrames,
  trapPoint,
  trapMode,
  jointFocus,
} from './field.mjs';
import { sequence } from './protocol.mjs';

// The fourth component marks the start of a new stroke. A jump still takes physical time.
const mix = (a, b, k) => a + (b - a) * k;
export function resample(input, count, closed = true, corner = 0, jump = 1) {
  if (!input.length || !input.every((p) => p.length >= 3 && p.slice(0, 3).every(Number.isFinite)))
    throw Error('XYZ');
  const points = input.map((p) => p.slice(0, 3)),
    last = points.length - 1;
  if (closed) points.push(points[0]);
  const dist = [0],
    blank = [];
  for (let i = 1; i < points.length; i++) {
    blank[i] = !!input[i % input.length][3];
    const d = length(sub(points[i], points[i - 1]));
    dist.push(dist[i - 1] + d / (blank[i] ? jump : 1));
    if (corner && i < last) {
      const next = length(sub(points[i + 1], points[i]));
      dist[i] += ((d + next - length(sub(points[i + 1], points[i - 1]))) * corner) / 100;
    }
  }
  let j = 1;
  return Array.from({ length: count }, (_, i) => {
    if (!dist.at(-1)) return [...points[0], false];
    const x = (dist.at(-1) * i) / Math.max(1, count - (closed ? 0 : 1));
    while (j < dist.length - 1 && dist[j] < x) j++;
    const t = (x - dist[j - 1]) / (dist[j] - dist[j - 1] || 1);
    return [...points[j].map((v, k) => mix(points[j - 1][k], v, t)), !!blank[j]];
  });
}
export function normalize(ps) {
  if (!ps.length) throw Error('XYZ');
  const bounds = [0, 1, 2].map((i) =>
    ps.reduce(([a, b], p) => [Math.min(a, p[i]), Math.max(b, p[i])], [Infinity, -Infinity]),
  );
  const size = Math.max(...bounds.map(([a, b]) => b - a)) / 2 || 1;
  return ps.map((p) => [...bounds.map(([a, b], i) => (p[i] - (a + b) / 2) / size), p[3]]);
}
// Greedily continue from the closest end of an unused edge, keeping disconnected strokes dark.
function strokes(edges) {
  const out = [];
  while (edges.length) {
    let best = Infinity,
      index = 0,
      reverse = false;
    if (out.length)
      edges.forEach((e, i) => {
        for (const end of [0, 1]) {
          const d = length(sub(e[end], out.at(-1)));
          if (d < best) {
            best = d;
            index = i;
            reverse = !!end;
          }
        }
      });
    const pair = edges.splice(index, 1)[0];
    const [p, q] = reverse ? pair.reverse() : pair;
    if (best > 1e-8) out.push([...p, true]);
    out.push(q);
  }
  return out;
}
export function readPath(text, ext) {
  if (ext === 'json') return JSON.parse(text).map((p) => (Array.isArray(p) ? p : [p.x, p.y, p.z ?? 0, p.jump]));
  if (ext === 'csv')
    return text
      .trim()
      .split(/\r?\n/)
      .filter((l, i) => i || !/^\s*x[,;]/i.test(l))
      .map((l) => {
        const [x, y, z = 0, jump = 0] = l
          .trim()
          .split(/[,;\s]+/)
          .map(Number);
        return [x, y, z, jump];
      });
  if (ext === 'obj') {
    const points = [],
      edges = [];
    for (const l of text.split(/\r?\n/)) {
      const [tag, ...args] = l.trim().split(/\s+/);
      if (tag === 'v') points.push(args.slice(0, 3).map(Number));
      if (tag === 'f' || tag === 'l') {
        const ps = args.map((a) => {
          const i = Number(a.split('/')[0]);
          return points.at(i < 0 ? i : i - 1);
        });
        if (tag === 'f') ps.push(ps[0]);
        ps.slice(1).forEach((v, i) => edges.push([ps[i], v]));
      }
    }
    if (edges.length > 4096) throw RangeError('OBJ > 4096');
    return normalize(edges.length ? strokes(edges) : points);
  }
  if (ext !== 'svg') throw Error('SVG / CSV / JSON / OBJ');
  const out = [];
  // Only transfer path geometry to detached SVGPathElements. Never mount untrusted markup.
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  for (const path of doc.querySelectorAll('path[d]')) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    el.setAttribute('d', path.getAttribute('d'));
    const L = el.getTotalLength(),
      n = Math.min(4096, Math.ceil(L) + 1);
    for (let i = 0; i <= n; i++) {
      const p = el.getPointAtLength((i / n) * L);
      out.push([p.x, -p.y, 0, !i]);
    }
  }
  return normalize(out);
}
function textPath(text) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, 16 * text.length);
  canvas.height = 24;
  const ctx = canvas.getContext('2d');
  ctx.font = 'bold 22px monospace';
  ctx.fillText(text, 0, 18);
  const data = ctx.getImageData(0, 0, canvas.width, 24).data,
    edges = [];
  for (let y = 0; y < 24; y++) {
    let start = -1;
    for (let x = 0; x <= canvas.width; x++) {
      if (x < canvas.width && data[4 * (y * canvas.width + x) + 3] > 100) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        edges.push([
          [start, -y, 0],
          [x, -y, 0],
        ]);
        start = -1;
      }
    }
  }
  return normalize(strokes(edges));
}
function solid(shape) {
  const cube = Array.from({ length: 8 }, (_, i) => [1, 2, 4].map((n) => (i & n ? 1 : -1)));
  const vertices =
    shape === 'cube'
      ? cube
      : shape === 'tetra'
        ? [0, 3, 5, 6].map((i) => cube[i])
        : [
            [1, 0, 0],
            [-1, 0, 0],
            [0, 1, 0],
            [0, -1, 0],
            [0, 0, 1],
            [0, 0, -1],
          ];
  const edges = [];
  vertices.forEach((v, i) =>
    vertices.slice(i + 1).forEach((w) => {
      if (shape === 'tetra' || length(sub(v, w)) <= (shape === 'cube' ? 2 : 1.5)) edges.push([v, w]);
    }),
  );
  return strokes(edges);
}
function geometry(s) {
  const { path } = s;
  if (path === 'static') return [[0, 0, 0]];
  if (path === 'custom') return s.custom;
  if (path === 'text') return textPath(s.text);
  if (path === 'clock') {
    const now = new Date(),
      seconds = now.getSeconds() + now.getMilliseconds() / 1000,
      minutes = now.getMinutes() + seconds / 60;
    const hand = (a, r, z) => [r * Math.sin(a * tau), r * Math.cos(a * tau), z];
    return [
      ...Array.from({ length: 65 }, (_, i) => hand(i / 64, 1, 0)),
      [0, 0, 0, true],
      hand((now.getHours() + minutes / 60) / 12, 0.5, 0.1),
      [0, 0, 0, true],
      hand(minutes / 60, 0.8, 0.2),
      [0, 0, 0, true],
      hand(seconds / 60, 0.94, 0.3),
    ];
  }
  if (['cube', 'tetra', 'octa'].includes(path)) return solid(path);
  if (['square', 'star', 'star3', 'triangle', 'polygon'].includes(path)) {
    const n = { square: 4, star: 10, star3: 10, triangle: 3, polygon: s.sides ?? 6 }[path];
    return Array.from({ length: n }, (_, i) => {
      const a = (i * tau) / n + (path === 'square' ? Math.PI / 4 : 0),
        r = path.startsWith('star') && i % 2 ? 0.4 : 1;
      return [r * Math.sin(a), r * Math.cos(a), path === 'star3' ? (i % 2 ? -1 : 1) : 0];
    });
  }
  const f = path === 'equation' ? s.formula.map((e) => compileScalar(e, ['u'])) : [];
  return Array.from({ length: 1025 }, (_, i) => {
    const t = i / 1024,
      u = t * tau,
      x = Math.cos(u),
      y = Math.sin(u),
      z = Math.sin(2 * u);
    switch (path) {
      case 'equation':
        return f.map((fn) => fn({ u }));
      case 'line':
        return [x, 0, 0];
      case 'heart':
        return [y ** 3, (13 * x - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) / 16, 0];
      case 'eight':
        return [y, 0.5 * z, 0];
      case 'lissajous':
        return [Math.sin(3 * u), Math.cos(2 * u), 0];
      case 'spiral':
        return [t * Math.cos(4 * u), t * Math.sin(4 * u), 0];
      case 'rose':
        return [x * Math.cos(5 * u), y * Math.cos(5 * u), 0];
      case 'helix':
        return [Math.cos(3 * u), Math.sin(3 * u), 2 * t - 1];
      case 'ecg':
        return [
          2 * t - 1,
          0.18 * Math.exp(-((t - 0.26) ** 2) * 850) -
            0.2 * Math.exp(-((t - 0.42) ** 2) * 2200) +
            Math.exp(-((t - 0.46) ** 2) * 2000) -
            0.45 * Math.exp(-((t - 0.5) ** 2) * 2100) +
            0.3 * Math.exp(-((t - 0.72) ** 2) * 300),
          0.2 * z,
        ];
      case 'heart3':
        return [
          y ** 3,
          (13 * x - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u)) / 16,
          Math.sin(5 * u),
        ];
      case 'saturn':
        return t < 0.75
          ? [
              0.6 * Math.cos(16 * u) * Math.sin((u * 4) / 3),
              0.6 * Math.sin(16 * u) * Math.sin((u * 4) / 3),
              0.65 * Math.cos((u * 4) / 3),
            ]
          : [Math.cos(4 * u), Math.sin(4 * u), 0.3 * Math.cos(4 * u), i === 768];
      case 'concentric':
        return [(t < 0.5 ? 0.5 : 1) * Math.cos(2 * u), (t < 0.5 ? 0.5 : 1) * Math.sin(2 * u), 0, i === 512];
      case 'saddle':
        return [x, y, z];
      case 'sphere':
        return [Math.cos(12 * u) * y, Math.sin(12 * u) * y, x];
      case 'torus':
        return [(1 + 0.35 * Math.cos(12 * u)) * x, (1 + 0.35 * Math.cos(12 * u)) * y, Math.sin(12 * u)];
      case 'mobius':
        return [(1 + 0.4 * x) * Math.cos(2 * u), (1 + 0.4 * x) * Math.sin(2 * u), y];
      case 'dna':
        return [Math.cos(4 * u), Math.sin(4 * u) * (t < 0.5 ? 1 : -1), 1 - 4 * Math.abs(t - 0.5)];
      case 'butterfly':
        return [(y * (Math.exp(x) - 2 * Math.cos(4 * u))) / 4, (x * (Math.exp(x) - 2 * Math.cos(4 * u))) / 4, z];
      default:
        return [x, y, 0];
    }
  });
}
export function buildPath(s) {
  let points = geometry(s);
  if (s.extrude && ['custom', 'text'].includes(s.path)) {
    const side = (list, z) => list.map(([x, y, , jump]) => [x, y, z, jump]);
    const back = side(points, 1).reverse();
    back.forEach((q, i) => (q[3] = !!points[points.length - i]?.[3]));
    points = [...side(points, -1), ...back];
  }
  // Distribute distance in physical millimetres, not normalized model units.
  const scaled = points.map(([x, y, z, jump]) => [x * s.radius, y * s.radius * s.stretch, z * s.rise, jump]);
  // Keep all pen-up boundaries, even short strokes in a large glyph.
  const dynamic = s.mode === 'tweezers';
  const ps = dynamic && scaled.some((p) => p[3])
    ? scaled
    : resample(scaled, s.nodes, !s.hold, s.corner, dynamic ? 1 : s.jump);
  const result = ps.map(([x, y, z, jump], i) => {
    const t = (i * s.stepUs) / 1e6;
    let p = [x, y, z];
    if (s.lm)
      p = add(p, mul(s.axis, (s.jitter * (2 * modulation(s.lmWave, s.lmHz * t, s) - 1)) / (length(s.axis) || 1)));
    const amp = byte(s.level * amplitude(s, t));
    return {
      p,
      amp,
      rgb: jump && s.blank ? [0, 0, 0] : illumination(s, s.paint === 'flash' ? t : i / ps.length, amp, p[2]),
      jump,
    };
  });
  if (s.paint === 'speed' || s.paint === 'bend') {
    const velocity = result.map((q, i) => sub(q.p, result.at(i - 1).p));
    const values = velocity.map((v, i) => length(s.paint === 'bend' ? sub(v, velocity.at(i - 1)) : v));
    const peak = values.reduce((a, v) => Math.max(a, v), 0) || 1;
    result.forEach((n, i) => {
      if (!s.blank || !n.jump)
        n.rgb = illumination({ ...s, paint: 'hue' }, 0.72 * (1 - values[i] / peak), n.amp, n.p[2]);
    });
  }
  return result;
}
export function sample(path, s, t) {
  const n = path.length,
    period = Math.max(1, n - Number(s.hold)),
    a = (t * 1e6) / s.stepUs;
  const at = (i) => path[s.hold ? clamp(i, 0, n - 1) : ((i % n) + n) % n];
  const j = s.loops && a >= period * s.loops ? n - 1 : Math.floor(a % period);
  const u = s.interpolation === 0 || (s.loops && a >= period * s.loops) || (s.hold && j === n - 1) ? 0 : wrap(a);
  const [A, B, C, D] = [j - 1, j, j + 1, j + 2].map(at);
  const p = B.p.map((b, i) => {
    const a = A.p[i],
      c = C.p[i],
      d = D.p[i];
    return s.interpolation === 2
      ? b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))
      : mix(b, c, u);
  });
  const world = add(s.center, rotate(rotation(s.angles), p));
  return {
    t,
    p: s.mode === 'tweezers' ? trapPoint(world) : world,
    amp: byte(mix(B.amp, C.amp, u)),
    rgb: B.rgb.map((v, i) => byte(mix(v, C.rgb[i], u))),
  };
}
// Mirror the firmware tracking law in mm at display-frame time steps.
export function trackCenter(prev, target, dt, s) {
  if (!prev || !dt || dt > 0.25 || (!s.maxSpeed && !s.maxAccel)) return { p: target, v: [0, 0, 0] };
  const limit = (v, max) => (max && length(v) > max ? mul(v, max / length(v)) : v);
  const accel = s.maxAccel / 1000,
    dx = sub(target, prev.p);
  const step = limit(limit(dx, dt * Math.sqrt(2 * accel * length(dx))), (dt * s.maxSpeed) / 1000);
  const v = add(prev.v, limit(sub(mul(step, 1 / dt), prev.v), accel * dt));
  return { p: add(prev.p, mul(v, dt)), v };
}
export function keyframe(frames, s, t) {
  const a = (t * 1e6) / s.stepUs,
    n = frames.length,
    period = Math.max(n - Number(s.hold), 1);
  if (s.loops && a >= period * s.loops) return frames[n - 1];
  const i = Math.floor(a % period),
    u = s.interpolation ? wrap(a) : 0;
  return frames[i].map(([p, l], j) => {
    const [q, m] = frames[(i + 1) % n][j];
    const delta = ((q - p + 128) & 255) - 128;
    return [
      phase(p + Math.sign(delta) * Math.round(Math.abs(delta) * u)),
      s.engine === 'phaseSeq' ? 128 : byte(mix(l, m, u)),
    ];
  });
}
// Evaluate the actual stored phase interpolation instead of continuously
// refocusing between RAW/PHASE nodes (which produces a different field).
export function apertureAt(s, b, path, t, boards) {
  if (s.mode === 'raw' && b.frames.length) return keyframe(b.frames, s, t);
  const n = path.length,
    period = Math.max(1, n - Number(s.hold)),
    a = (t * 1e6) / s.stepUs;
  const end = s.loops && a >= period * s.loops;
  const j = end ? n - 1 : Math.floor(a % period);
  const frame = (i) => {
    const location = nodeLocation(s, path[i], i);
    return rawFrame(s, b, location, location.t, jointFocus(s, boards, location));
  };
  const current = frame(j);
  if (end || !s.interpolation || n === 1) return current;
  return keyframe([current, frame((j + 1) % n)], { ...s, hold: false, loops: 0, stepUs: 1e6 }, wrap(a));
}
function nodeLocation(s, n, i) {
  return { ...n, t: (i * s.stepUs) / 1e6, p: add(s.center, rotate(rotation(s.angles), n.p)) };
}
export const options = (s) => +s.calibrated + 2 * s.linear + 4;
export function compileSequence(s, b, path, liveBytes = 0, jointAt) {
  const a = pose(b),
    kind = { spaceSeq: 2, rawSeq: 0, phaseSeq: 1 }[s.engine];
  const kernel = kind === 2 ? targets(s, null, b, true) : [];
  const flags = options(s) + 8 * s.keep + 16 * s.hold;
  const stored = s.mode === 'raw' && b.frames.length && kind !== 2;
  if ((stored ? b.frames.length : path.length) * [168, 84, 16][kind] > b.profile.arena - liveBytes)
    throw RangeError('Arena: ' + (b.profile.arena - liveBytes) + ' B');
  const frames =
    kind === 2
      ? path.map((n) => ({
          ...n,
          p: rotate(a.inverse, n.p),
          rgb:
            b.independent && !(s.blank && n.jump)
              ? illumination({ ...s, color: b.color, paint: 'fixed' }, 0, n.amp, 0)
              : n.rgb,
        }))
      : stored
        ? b.frames
        : path.map((n, i) => {
            const location = nodeLocation(s, n, i);
            return rawFrame(s, b, location, location.t, jointAt?.(i, location));
          });
  return sequence(s, kind, kernel, frames, flags, b.profile.arena - liveBytes);
}

// A route is timed in world mm, independently of the PHASE slot clock. Round
// smooth joins with quadratic arcs; stop at sharp turns, stroke ends and seam.
export function dynamicRoute(s, path) {
  const speed = s.maxSpeed / 1000, accel = s.maxAccel / 1000;
  if (!(speed > 0 && accel > 0)) throw RangeError('v / a');
  const R = rotation(s.angles);
  const points = path.map((n) => trapPoint(add(s.center, rotate(R, n.p))));
  const edges = [];
  points.forEach((p, i) => {
    const j = (i + 1) % points.length, q = points[j], d = length(sub(q, p));
    if (d > 1e-6) edges.push({ p, q, d, dir: mul(sub(q, p), 1 / d), node: path[j], i });
  });
  const parts = [];
  const push = (edge, p, q, d, limit, control = null) => {
    if (d > 1e-8) parts.push({ edge, p, q, d, limit, control });
  };
  let start = points[0], cut = 0;
  edges.forEach((edge, i) => {
    const next = edges[i + 1], bend = next ? length(sub(next.dir, edge.dir)) : 2;
    const r = next && bend < 0.65 && !edge.node.jump && !next.node.jump ? Math.min(edge.d, next.d) / 2 : 0;
    const end = sub(edge.q, mul(edge.dir, r));
    push(edge, start, end, edge.d - cut - r, speed);
    if (r) {
      start = add(edge.q, mul(next.dir, r));
      // |dp/ds| <= 1, |d²p/ds²| = bend/(2r). Reserve half of a for curvature.
      push(edge, end, start, 2 * r, Math.min(speed, Math.sqrt(accel * r / bend)), edge.q);
    } else {
      parts.at(-1).stop = true;
      start = edge.q;
    }
    cut = r;
  });
  if (!parts.length) return null;
  const a = accel / 2;
  let v = 0;
  for (const part of parts) {
    part.v0 = Math.min(v, part.limit);
    v = part.stop ? 0 : Math.min(part.limit, Math.sqrt(part.v0 ** 2 + 2 * a * part.d));
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i];
    part.v1 = part.stop ? 0 : Math.min(v, part.limit);
    v = part.v0 = Math.min(part.v0, Math.sqrt(part.v1 ** 2 + 2 * a * part.d));
  }
  let duration = 0;
  for (const part of parts) {
    const { d, v0, v1, limit } = part;
    const peak = Math.min(limit, Math.sqrt(a * d + (v0 ** 2 + v1 ** 2) / 2));
    const up = (peak - v0) / a, down = (peak - v1) / a;
    const cruise = Math.max(0, (d - ((v0 + peak) * up + (v1 + peak) * down) / 2) / peak);
    Object.assign(part, { peak, up, down, start: duration });
    duration += up + cruise + down;
    part.end = duration;
  }
  const at = (time) => {
    const t = time % duration;
    let lo = 0, hi = parts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (parts[mid].end <= t) lo = mid + 1;
      else hi = mid;
    }
    const { edge, p, q, control, d, v0, v1, start, end, up, down, peak } = parts[lo];
    const x = t - start, y = end - t;
    const u = clamp((x < up ? x * (v0 + a * x / 2) : y < down ? d - y * (v1 + a * y / 2)
      : peak * x - a * up ** 2 / 2) / d, 0, 1);
    const pos = control ? add(add(mul(p, (1 - u) ** 2), mul(q, u * u)), mul(control, 2 * u * (1 - u)))
      : add(p, mul(sub(q, p), u));
    const jump = !!edge.node.jump;
    const rgb = jump ? [0, 0, 0] : s.paint === 'flash' ? illumination(s, time, 128, pos[2]) : edge.node.rgb;
    return { p: trapPoint(pos), rgb, jump, index: edge.i + u };
  };
  return { at, duration, points, hasJumps: path.some((n) => n.jump) };
}

export function leadIn(from, to, s) {
  const delta = sub(to, from), d = length(delta);
  const duration = Math.PI * Math.max(d * 500 / s.maxSpeed, Math.sqrt(d * 500 / s.maxAccel));
  return { duration, at: (t) => t >= duration ? to : add(from, mul(delta, (1 - Math.cos(Math.PI * t / duration)) / 2)) };
}

export function microSequence(b, hz, frames, liveBytes = 0, keep = true) {
  if (![500, 800, 1000].includes(hz)) throw RangeError('TDM Hz');
  return sequence({ interpolation: 0, loops: 0, hz, stepUs: 1e6 / hz }, 1, [], frames,
    keep ? 9 : 1, b.profile.arena - liveBytes);
}

export function compileDynamicSequence(s, b, route, liveBytes = b.liveBytes || 0) {
  // PHASE cannot encode RGB or blank strokes. Never discard light painting.
  if (!route || s.paint !== 'fixed' || s.path === 'clock' || route.hasJumps) return null;
  const mode = trapMode(s.trap, route.points[0]);
  if (route.points.some((p) => trapMode(s.trap, p) !== mode)) return null;
  const K = mode === 'vortexBottle' ? 4 : 2;
  const count = K * Math.ceil(route.duration * s.hz / K);
  if (count > 780 || count * 84 + Math.max(liveBytes, 4 * 84) > b.profile.arena) return null;
  const frames = Array.from({ length: count }, (_, n) =>
    dynamicTrapFrames(mode, b, route.at(n * route.duration / count).p)[n % K]);
  // A K→N KEEP_PHASE remap could start halfway around the curve. Only the
  // full-loop upload starts at segment zero; it still replaces live without STOP.
  return { image: microSequence(b, s.hz, frames, liveBytes, false), period: count / s.hz };
}

// One clock for simulation and acknowledged host moves. Never integrate time
// spent waiting for a stalled tab as a single large position step.
export class TrapMotion {
  constructor(s) {
    this.s = s;
    this.p = trapPoint(s.center);
    this.v = [0, 0, 0];
    this.hover();
  }
  hover() {
    this.route = this.lead = this.nextLoop = null;
    this.elapsed = 0;
    this.node = null;
  }
  follow(route) {
    this.hover();
    this.route = route;
  }
  get location() {
    return { amp: 128, rgb: illumination(this.s, 0, 128, 0), ...this.node, p: this.p };
  }
  advance(dt) {
    const { p, s, route, v } = this;
    dt = Math.min(dt, 1 / 60);
    if (!(dt > 0)) return;
    const dv = s.maxAccel * dt / 1000;
    if (route && !this.lead && length(v) <= dv) {
      this.lead = leadIn(p, route.points[0], s);
      this.v = [0, 0, 0];
      return;
    }
    if (this.lead) {
      this.elapsed += dt;
      if (this.elapsed < this.lead.duration) this.p = this.lead.at(this.elapsed);
      else {
        if (!this.node) this.elapsed = this.lead.duration;
        // Dynamic clock hands change only at the closed, zero-speed seam.
        if (this.nextLoop && this.elapsed >= this.lead.duration + route.duration) {
          this.route = this.nextLoop;
          this.nextLoop = null;
          this.elapsed = this.lead.duration;
        }
        this.node = this.route.at(this.elapsed - this.lead.duration);
        this.p = this.node.p;
      }
      this.v = mul(sub(this.p, p), 1 / dt);
      return;
    }
    // Brake before starting a new route. For dragging, budget the next
    // displacement as well as stopping distance at the new velocity.
    const target = route ? p : trapPoint(s.center);
    const delta = sub(target, p), d = length(delta);
    const speed = Math.min(d / dt, s.maxSpeed / 1000, Math.sqrt(2 * s.maxAccel / 1000 * d + dv ** 2 / 4) - dv / 2);
    const change = sub(mul(delta, speed / (d || 1)), v);
    this.v = add(v, mul(change, dv / Math.max(dv, length(change))));
    this.p = trapPoint(add(p, mul(this.v, dt)));
    if (d < 1e-5 && length(this.v) < dv) {
      this.p = target;
      this.v = [0, 0, 0];
    }
  }
}
