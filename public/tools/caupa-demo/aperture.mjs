// Standalone module worker. One static exposure consists of all TX patterns
// and the simultaneous I/Q gates of all usable receivers. Each column of A
// predicts the complex response of a point scatterer, not a drawn surface.
const buffer = (n) => new Float32Array(n);
const power = (x, y) => x * x + y * y;
const norm2 = (a) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * a[i];
  return sum;
};

// Matrix columns are interleaved complex vectors. Use the same storage for
// the forward model and its conjugate transpose (matched field).
function project(A, x, y, adjoint) {
  y.fill(0);
  for (let j = 0; j < A.length; j++) {
    const a = A[j];
    let re = 0, im = 0;
    if (adjoint) {
      for (let i = 0; i < a.length; i += 2) {
        re += a[i] * x[i] + a[i + 1] * x[i + 1];
        im += a[i] * x[i + 1] - a[i + 1] * x[i];
      }
      y[2 * j] = re;
      y[2 * j + 1] = im;
    } else {
      re = x[2 * j]; im = x[2 * j + 1];
      if (!re && !im) continue;
      for (let i = 0; i < a.length; i += 2) {
        y[i] += a[i] * re - a[i + 1] * im;
        y[i + 1] += a[i] * im + a[i + 1] * re;
      }
    }
  }
}

// Sparse complex least squares (FISTA). Restrict iterations to plausible
// directions, then let competing columns explain away each other's sidelobes.
function invert(columns, data, noise, field) {
  const matched = buffer(columns.length * 2);
  project(columns, data, matched, true);
  let peak = 0;
  for (let i = 0; i < matched.length; i += 2) peak = Math.max(peak, power(matched[i], matched[i + 1]));
  if (peak < 16 * noise * noise) return null;
  const penalty = Math.max(noise * 3, Math.sqrt(peak) * 0.085);
  const threshold = Math.max(penalty ** 2, peak * 0.04);
  const indices = [], A = [];
  for (let i = 0; i < columns.length; i++) {
    if (power(matched[2 * i], matched[2 * i + 1]) < threshold) continue;
    indices.push(i);
    A.push(columns[i]);
  }
  const z = buffer(2 * A.length), x = buffer(z.length), g = buffer(z.length), residual = data.slice();
  // Estimate the spectral norm on this support before the gradient steps.
  let L = 1;
  for (let i = 0; i < 6; i++) {
    const before = norm2(residual);
    project(A, residual, g, true);
    project(A, g, residual, false);
    L = Math.sqrt(norm2(residual) / before);
    for (let j = 0; j < residual.length; j++) residual[j] /= L;
  }
  L *= 1.25;
  for (let i = 0; i < 28; i++) {
    project(A, z, residual, false);
    for (let j = 0; j < residual.length; j++) residual[j] = data[j] - residual[j];
    project(A, residual, g, true);
    for (let j = 0; j < g.length; j += 2) {
      const re = z[j] + g[j] / L, im = z[j + 1] + g[j + 1] / L;
      const shrink = Math.max(0, 1 - penalty / (L * Math.sqrt(power(re, im))));
      const beta = i / (i + 3);
      z[j] = re * shrink + beta * (re * shrink - x[j]);
      z[j + 1] = im * shrink + beta * (im * shrink - x[j + 1]);
      x[j] = re * shrink;
      x[j + 1] = im * shrink;
    }
  }
  for (let j = 0; j < indices.length; j++) {
    const a = Math.sqrt(power(x[2 * j], x[2 * j + 1]));
    field[indices[j]] = a / noise;
  }
  return matched;
}

function path([x, y, z], dir, r) {
  return Math.hypot(r * dir[0] - x, r * dir[1] - y, r * dir[2] - z) - r;
}

export class Aperture {
  constructor(plan) {
    const { tx, rays, gain, radius, pitch } = plan;
    this.plan = plan;
    this.patterns = rays.map(({ frame }) => {
      const a = buffer(2 * tx.length);
      frame.forEach(([phase], i) => {
        const angle = phase * Math.PI / 128;
        a[2 * i] = gain[i] * Math.cos(angle);
        a[2 * i + 1] = gain[i] * Math.sin(angle);
      });
      return a;
    });
    this.grid = [];
    this.models = new Map();
    this.cachedBytes = 0;
    const n = Math.round(radius / pitch), side = 2 * n + 1;
    // Restore the sparse field with a finite resolution cell (a fraction of
    // the diffraction beamwidth), independent of the angular sample spacing.
    const sigma = plan.metres * 3.25 / pitch, pad = Math.ceil(2.5 * sigma);
    const stride = side + pad * 2;
    this.size = stride * stride;
    this.offset = [];
    this.kernel = [];
    for (let y = -pad; y <= pad; y++) {
      for (let x = -pad; x <= pad; x++) {
        const d = (x * x + y * y) / (sigma * sigma);
        if (d <= 6.25) this.kernel.push([y * stride + x, Math.exp(-d / 2)]);
      }
    }
    for (let y = -n; y <= n; y++) {
      for (let x = -n; x <= n; x++) {
        if (x * x + y * y > n * n) continue;
        const u = x * pitch, v = y * pitch;
        this.offset.push((n + pad + y) * stride + n + pad + x);
        this.grid.push([u, v, Math.sqrt(1 - u * u - v * v)]);
      }
    }
  }
  model(range, channels) {
    const { tx, receivers, k } = this.plan;
    // Defocus scales with inverse distance. Reuse path tables over adjacent
    // gates; keep memory bounded even for scans starting at 10 cm.
    const band = Math.max(1, Math.round(5 / range)), key = `${channels}/${band}`;
    if (this.models.has(key)) return this.models.get(key);
    const r = 5 / band;
    const t = buffer(tx.length * 2), beam = buffer(this.patterns.length * 2);
    // Pack a range band into one allocation. Channel selection can change
    // between sweeps, so account for actual bytes, not a fixed band count.
    const stride = beam.length * channels.length;
    const storage = buffer(this.grid.length * stride);
    const columns = this.grid.map((dir, index) => {
      const rx = channels.map((ch) => k * path(receivers[ch], dir, r));
      const a = storage.subarray(index * stride, (index + 1) * stride);
      tx.forEach((c, i) => {
        const angle = k * path(c, dir, r);
        t[2 * i] = Math.cos(angle);
        t[2 * i + 1] = Math.sin(angle);
      });
      let j = 0;
      for (const pattern of this.patterns) {
        let re = 0, im = 0;
        for (let i = 0; i < t.length; i += 2) {
          re += pattern[i] * t[i] - pattern[i + 1] * t[i + 1];
          im += pattern[i] * t[i + 1] + pattern[i + 1] * t[i];
        }
        beam[j++] = re; beam[j++] = im;
      }
      j = 0;
      for (const p of rx) {
        const c = Math.cos(p), s = Math.sin(p);
        for (let i = 0; i < beam.length; i += 2) {
          a[j++] = beam[i] * c - beam[i + 1] * s;
          a[j++] = beam[i] * s + beam[i + 1] * c;
        }
      }
      const norm = Math.sqrt(norm2(a));
      if (norm) for (let i = 0; i < a.length; i++) a[i] /= norm;
      return a;
    });
    this.cachedBytes += storage.byteLength;
    while (this.models.size && this.cachedBytes > 32 * 1024 * 1024) {
      const [old, columns] = this.models.entries().next().value;
      this.cachedBytes -= columns[0].buffer.byteLength;
      this.models.delete(old);
    }
    this.models.set(key, columns);
    return columns;
  }
  image({ rows, origin, variance }) {
    const { near, far, lag, metres, gates: { start, width, count }, receivers } = this.plan;
    const signal = receivers.map((_, ch) => rows.flatMap((shot) => shot.map((q) => power(q[ch], q[ch + 4]))));
    const noise = signal.map((a) => Math.max(width, a.sort((a, b) => a - b)[a.length >> 1]));
    const level = signal.map((a) => a.at(-1));
    // Check receiver sensitivity against its own sweep noise.
    // A noisy channel must not disqualify the remaining microphones.
    const channels = level.flatMap((x, i) => x >= 20 * noise[i] ? [i] : []);
    const points = [];
    if (channels.length < 2) return { points, channels };
    const data = buffer(2 * rows.length * channels.length);
    const volume = [];
    const maxStep = 1.5 * metres * width;
    for (let t = 0; t < count; t++) {
      const range = (start + (t + 0.5) * width - lag) * metres - 0.0035;
      if (range < near - metres * width || range > far + 0.016) continue;
      let j = 0, votes = 0, floor = 0;
      for (const ch of channels) {
        let peak = 0;
        for (const shot of rows) {
          const q = shot[t];
          data[j++] = q[ch]; data[j++] = q[ch + 4];
          peak = Math.max(peak, power(q[ch], q[ch + 4]));
        }
        const local = Math.max(noise[ch], variance?.[t][ch] ?? 0);
        if (peak >= local * 6) votes++;
        floor += local;
      }
      floor = Math.sqrt(floor / channels.length);
      if (votes < 2 || norm2(data) < data.length * floor ** 2) continue;
      const field = buffer(this.grid.length);
      const matched = invert(this.model(range, channels), data, floor, field);
      if (!matched) continue;
      const cells = buffer(this.size);
      for (let i = 0; i < field.length; i++) {
        if (!field[i]) continue;
        const center = this.offset[i];
        for (const [j, w] of this.kernel) cells[center + j] += field[i] * w;
      }
      // Only report cells also supported by the matched field.
      // The sparse fit rejects sidelobes, it cannot create a return in a null.
      for (let i = 0; i < field.length; i++) {
        if (power(matched[2 * i], matched[2 * i + 1]) < 9 * floor * floor) cells[this.offset[i]] = 0;
      }
      volume.push({ range, cells });
    }
    for (let i = 0; i < this.grid.length; i++) {
      const dir = this.grid[i], pixel = this.offset[i];
      for (let t = 0; t < volume.length; t++) {
        const { range, cells } = volume[t];
        const a = cells[pixel];
        if (a < 2) continue;
        const left = volume[t - 1], right = volume[t + 1];
        const l = range - left?.range < maxStep ? left.cells[pixel] : 0;
        const h = right?.range - range < maxStep ? right.cells[pixel] : 0;
        if (a < l || a <= h) continue;
        // Sub-gate interpolation of the same angular cell. Never extrapolate
        // across a missing gate or outside the peak bin.
        let r = range + (l && h ? 0.5 * metres * width * (h - l) / (2 * a - l - h) : 0);
        // At short range the mean TX and RX path excess is comparable to
        // a gate. Replace the axial 7 mm approximation with spherical paths.
        if (r < 1.2) {
          let excess = 0, weight = 0;
          for (const [j, c] of this.plan.tx.entries()) {
            excess += this.plan.gain[j] * path(c, dir, r);
            weight += this.plan.gain[j];
          }
          const rx = channels.reduce((sum, ch) => sum + path(receivers[ch], dir, r), 0);
          r += (0.007 - excess / weight - rx / channels.length) / 2;
        }
        if (!(r >= near && r <= far)) continue;
        points.push({ range: r, xyz: dir.map((v) => v * r), db: 20 * Math.log10(a), origin });
      }
    }
    return { points, channels };
  }
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let aperture;
  self.onmessage = ({ data }) => {
    if (data.plan) aperture = new Aperture(data.plan);
    else self.postMessage(aperture.image(data));
  };
}
