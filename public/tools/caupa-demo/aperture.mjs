// Independent module worker. Coded multistatic imaging, in metres. The
// steering vector factors into a complex TX code response and a receive
// manifold. Cache both, not a voxel × TX × RX matrix for every range.
const buffer = (n) => new Float32Array(n);
const power = (x, y) => x * x + y * y;
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const direction = (u, v) => [u, v, Math.sqrt(1 - u * u - v * v)];
function excess([x, y, z], dir, r) {
  return Math.sqrt(power(dir[0] * r - x, dir[1] * r - y) + (dir[2] * r - z) ** 2) - r;
}

// Each receiver gets its own noise estimate. A missing, stuck, clipped or
// high-variance input must not set the detection floor for the other inputs.
function observe(rows, { count, width, carrier }) {
  const limit = Math.ceil(4e6 * width / carrier);
  const energy = [], noise = [], channels = [];
  for (let ch = 0; ch < 4; ch++) {
    const levels = [], gates = buffer(count), largest = buffer(count);
    let clipped = false;
    for (const shot of rows) {
      for (let t = 0; t < count; t++) {
        const q = shot[t], p = power(q[ch], q[ch + 4]);
        if (Math.max(Math.abs(q[ch]), Math.abs(q[ch + 4])) >= limit) clipped = true;
        levels.push(p);
        largest[t] = Math.max(largest[t], p);
        gates[t] += p / rows.length;
      }
    }
    // Lower quartile of complex Gaussian noise (exponential power).
    levels.sort((a, b) => a - b);
    const floor = Math.max(width, levels[levels.length >> 2] / -Math.log(0.75));
    energy.push(gates);
    noise.push(floor);
    // A single corrupted code must not promote a quiet input. Remove
    // the largest sample for this health check only, not for reconstruction.
    if (!clipped && gates.some((e, t) => e * rows.length - largest[t] > 3 * floor * (rows.length - 1)))
      channels.push(ch);
  }
  return { energy, noise, channels };
}

// Unknown radial motion produces a common phase ramp across codes, not
// between simultaneous receivers. Use actual (wrapping) FPGA timestamps;
// camera cadence is irregular, so a uniformly sampled Doppler FFT is wrong.
function motion(origins, origin, metres) {
  if (!origins) return [];
  const age = origins.map((t) => ((origin - t) >>> 0) / 1e6);
  const duration = Math.max(...age);
  if (!duration || duration > 0.65) return [];
  const bank = [], n = Math.min(64, Math.ceil(0.22 * 3 * duration / metres));
  for (let i = -n; i <= n; i++) {
    if (!i) continue;
    const rate = 2 * Math.PI * i / (3 * duration);
    bank.push(Float32Array.from(age.flatMap((t) => [Math.cos(rate * t), Math.sin(rate * t)])));
  }
  return bank;
}

class Model {
  constructor(plan, band) {
    this.plan = plan;
    this.band = band;
    this.codes = band.frames.map((frame) => Float32Array.from(frame.flatMap(([ph], i) => {
      const angle = ph * Math.PI / 128, gain = band.gain[i];
      return [gain * Math.cos(angle), gain * Math.sin(angle)];
    })));
    this.stride = 2 * (this.codes.length + 4);
    this.scratch = buffer(2 * plan.tx.length);
    this.grid = [];
    this.tables = new Map();
    const n = Math.ceil(plan.radius / 0.018);
    for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
      if (x * x + y * y <= n * n) this.grid.push(direction(x * plan.radius / n, y * plan.radius / n));
    }
  }
  response(dir, r, out, base = 0) {
    const { k, tx, receivers } = this.plan, v = this.scratch;
    for (let i = 0; i < tx.length; i++) {
      const a = k * excess(tx[i], dir, r);
      v[2 * i] = Math.cos(a); v[2 * i + 1] = Math.sin(a);
    }
    let offset = base, total = 0;
    for (const code of this.codes) {
      let re = 0, im = 0;
      for (let i = 0; i < v.length; i += 2) {
        re += code[i] * v[i] - code[i + 1] * v[i + 1];
        im += code[i] * v[i + 1] + code[i + 1] * v[i];
      }
      out[offset++] = re; out[offset++] = im;
      total += power(re, im);
    }
    const norm = Math.sqrt(total) || 1;
    for (let i = base; i < offset; i++) out[i] /= norm;
    for (const rx of receivers) {
      const a = k * excess(rx, dir, r);
      out[offset++] = Math.cos(a); out[offset++] = Math.sin(a);
    }
  }
  table(r) {
    // Defocus is approximately linear in inverse range. The fine pass
    // evaluates exact distances rather than using these coarse bands.
    const key = Math.max(1, Math.round(4 / r));
    if (!this.tables.has(key)) {
      const a = buffer(this.grid.length * this.stride);
      this.grid.forEach((dir, i) => this.response(dir, 4 / key, a, i * this.stride));
      this.tables.set(key, a);
    }
    return this.tables.get(key);
  }
}

// Contract the receive dimension first; the sum of per-code magnitudes
// bounds *any* Doppler-compensated match. Search phase rates only where
// motion could explain a significant fraction of the measured energy.
function match(a, offset, data, channels, phasors, search, result) {
  const rx = offset + phasors.length;
  let re = 0, im = 0, bound = 0, j = 0;
  for (let i = 0; i < phasors.length; i += 2) {
    let x = 0, y = 0;
    for (let m = 0; m < channels.length; m++) {
      const p = rx + 2 * channels[m], c = a[p], s = a[p + 1];
      x += data[j] * c + data[j + 1] * s;
      y += data[j + 1] * c - data[j] * s;
      j += 2;
    }
    const c = a[offset + i], s = a[offset + i + 1];
    const u = x * c + y * s, v = y * c - x * s;
    phasors[i] = u; phasors[i + 1] = v;
    re += u; im += v; bound += Math.sqrt(power(u, v));
  }
  let score = power(re, im), ramp = null;
  if (bound * bound > Math.max(score, result.score) * search.cost) {
    for (const f of search.bank) {
      let u = 0, v = 0;
      for (let i = 0; i < phasors.length; i += 2) {
        u += phasors[i] * f[i] - phasors[i + 1] * f[i + 1];
        v += phasors[i] * f[i + 1] + phasors[i + 1] * f[i];
      }
      const corrected = power(u, v) / search.cost;
      if (corrected > score) { score = corrected; re = u; im = v; ramp = f; }
    }
  }
  if (score <= result.score) return false;
  result.score = score; result.ramp = ramp; result.re = re; result.im = im;
  return true;
}

function subtract(data, a, channels, best, n) {
  let j = 0, energy = 0;
  for (let i = 0; i < 2 * n; i += 2) {
    const c = best.ramp?.[i] ?? 1, s = best.ramp?.[i + 1] ?? 0;
    const x = (best.re * c + best.im * s) / channels.length;
    const y = (best.im * c - best.re * s) / channels.length;
    const u = x * a[i] - y * a[i + 1], v = x * a[i + 1] + y * a[i];
    for (const ch of channels) {
      const p = 2 * (n + ch);
      data[j] -= u * a[p] - v * a[p + 1];
      data[j + 1] -= v * a[p] + u * a[p + 1];
      energy += power(data[j], data[j + 1]); j += 2;
    }
  }
  return energy;
}

// Measure axial position in the original data, not the residual. An
// isolated weak tail can otherwise fit better than the pulse maximum.
function envelope(rows, gate, a, ramp, channels) {
  if (gate < 0 || gate >= rows[0].length) return 0;
  let re = 0, im = 0;
  for (let i = 0; i < rows.length; i++) {
    const q = rows[i][gate], c = ramp?.[2 * i] ?? 1, s = ramp?.[2 * i + 1] ?? 0;
    const x = a[2 * i] * c + a[2 * i + 1] * s, y = a[2 * i + 1] * c - a[2 * i] * s;
    for (const ch of channels) {
      const j = 2 * (rows.length + ch), u = x * a[j] - y * a[j + 1], v = x * a[j + 1] + y * a[j];
      re += u * q[ch] + v * q[ch + 4]; im += u * q[ch + 4] - v * q[ch];
    }
  }
  return Math.sqrt(power(re, im));
}

function axial(rows, t, a, ramp, channels) {
  const mid = envelope(rows, t, a, ramp, channels);
  const l = envelope(rows, t - 1, a, ramp, channels), h = envelope(rows, t + 1, a, ramp, channels);
  if (mid < l || mid <= h) return null;
  return l && h ? 0.5 * (h - l) / (2 * mid - l - h) : 0;
}

// Visit the connected main lobe, evaluating each angular cell against
// actual I/Q at the fitted velocity. No Gaussian splats or gap filling.
function sampleLobe(model, rows, t, range, use, best, threshold, data, phasors) {
  const { pitch, radius, metres } = model.plan;
  const a = buffer(model.stride), cells = [], todo = [[0, 0]], seen = new Set();
  const search = { bank: best.ramp ? [best.ramp] : [], cost: best.cost };
  const limit = Math.max(threshold, best.score * 10 ** -0.1);
  const step = metres * model.band.gates.width;
  while (todo.length) {
    const [x, y] = todo.pop(), key = 1024 * y + x;
    if (seen.has(key)) continue;
    seen.add(key);
    const dir = direction(best.dir[0] + x * pitch, best.dir[1] + y * pitch);
    if (dir[2] ** 2 < 1 - radius ** 2) continue;
    model.response(dir, range, a);
    const fit = { score: limit - 1e-8 };
    if (!match(a, 0, data, use, phasors, search, fit)) continue;
    const offset = axial(rows, t, a, best.ramp, use);
    if (offset === null) continue;
    cells.push({ dir, range: range + step * offset, score: fit.score });
    todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return cells;
}

export class Aperture {
  constructor(plan) {
    this.plan = plan;
    this.models = plan.bands.map((band) => new Model(plan, band));
  }
  image({ band = 0, rows, origins, origin }) {
    const model = this.models[band], { near, far, gates, lag, gain } = model.band;
    const { start, width, count } = gates, { metres, pitch, radius, tx, receivers } = this.plan;
    const { channels, noise, energy } = observe(rows, gates);
    const points = [], n = rows.length, step = metres * width;
    if (channels.length < 2) return { points, channels, band };
    const bank = motion(origins, origin, metres);
    const weight = gain.reduce((a, b) => a + b, 0);
    const data = buffer(8 * n), phasors = buffer(2 * n), a = buffer(model.stride);
    const peaks = [];
    for (let t = 0; t < count; t++) {
      const range = (start + (t + 0.5) * width - lag) * metres - 0.0035;
      if (range < near - step || range > far + step) continue;
      const use = channels.filter((ch) => energy[ch][t] > noise[ch]);
      const m = use.length;
      if (m < 2) continue;
      // Normalize each microphone separately; use the local range floor
      // as a soft penalty for long ring-down, not an empty-scene capture.
      const snr = use.map((ch) => {
        const e = energy[ch];
        const around = [...e.slice(Math.max(0, t - 5), t), ...e.slice(t + 1, t + 6)];
        return e[t] / Math.max(noise[ch], median(around));
      });
      const support = snr.sort((a, b) => b - a)[1];
      let j = 0;
      for (const shot of rows) for (const ch of use) {
        const scale = 1 / Math.sqrt(energy[ch][t] * n);
        data[j++] = shot[t][ch] * scale; data[j++] = shot[t][ch + 4] * scale;
      }
      // For isotropic complex noise the squared normalized match has tail
      // (1-p)^(N-1). Account for searching many directions and phase rates.
      const tail = (trials) => 1 - (0.02 / trials) ** (1 / (m * n - 1));
      const trials = count * model.grid.length;
      const cutoff = tail(trials) * Math.max(0.82, 1.35 / Math.sqrt(support));
      if (cutoff >= 1) continue;
      const search = { bank, cost: tail(trials * (bank.length + 1)) / tail(trials) };
      const table = model.table(range);
      // Complex matching pursuit on the residual allows independent
      // scatterers in the same range gate to compete with sidelobes.
      let remaining = m;
      while (remaining > 0.1 * m) {
        const threshold = cutoff * m * remaining;
        const best = { score: threshold * 0.78 };
        for (let i = 0; i < model.grid.length; i++) {
          if (match(table, i * model.stride, data, use, phasors, search, best)) best.dir = model.grid[i];
        }
        if (!best.dir) break;
        // Refine the coarse winner, then sample only supported cells.
        const [u, v] = best.dir;
        best.score = 0;
        for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) {
          const dir = direction(u + x * pitch, v + y * pitch);
          if (dir[2] ** 2 < 1 - radius ** 2) continue;
          model.response(dir, range, a);
          if (match(a, 0, data, use, phasors, search, best)) best.dir = dir;
        }
        if (best.score < threshold) break;
        model.response(best.dir, range, a);
        best.cost = search.cost;
        const cells = axial(rows, t, a, best.ramp, use) === null ? [] :
          sampleLobe(model, rows, t, range, use, best, threshold, data, phasors);
        const residual = subtract(data, a, use, best, n);
        const contrast = best.score * n / Math.max(residual, m / support);
        if (cells.length) peaks.push({ cells, use, contrast, score: best.score });
        if (residual >= remaining) break;
        remaining = residual;
      }
    }
    for (const { cells, use, contrast, score } of peaks) {
      for (const { dir, range: r, score: value } of cells) {
        let extra = 0;
        for (let i = 0; i < tx.length; i++) extra += gain[i] * excess(tx[i], dir, r);
        const rx = use.reduce((sum, ch) => sum + excess(receivers[ch], dir, r), 0);
        const range = r + (0.007 - extra / weight - rx / use.length) / 2;
        if (!(range >= near && range <= far)) continue;
        const db = 10 * Math.log10(contrast * value / score);
        points.push({ range, xyz: dir.map((v) => v * range), db, origin });
      }
    }
    return { points, channels, band };
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let aperture;
  self.onmessage = ({ data }) => {
    if (data.plan) aperture = new Aperture(data.plan);
    else self.postMessage(aperture.image(data));
  };
}
