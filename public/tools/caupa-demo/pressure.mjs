import { piston } from './field.mjs';
// A harmonic transfer coefficient is independent of the drive. During motion
// cache it per voxel, then only multiply by the current complex drive vector.
const period = 16384,
  scale = period / (2 * Math.PI);
const sine = Float64Array.from({ length: period }, (_, i) => Math.sin(i / scale));
export function pressure(sources, [x, y, z], energy = false, basis, offset = 0, fast = false) {
  let re = 0,
    im = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    ix = 0,
    iy = 0,
    iz = 0;
  for (let j = 0; j < sources.length; j++) {
    const a = sources[j],
      dx = x - a[0],
      dy = y - a[1],
      dz = z - a[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz),
      axial = dx * a[3] + dy * a[4] + dz * a[5];
    if (axial <= 0 || d < 2) continue;
    const factor = axial / d,
      amp = (basis ? 1 : a[8]) * (a[9] ? piston(a[6], factor) / d : factor ** 3 / Math.max(d, 5)),
      theta = d * a[6] + (basis ? 0 : a[7]);
    const index = Math.round(theta * scale);
    const r = amp * (fast ? sine[(index + period / 4) & (period - 1)] : Math.cos(theta)),
      i = amp * (fast ? sine[index & (period - 1)] : Math.sin(theta));
    if (basis) {
      basis[offset + 2 * j] = r;
      basis[offset + 2 * j + 1] = i;
      continue;
    }
    re += r;
    im += i;
    if (energy) {
      rx += (r * dx) / d;
      ry += (r * dy) / d;
      rz += (r * dz) / d;
      ix += (i * dx) / d;
      iy += (i * dy) / d;
      iz += (i * dz) / d;
    }
  }
  return [re, im, re * re + im * im - 1.5 * (rx * rx + ry * ry + rz * rz + ix * ix + iy * iy + iz * iz)];
}
export function averagedField(groups, point) {
  let intensity = 0, potential = 0;
  for (const sources of groups) {
    const [r, i, U] = pressure(sources, point, true);
    intensity += r * r + i * i;
    potential += U;
  }
  return { rms: Math.sqrt(intensity / groups.length), potential: potential / groups.length };
}
export function heat({ sources, energy, u, v, o, span, slots = 1 }, W = 144, H = 100) {
  const stride = sources.length / slots;
  const groups = Array.from({ length: slots }, (_, i) => sources.slice(i * stride, (i + 1) * stride));
  const data = [];
  let max = 0,
    low = Infinity,
    minIndex = 0;

  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = span * ((i + 0.5) / W - 0.5),
        y = (span * (H / 2 - j - 0.5)) / W;
      const p = o.map((q, k) => q + u[k] * x + v[k] * y);
      const [r, q, U] = slots === 1 ? pressure(sources, p, energy) : [0, 0, 0];
      const avg = slots > 1 && averagedField(groups, p);
      const m = energy ? (avg ? avg.potential : U) : (avg ? avg.rms : Math.hypot(r, q));
      if (m < low) {
        low = m;
        minIndex = data.length;
      }
      max = Math.max(m, max);
      data.push([m, Math.atan2(q, r)]);
    }
  return { W, H, max, low, minIndex, data, energy };
}

// Keep a single bounded transfer matrix in the worker. Never reuse it across
// changes of geometry, wave number, sampling box or channel order.
let cache;
export function volume(
  { sources, box, n, reuse },
  start = 0,
  end = n,
  samples = new Float32Array(2 * n ** 3),
) {
  const stride = 2 * sources.length;
  const key = reuse && JSON.stringify([box, n, sources.map((a) => [...a.slice(0, 7), a[9]])]);
  const build = reuse && key !== cache?.key;
  if (build) cache = { key, basis: new Float32Array(n ** 3 * stride) };
  const drive = sources.flatMap((a) => [Math.cos(a[7]) * a[8], Math.sin(a[7]) * a[8]]);
  const step = box.size.map((side) => side / n);
  let k = start * n * n;
  for (let z = start; z < end; z++) {
    const pz = box.min[2] + (z + 0.5) * step[2];
    for (let y = 0; y < n; y++) {
      const py = box.min[1] + (y + 0.5) * step[1];
      for (let x = 0; x < n; x++, k++) {
        let re = 0,
          im = 0;
        if (build || !reuse) {
          const p = [box.min[0] + (x + 0.5) * step[0], py, pz];
          [re, im] = pressure(sources, p, false, build ? cache.basis : null, k * stride, true);
        }
        if (reuse) {
          const a = cache.basis;
          for (let j = 0, i = k * stride; j < stride; j += 2, i += 2) {
            re += a[i] * drive[j] - a[i + 1] * drive[j + 1];
            im += a[i] * drive[j + 1] + a[i + 1] * drive[j];
          }
        }
        samples[2 * k] = re;
        samples[2 * k + 1] = im;
      }
    }
  }
  if (end < n) return;
  let peak = 0;
  for (let i = 0; i < samples.length; i += 2) peak = Math.max(peak, samples[i] ** 2 + samples[i + 1] ** 2);
  peak = Math.sqrt(peak);
  // Interpolate magnitude separately: interpolating only the rapidly rotating
  // phasor would create spurious nodes between neighboring voxels.
  const voxels = new Uint8Array(4 * n ** 3);
  if (peak)
    for (let i = 0; i < samples.length; i += 2) {
      const re = samples[i],
        im = samples[i + 1],
        m = Math.sqrt(re * re + im * im);
      voxels[i * 2] = Math.round((255 * m) / peak);
      voxels[i * 2 + 1] = Math.round((127 * re) / (m || 1) + 128);
      voxels[i * 2 + 2] = Math.round((127 * im) / (m || 1) + 128);
      voxels[i * 2 + 3] = 255;
    }
  return { n, box, voxels, peak };
}

// Optional CPU reference worker (not used by the WebGPU page).
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  let refine;
  self.onmessage = ({ data }) => {
    clearTimeout(refine);
    const { id, sources } = data;
    if (!data.box) return self.postMessage({ id, ...heat(data, data.W, data.H) });
    // At most ~32 MiB for all complex transfer coefficients.
    const limit = Math.floor(Math.cbrt(4.2e6 / Math.max(1, sources.length)));
    const n = Math.min(37, limit % 2 ? limit : limit - 1);
    const send = (result, fine) => self.postMessage({ id, ...result, fine }, [result.voxels.buffer]);
    send(volume({ ...data, n, reuse: true }), false);
    if (!data.refine || !sources.some((a) => a[8])) return;
    const fine = Math.min(81, 2 * n + 7),
      samples = new Float32Array(2 * fine ** 3);
    // Yield between slabs so a new edit immediately supersedes refinement.
    let z = 0;
    const slab = () => {
      const end = Math.min(fine, z + 3);
      const result = volume({ ...data, n: fine }, z, end, samples);
      z = end;
      if (result) send(result, true);
      else refine = setTimeout(slab, 0);
    };
    refine = setTimeout(slab, 140);
  };
}
