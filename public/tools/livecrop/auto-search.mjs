import {SIDE} from './engine.mjs';
import {FULL_QUAD, outputSize, quadHomography, validQuad} from './quad.mjs';

const COMMON_RATIOS = [1, 4 / 3, 3 / 2, 16 / 9, 4 / 5, 2 / 3, 9 / 16];
const POSITIONS = [0, .5, 1];
const ROLL = Math.PI / 180;
const SHAPES = [
  [-5.5], [5.5],
  [0, -.14], [0, .14], [0, 0, -.14], [0, 0, .14],
  [0, 0, 0, -.14, .10], [0, 0, 0, .14, -.10],
];
const EXTRA_SHAPES = [
  [-10], [10], [-3, -.12, .10], [3, .12, -.10],
  [3, -.12, -.10], [-3, .12, .10],
];
const clamp = n => Math.max(0, Math.min(1, n));

function checkInput(pixels, width, height) {
  if (!(pixels instanceof Uint8Array || pixels instanceof Uint8ClampedArray) || pixels.length !== 4 * SIDE ** 2) {
    throw new TypeError(`expected ${SIDE} x ${SIDE} RGBA bytes`);
  }
  if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) throw new RangeError('invalid image dimensions');
}

// Scale the entire frame to fit, rather than clipping individual rotated corners.
function frame(aspect, ratio, scale, px, py, roll = 0, kx = 0, ky = 0, sx = 0, sy = 0) {
  const w = Math.min(1, ratio / aspect) * scale, h = Math.min(1, aspect / ratio) * scale;
  const cs = Math.cos(roll * ROLL), sn = Math.sin(roll * ROLL), q = [];
  for (let i = 0; i < 8; i += 2) {
    const u = 2 * FULL_QUAD[i] - 1, v = 2 * FULL_QUAD[i + 1] - 1;
    const x = w / 2 * (u * (1 + kx * v) + sx * v);
    const y = h / 2 * (v * (1 + ky * u) + sy * u);
    q.push(cs * x - sn * y / aspect, sn * x * aspect + cs * y);
  }
  const [l, t, r, b] = bounds(q), fit = Math.min(1, 1 / (r - l), 1 / (b - t));
  const x = px * (1 - (r - l) * fit) - l * fit, y = py * (1 - (b - t) * fit) - t * fit;
  for (let i = 0; i < 8; i += 2) {
    q[i] = clamp(x + q[i] * fit);
    q[i + 1] = clamp(y + q[i + 1] * fit);
  }
  return q;
}

function bounds(q) {
  return [Math.min(q[0], q[2], q[4], q[6]), Math.min(q[1], q[3], q[5], q[7]),
    Math.max(q[0], q[2], q[4], q[6]), Math.max(q[1], q[3], q[5], q[7])];
}

// Work in physical pixels for angle/ratio checks. These are feasibility bounds,
// not ranking terms: avoid slivers, large stretches, and quarter-turns.
function physicalRatio(q, width, height) {
  let area2 = 0;
  const xs = [], ys = [], lengths = [];
  for (let i = 0; i < 8; i += 2) {
    const j = (i + 2) % 8;
    area2 += q[i] * q[j + 1] - q[j] * q[i + 1];
    const x = (q[j] - q[i]) * width, y = (q[j + 1] - q[i + 1]) * height;
    xs.push(x); ys.push(y); lengths.push(Math.hypot(x, y));
  }
  if (area2 < .34) return 0;
  const dx = xs[0] - xs[2], dy = ys[1] - ys[3];
  if (dx <= 0 || dy <= 0 || Math.abs(ys[0] - ys[2]) > .57 * dx || Math.abs(xs[1] - xs[3]) > .57 * dy) return 0;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    if (Math.abs(xs[i] * xs[j] + ys[i] * ys[j]) > .62 * lengths[i] * lengths[j]) return 0;
  }
  return Math.max(lengths[0], lengths[2]) / Math.max(lengths[1], lengths[3]);
}

function opaqueRGBSource(pixels) {
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] === 255) continue;
    const result = new Uint8ClampedArray(pixels);
    for (let j = i; j < pixels.length; j += 4) {
      const a = pixels[j] / 255;
      for (let c = 1; c <= 3; c++) result[j - c] = 255 + (pixels[j - c] - 255) * a;
    }
    return result;
  }
  return pixels;
}

// One bilinear inverse projection into a reused square RGB buffer per candidate.
// The critic receives the physical output aspect separately from this tensor.
function render(pixels, m, rgb, side) {
  const step = 1 / side, u = .5 * step, limit = SIDE - 1;
  const dx = SIDE * m[0] * step, dy = SIDE * m[3] * step, dz = m[6] * step;
  let i = 0;
  for (let y = 0; y < side; y++) {
    const v = (y + .5) * step;
    let x0 = SIDE * (m[0] * u + m[1] * v + m[2]);
    let y0 = SIDE * (m[3] * u + m[4] * v + m[5]);
    let z = m[6] * u + m[7] * v + 1;
    for (let x = 0; x < side; x++, x0 += dx, y0 += dy, z += dz) {
      const inv = 1 / z;
      const px = Math.min(limit, Math.max(0, x0 * inv - .5));
      const py = Math.min(limit, Math.max(0, y0 * inv - .5));
      const ix = px | 0, iy = py | 0, fx = px - ix, fy = py - iy;
      const a = (iy * SIDE + ix) * 4;
      const b = a + (ix < limit ? 4 : 0), c = a + (iy < limit ? 4 * SIDE : 0), d = c + b - a;
      const wa = (1 - fx) * (1 - fy), wb = fx * (1 - fy), wc = (1 - fx) * fy, wd = fx * fy;
      rgb[i++] = (pixels[a] * wa + pixels[b] * wb + pixels[c] * wc + pixels[d] * wd + .5) | 0;
      rgb[i++] = (pixels[a + 1] * wa + pixels[b + 1] * wb + pixels[c + 1] * wc + pixels[d + 1] * wd + .5) | 0;
      rgb[i++] = (pixels[a + 2] * wa + pixels[b + 2] * wb + pixels[c + 2] * wc + pixels[d + 2] * wd + .5) | 0;
    }
  }
}

function fingerprintSampler(side) {
  const grid = 5, picks = Array.from({length: 2 * grid}, (_, i) => Math.floor((i + .5) * side / (2 * grid)));
  return rgb => {
    const result = new Uint8Array(grid * grid * 3);
    let i = 0;
    for (let y = 0; y < picks.length; y += 2) {
      for (let x = 0; x < picks.length; x += 2) {
        const a = 3 * (picks[y] * side + picks[x]), b = 3 * (picks[y] * side + picks[x + 1]);
        const c = 3 * (picks[y + 1] * side + picks[x]), d = 3 * (picks[y + 1] * side + picks[x + 1]);
        for (let k = 0; k < 3; k++) result[i++] = (rgb[a + k] + rgb[b + k] + rgb[c + k] + rgb[d + k] + 2) >> 2;
      }
    }
    return result;
  };
}

function nearGeometry(a, b, distance, ratioDistance) {
  if (Math.abs(a.logRatio - b.logRatio) >= ratioDistance) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += (a.quad[i] - b.quad[i]) ** 2;
  return sum < 8 * distance ** 2;
}

function similar(a, b) {
  if (nearGeometry(a, b, .052, .11)) return true;
  let sum = 0;
  for (let i = 0; i < a.view.length; i++) sum += Math.abs(a.view[i] - b.view[i]);
  const avg = sum / a.view.length;
  return avg < 2 || (avg < 4 && Math.abs(a.logRatio - b.logRatio) < .11);
}

function around(q, aspect, roll = 0, scale = 1) {
  const cx = (q[0] + q[2] + q[4] + q[6]) / 4, cy = (q[1] + q[3] + q[5] + q[7]) / 4;
  const cs = scale * Math.cos(roll * ROLL), sn = scale * Math.sin(roll * ROLL), offsets = [];
  let fit = 1;
  for (let i = 0; i < 8; i += 2) {
    const x = q[i] - cx, y = q[i + 1] - cy;
    const a = cs * x - sn * y / aspect, b = sn * x * aspect + cs * y;
    if (a) fit = Math.min(fit, (a > 0 ? 1 - cx : -cx) / a);
    if (b) fit = Math.min(fit, (b > 0 ? 1 - cy : -cy) / b);
    offsets.push(a, b);
  }
  return offsets.map((n, i) => clamp((i % 2 ? cy : cx) + n * fit));
}

const byScore = (a, b) => b.score - a.score;
const better = (a, b) => b && b.score > a.score ? b : a;

// Bounded, deterministic coarse-to-fine search, not a global optimizer. Pixel
// evidence is limited to the 96px proxy; no large orientation changes are inferred.
// The synchronous injected scorer borrows RGB (it must neither mutate nor retain it).
export function search(pixels, width, height, {score, viewSide, seeds = []} = {}) {
  checkInput(pixels, width, height);
  if (typeof score !== 'function') throw new TypeError('expected a composition scorer');
  if (!Number.isSafeInteger(viewSide) || viewSide < 1 || viewSide > SIDE) throw new RangeError('invalid critic view size');
  const aspect = width / height, rgba = opaqueRGBSource(pixels), rgb = new Uint8Array(3 * viewSide ** 2);
  const fingerprint = fingerprintSampler(viewSide), seen = new Map(), scored = [];
  let count = 0;
  function add(q) {
    if (!validQuad(q)) return null;
    const ratio = physicalRatio(q, width, height);
    if (!(ratio > 0) || !Number.isFinite(ratio)) return null;
    const key = q.map(n => Math.round(n * 10000)).join(':');
    if (seen.has(key)) return seen.get(key);
    const m = quadHomography(q);
    const den = [1, 1 + m[6], 1 + m[7], 1 + m[6] + m[7]];
    if (!m.every(Number.isFinite) || Math.min(...den) < .5 * Math.max(...den)) return null;
    render(rgba, m, rgb, viewSide);
    const value = score(rgb, ratio);
    count++;
    const item = Number.isFinite(value) ? {quad:q, ratio, logRatio:Math.log(ratio), score:value, view:fingerprint(rgb)} : null;
    seen.set(key, item);
    if (item) scored.push(item);
    return item;
  }

  add(Array.from(FULL_QUAD));
  const ratios = [aspect, ...COMMON_RATIOS.filter(ratio => Math.abs(Math.log(ratio / aspect)) > .045)];
  for (const ratio of ratios) {
    add(frame(aspect, ratio, 1, .5, .5));
    for (const [x, y] of [[.5, .5], [0, .5], [1, .5], [.5, 0], [.5, 1]]) add(frame(aspect, ratio, .86, x, y));
    for (const x of POSITIONS) for (const y of POSITIONS) add(frame(aspect, ratio, .70, x, y));
    for (const shape of SHAPES) add(frame(aspect, ratio, .88, .5, .5, ...shape));
  }
  for (const shape of EXTRA_SHAPES) add(frame(aspect, aspect, .88, .5, .5, ...shape));
  for (const q of seeds) if (validQuad(q)) add(Array.from(q));
  if (!scored.length) throw Error('no finite critic scores');

  // Refine up to four geometry-distinct starts, regardless of proposal family.
  // Coordinate ascent can combine independent moves at all four corners.
  const starts = [];
  for (const item of scored.sort(byScore)) {
    if (starts.every(other => !nearGeometry(item, other, .095, .17))) starts.push(item);
    if (starts.length === 4) break;
  }
  for (let best of starts) {
    for (const [step, roll] of [[.063, 3], [.031, 1.35]]) {
      const [l, t, r, b] = bounds(best.quad), dx = (r - l) * step, dy = (b - t) * step;
      const base = best.quad;
      for (const direction of [-1, 1]) {
        best = better(best, add(base.map((n, i) => i % 2 ? n : n + direction * dx)));
        best = better(best, add(base.map((n, i) => i % 2 ? n + direction * dy : n)));
        best = better(best, add(around(base, aspect, direction * roll)));
        best = better(best, add(around(base, aspect, 0, 1 + direction * step)));
      }
      for (let i = 0; i < 8; i++) {
        const a = best.quad.slice(), b = best.quad.slice(), d = i % 2 ? dy : dx;
        a[i] = clamp(a[i] - d);
        b[i] = clamp(b[i] + d);
        best = better(better(best, add(a)), add(b));
      }
    }
  }

  // No family quotas: scan score order and skip near-identical rendered views.
  const selected = [];
  for (const item of scored.sort(byScore)) {
    if (selected.every(other => !similar(item, other))) selected.push(item);
    if (selected.length === 3) break;
  }
  return {choices:selected.map(({quad, ratio, score}) => ({quad, ratio, ...outputSize(quad, width, height, ratio), score})),
    candidates:count};
}

export async function suggestAuto(pixels, width, height) {
  checkInput(pixels, width, height);
  // Neither legacy ranker is loaded. A missing critic is an error, not a
  // geometry-ranked fallback pretending to be a model result.
  const {loadCritic, scoreView, VIEW_SIDE} = await import('./auto-critic.mjs');
  const model = await loadCritic();
  return {...search(pixels, width, height, {viewSide:VIEW_SIDE, score:(rgb, ratio) => scoreView(model, rgb, ratio)}), backend:'cpu'};
}
