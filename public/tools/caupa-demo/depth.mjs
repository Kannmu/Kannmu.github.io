import { centerMic, dot, length, microphones, mul, phase, physical, sub, tau, wavelength } from './field.mjs';
import { locate } from './signal.mjs';

const receivers = microphones.map(([x, y]) => mul([x, y, -7], 0.001));
export const depthLimits = (s) => s.isolate
  ? [Math.max(s.near, (s.layerMm - 5 * s.thickness) / 1000), Math.min(s.far, (s.layerMm + 5 * s.thickness) / 1000)]
  : [s.near, s.far];
export const apertureRadius = (rings) => 0.082 * (rings === 6 ? 3 : rings);

// Hexagonal sampling in direction cosines. The dense pass starts with the
// same 37 directions; additional shots don't increase the physical aperture.
function directions(rings) {
  const pitch = apertureRadius(rings) / rings;
  const rays = [], fill = [];
  for (let j = -rings; j <= rings; j++) {
    for (let i = -rings; i <= rings; i++) {
      if (Math.abs(i + j) > rings) continue;
      const u = pitch * (i + j / 2), v = pitch * j * Math.sqrt(0.75);
      const target = rings === 6 && ((i | j) & 1) ? fill : rays;
      target.push([u, v, Math.sqrt(1 - u * u - v * v)]);
    }
  }
  const outward = (a, b) => b[2] - a[2];
  return rays.sort(outward).concat(fill.sort(outward));
}

export function depthPlan(s, b) {
  const { near, far, rings, depthLevel, refine, subtract } = s;
  if (!(near >= 0.1 && far <= 10 && far >= near + 0.2 - 1e-9 && b.speed >= 200 && b.speed <= 500))
    throw RangeError('0.1–10 m / Δ ≥ 0.2 m / 200–500 m/s');
  const count = 64, metres = wavelength(b.speed) / 2000;
  // Reserve two gates for the edges. RAW is clocked at 10 kHz:
  // burst lengths must be whole 100 µs steps, not arbitrary 25 µs ticks.
  const width = Math.ceil((far - near) / ((count - 2) * metres));
  const pulse = far <= 1.2 ? 4 : width <= 2 ? 8 : width <= 9 ? 12 : 20;
  const lag = pulse / 2 + 95 / 25;
  const start = Math.max(0, Math.round(near / metres + lag - 1.5 * width));
  const gates = {
    start, step: width, width, count, pulse,
    continuous: false, wait: false, baseband: false, calibrated: true, linear: false,
  };
  const tx = b.profile.coordinates.map(([x, y, z]) => [x * 1e-6, y * 1e-6, z * 1e-6 - 0.007]);
  const focus = Math.sqrt(near * far), k = Math.PI / metres;
  const rays = directions(rings).map((dir) => {
    const p = mul(dir, focus);
    // SEQ_PLAY already applies trims, sync and master. Model the resulting
    // acoustic amplitude, but send only the desired geometric delay.
    const frame = tx.map((c) => [phase((focus - length(sub(p, c))) * k * 256 / tau + b.bias), depthLevel]);
    return { dir, frame, points: [] };
  });
  const gain = physical(rays[0].frame, b, { ...gates, engine: 'rawSeq' })
    .map(([, level]) => Math.sin(level * Math.PI / 256));
  const radius = apertureRadius(rings), pitch = radius / Math.ceil(radius / 0.0075);
  return {
    near, far, gates, rays, metres, lag, shots: 0, refine, background: subtract ? rays.length * 3 : 0,
    tx, gain, k, receivers, radius, pitch, points: [],
  };
}

// Reference capture precedes any magnitude operation. Never adapt the
// reference towards a hand that has stopped moving in front of the array.
export function difference(plan, ray, rows) {
  if (!plan.background) return rows;
  // The first sweep has a different reverberation history. Discard it, then
  // average two empty shots per direction and keep their local variance.
  if (plan.shots < plan.rays.length) return null;
  if (plan.shots < plan.background) {
    if (ray.empty) {
      ray.variance = rows.map((row, i) => receivers.map((_, ch) =>
        ((row[ch] - ray.empty[i][ch]) ** 2 + (row[ch + 4] - ray.empty[i][ch + 4]) ** 2) / 2));
      ray.empty = rows.map((row, i) => row.map((v, j) => (v + ray.empty[i][j]) / 2));
      // Pool the variance across directions. Two references alone can
      // seriously underestimate the residual of the transducer ring-down.
      if (plan.shots + 1 === plan.background)
        plan.variance = rows.map((_, i) => receivers.map((_, ch) =>
          1.5 * median(plan.rays.map((r) => r.variance[i][ch]))));
    } else ray.empty = rows;
    return null;
  }
  return rows.map((row, i) => row.map((v, j) => v - ray.empty[i][j]));
}

const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];

// The 50 mm baselines span several wavelengths. Resolve carrier wraps only
// within the illuminated main lobe, using simultaneous channels of one shot.
function refineRay(plan, row, ratios, point) {
  if (ratios[centerMic] < 10) return point;
  const phaseAt = (ch) => Math.atan2(row[ch + 4], row[ch]);
  const ref = phaseAt(centerMic), range = length(point), d = length(sub(point, receivers[centerMic]));
  const paths = receivers.map((r, ch) => {
    if (ratios[ch] < 10) return NaN;
    const delta = length(sub(point, r)) - d;
    const cycles = (phaseAt(ch) - ref) / tau;
    const lambda = 2 * plan.metres;
    return 1000 * (range + d + lambda * (cycles + Math.round(delta / lambda - cycles)));
  });
  const fit = locate(paths);
  if (!fit) return point;
  const xyz = mul(fit, 0.001);
  return length(sub(xyz, point)) < range * plan.metres / 0.09 ? xyz : point;
}

// For motion use only one shot: no assumption about inter-shot carrier phase.
export function echoes(plan, ray, { rows, origin }) {
  const { near, far, metres, lag, gates: { start, width, pulse } } = plan;
  const power = rows.map((row) => row.slice(0, 4).map((i, ch) => i * i + row[ch + 4] ** 2));
  const floor = receivers.map((_, ch) => Math.max(width, median(power.map((p) => p[ch]))));
  const ratios = power.map((p, i) => p.map((v, ch) =>
    v / Math.max(floor[ch], plan.variance?.[i][ch] ?? 0, ray.variance?.[i][ch] ?? 0)));
  const scores = ratios.map((r) => [...r].sort((a, b) => b - a)[1]);
  const bins = Math.max(1, Math.floor(pulse / (2 * width)));
  const peaks = [];
  for (const [i, score] of scores.entries()) {
    if (score < 5 || score < scores[i - 1] || score <= scores[i + 1]) continue;
    // With measured path L and mic r, solve L = R + |R·dir − r| for R.
    let sum = 0, count = 0;
    for (const [ch, r] of receivers.entries()) {
      if (ratios[i][ch] < score) continue;
      let total = 0, moment = 0;
      for (let j = Math.max(0, i - bins); j < rows.length && j <= i + bins; j++) {
        const weight = Math.max(0, ratios[j][ch] - 1);
        total += weight;
        moment += (start + (j + 0.5) * width) * weight;
      }
      const path = 2 * (moment / total - lag) * metres;
      sum += (path * path - dot(r, r)) / (2 * (path - dot(ray.dir, r)));
      count++;
    }
    const axial = sum / count;
    let xyz = mul(ray.dir, axial);
    if (axial < 1.2) {
      // The mean outgoing path is longer than the centre ray at short range.
      let excess = 0, weight = 0;
      for (const [j, c] of plan.tx.entries()) {
        excess += plan.gain[j] * (length(sub(xyz, c)) - axial);
        weight += plan.gain[j];
      }
      xyz = mul(ray.dir, axial - excess / (2 * weight));
    }
    if (score >= 10) xyz = refineRay(plan, rows[i], ratios[i], xyz);
    const range = length(xyz);
    if (range >= near && range <= far)
      peaks.push({ range, xyz, db: 10 * Math.log10(score), origin });
  }
  const points = [];
  for (const p of peaks.sort((a, b) => b.db - a.db)) {
    if (points.every((q) => Math.abs(q.range - p.range) >= pulse * metres)) points.push(p);
    if (points.length === 4) break;
  }
  return points;
}
