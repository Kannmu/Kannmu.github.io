import { dot, microphones, mul, phase, planePhase, tau, wavelength } from './field.mjs';

const receivers = microphones.map(([x, y]) => mul([x, y, -7], 0.001));

// Hexagonal sampling in direction cosines, starting on the board normal.
// 0.077 is about one half-power beamwidth for the 90 mm aperture in air.
export const apertureRadius = (rings) => 0.077 * Math.min(3, rings);
export function directions(rings) {
  const pitch = apertureRadius(rings) / rings;
  const rays = [], fill = [];
  for (let j = -rings; j <= rings; j++) {
    for (let i = -rings; i <= rings; i++) {
      if (Math.abs(i + j) > rings) continue;
      const u = pitch * (i + j / 2), v = pitch * j * Math.sqrt(0.75);
      // The dense pass starts with exactly the normal 37-ray preview.
      const target = rings === 6 && ((i | j) & 1) ? fill : rays;
      target.push([u, v, Math.sqrt(1 - u * u - v * v)]);
    }
  }
  const outward = (a, b) => b[2] - a[2];
  return rays.sort(outward).concat(fill.sort(outward));
}

// All 64 contiguous I/Q gates are relative to the FPGA aperture switch, not
// the USB ACK. Approximate the burst centre using the bench t50 lag (95 µs).
export function depthPlan(s, b) {
  const { near, far, rings, depthLevel, refine } = s;
  if (!(near >= 0.5 && far <= 10 && far >= near + 1 - 1e-9 && b.speed >= 200 && b.speed <= 500))
    throw RangeError('0.5–10 m / Δ ≥ 1 m / 200–500 m/s');
  const count = 64, metres = wavelength(b.speed) / 2000;
  const width = Math.ceil((far - near) / ((count - 1) * metres));
  const pulse = width < 10 ? 12 : 20;
  const lag = pulse / 2 + 95 / 25;
  const start = Math.round(near / metres + lag - width / 2);
  const gates = {
    start, step: width, width, count, pulse,
    continuous: false, wait: false, baseband: false, calibrated: true, linear: false,
  };
  const shift = refine ? Math.floor(width / 2) : 0;
  const coords = b.profile.coordinates.map((p) => mul(p, 0.001)), k = tau / wavelength(b.speed);
  const rays = directions(rings).map((dir) => ({
    dir, points: [], profiles: [],
    frame: coords.map(([x, y, z]) => [phase(planePhase(dir, x, y, z, k) + b.bias), depthLevel]),
  }));
  return { near, far, gates, shift, rays, metres, lag, shots: 0 };
}

// Use the second strongest ratio, so one loud channel cannot make a point.
const vote = (ratios) => [...ratios].sort((a, b) => b - a)[1];

// Alternate gate origins without extra shots. Average repeated contrasts in
// dB rather than summing complex samples across seconds of carrier drift.
export function echoes(plan, ray, { rows, origin, config: { start } }) {
  const { near, far, metres, lag, shift, gates: { width, pulse } } = plan;
  const { dir, profiles } = ray;
  const slot = Number(shift && start !== plan.gates.start);
  const last = shift && profiles[slot];
  const power = rows.map((row) => row.slice(0, 4).map((i, ch) => i * i + row[ch + 4] ** 2));
  const floor = [0, 1, 2, 3].map((ch) =>
    Math.max(width, power.map((p) => p[ch]).sort((a, b) => a - b)[rows.length >> 1]),
  );
  const shot = power.map((p, i) => {
    const raw = p.map((v, ch) => v / floor[ch]);
    const ratios = last ? raw.map((v, ch) => Math.sqrt(v * last[i].raw[ch])) : raw;
    return { t: start + (i + 0.5) * width, raw, ratios, score: vote(ratios), origin, slot };
  });
  profiles[slot] = shot;
  const profile = profiles[1 - slot] ? profiles[0].flatMap((p, i) => [p, profiles[1][i]]) : shot;
  const radius = Math.max(pulse / 2, width);
  const bins = Math.ceil(radius / width) * (profile === shot ? 1 : 2);
  const current = (p) => p?.slot === slot && vote(p.raw) >= 5;
  const peaks = [];
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i - 1], p = profile[i], c = profile[i + 1];
    if (p.score < 5 || p.score < a?.score || p.score <= c?.score) continue;
    if (!current(p) && !current(a) && !current(c)) continue;
    // Integrate the echo lobe separately for each supporting mic. With
    // measured path L and mic r, solve L = R + |R·dir − r| for range R.
    let sum = 0, count = 0;
    for (const [ch, r] of receivers.entries()) {
      if (p.ratios[ch] < p.score) continue;
      let total = 0, moment = 0;
      for (let j = Math.max(0, i - bins); j < profile.length && j <= i + bins; j++) {
        const q = profile[j];
        if (Math.abs(q.t - p.t) > radius) continue;
        const weight = Math.max(0, q.ratios[ch] - 1);
        total += weight;
        moment += q.t * weight;
      }
      const path = 2 * (moment / total - lag) * metres;
      sum += (path * path - dot(r, r)) / (2 * (path - dot(dir, r)));
      count++;
    }
    const range = sum / count;
    if (range < near || range > far) continue;
    peaks.push({ range, xyz: mul(dir, range), db: 10 * Math.log10(p.score), origin: p.origin });
  }
  const points = [];
  for (const p of peaks.sort((a, b) => b.db - a.db)) {
    if (points.every((q) => Math.abs(q.range - p.range) >= pulse * metres)) points.push(p);
    if (points.length === 4) break;
  }
  return points;
}
