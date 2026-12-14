// One half-metre lattice in the worker. Positive cells are air, zero is stone.
// Continue the transport domain nine metres through each shared arcade.
// The outer ring must stay solid: it terminates every horizontal DDA ray.
const N = 166,
  S = N * N,
  Y = 88,
  O = N >> 1,
  BASE = 16;
const axes = [1, -1, S, -S, N, -N];
const SUN = [0.38, 1, -0.28];
const RAYS = 96;

// All probes have the same fractional origin. Trace the voxel crossings of each
// direction once and reuse the stencil, including the incoming face at a hit.
function ray(x, y, z) {
  const d = [x, y, z],
    step = d.map((v) => 1 / Math.abs(v)),
    next = step.map((v) => v / 2);
  const path = [],
    face = [],
    prev = [];
  let offset = 0;
  for (let n = 0; n < 2 * N + Y; ++n) {
    const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    next[k] += step[k];
    const j = 2 * k + (d[k] < 0 ? 1 : 0);
    prev.push(offset);
    offset += axes[j];
    path.push(offset);
    face.push(j ^ 1);
  }
  return {
    path: Int32Array.from(path),
    prev: Int32Array.from(prev),
    face: Uint8Array.from(face),
    weights: [x, -x, y, -y, z, -z].map((v) => Math.max(v, 0)),
  };
}
const solar = ray(...SUN);
const sky = Array.from({ length: 16 }, (_, k) =>
  Array.from({ length: RAYS }, (_, i) => {
    const y = ((i + (k + 0.5) / 16) * 2) / RAYS - 1,
      r = Math.sqrt(1 - y * y),
      phi = 2.39996323 * i + k * 1.748;
    return ray(r * Math.cos(phi), y, r * Math.sin(phi));
  }),
);

export function lattice(base = 0) {
  const cells = new Int32Array(S * Y);
  cells.fill(-1, S * (Y - 1)); // hemisphere
  function fill(x0, x1, y0, y1, z0, z1, value) {
    let l = Math.round(x0 * 2) + O,
      r = Math.round(x1 * 2) + O;
    let t = Math.round(z0 * 2) + O,
      b = Math.round(z1 * 2) + O;
    let low = Math.max(1, Math.round(y0 * 2) + BASE),
      top = Math.min(Y - 1, Math.round(y1 * 2) + BASE);
    // Conservative occupancy for thin slabs. Pick the cell containing the
    // midpoint when ordinary rounding would lose both faces of a parapet.
    if (!value) {
      if (l === r && x1 - x0 > 0.19) {
        l = Math.floor(x0 + x1) + O;
        r = l + 1;
      }
      if (t === b && z1 - z0 > 0.19) {
        t = Math.floor(z0 + z1) + O;
        b = t + 1;
      }
      if (low === top && y1 - y0 > 0.19) {
        low = Math.floor(y0 + y1) + BASE;
        top = low + 1;
      }
    }
    l = Math.max(1, l);
    t = Math.max(1, t);
    r = Math.min(N - 1, r);
    b = Math.min(N - 1, b);
    if (r <= l || b <= t) return;
    for (let y = low; y < top; y++) {
      for (let p = y * S + t * N; p < y * S + b * N; p += N) cells.fill(value, p + l, p + r);
    }
  }
  function solve() {
    const probes = [0];
    for (let p = S; p < S * (Y - 1); p++) {
      if (
        cells[p] === 1 &&
        !(cells[p - 1] && cells[p + 1] && cells[p - N] && cells[p + N] && cells[p - S] && cells[p + S])
      ) {
        cells[p] = probes.length + 1;
        probes.push(p);
      }
    }
    const directions = probes.map((p) => {
      const y = Math.floor(p / S) + 2 * base;
      return sky[((p % N) * 5 + (Math.floor(p / N) % N) * 7 + y * 11) & 15];
    });
    const count = probes.length,
      links = new Uint32Array(count * RAYS);
    const direct = new Float32Array(count * 6),
      field = new Float32Array(count * 6);
    field.fill(1, 0, 6);
    for (let i = 1; i < count; i++) {
      const p = probes[i],
        dirs = directions[i];
      let n = 0;
      while (cells[p + solar.path[n]] > 0) n++;
      if (cells[p + solar.path[n]] === -1) {
        for (let k = 0; k < 6; k++) direct[i * 6 + k] = solar.weights[k] * 1.65;
      }
      for (let j = 0; j < RAYS; j++) {
        const { path, prev, face } = dirs[j];
        let a = 0;
        while (cells[p + path[a]] > 0) a++;
        if (cells[p + path[a]] !== -1) links[i * RAYS + j] = (cells[p + prev[a]] - 1) * 6 + face[a];
      }
    }
    // Jacobi iterations, one gray Lambertian albedo. Slot zero is the sky.
    const next = new Float32Array(field.length);
    for (let pass = 0; pass < 6; pass++) {
      for (let i = 1; i < count; i++) {
        const dirs = directions[i];
        let a = 0,
          b = 0,
          c = 0,
          d = 0,
          e = 0,
          f = 0;
        for (let j = 0; j < RAYS; j++) {
          const w = dirs[j].weights,
            h = links[i * RAYS + j];
          const v = field[h] + direct[h];
          a += w[0] * v;
          b += w[1] * v;
          c += w[2] * v;
          d += w[3] * v;
          e += w[4] * v;
          f += w[5] * v;
        }
        const m = (0.755 * 4) / RAYS,
          o = i * 6;
        next[o] = a * m;
        next[o + 1] = b * m;
        next[o + 2] = c * m;
        next[o + 3] = d * m;
        next[o + 4] = e * m;
        next[o + 5] = f * m;
      }
      field.set(next.subarray(6), 6);
    }
    // Diffuse sky irradiance is low frequency along a surface. Denoise only
    // along adjacent faces. For a sloping vault, follow a single step
    // in the support plane, provided air connects the two samples.
    for (let pass = 0; pass < 12; pass++) {
      for (let i = 1; i < count; i++) {
        const p = probes[i];
        for (let k = 0; k < 6; k++) {
          const d = axes[k];
          if (cells[p - d] !== 0) continue;
          let sum = field[i * 6 + k] * 2,
            w = 2;
          for (let a = 0; a < 6; a++) {
            if (a >> 1 === k >> 1) continue;
            const q = p + axes[a];
            let id = cells[q];
            if (!id && cells[p + d] > 0) id = cells[q + d];
            else if (id > 0 && cells[q - d] > 1 && cells[q - 2 * d] === 0) id = cells[q - d];
            else if (cells[q - d] !== 0) continue;
            if (id > 1) {
              sum += field[(id - 1) * 6 + k];
              w++;
            }
          }
          next[i * 6 + k] = sum / w;
        }
      }
      field.set(next.subarray(6), 6);
    }
    // Reconstruct the irradiance of the smooth surface, not its staircase
    // approximation. Reject samples on the other side of its tangent plane.
    return function sample(x, y, z, nx, ny, nz) {
      const fx = x * 2 + O - 0.5,
        fy = y * 2 + BASE - 0.5,
        fz = z * 2 + O - 0.5;
      const ix = Math.floor(fx),
        iy = Math.floor(fy),
        iz = Math.floor(fz);
      let sum = 0,
        weight = 0;
      for (let j = iy - 1; j <= iy + 2; j++)
        for (let k = iz - 1; k <= iz + 2; k++) {
          const dy = j - fy,
            dz = k - fz,
            r = dy * dy + dz * dz,
            dot = ny * dy + nz * dz;
          const offset = j * S + k * N;
          for (let i = ix - 1; i <= ix + 2; i++) {
            const id = cells[offset + i];
            if (!(id > 1)) continue;
            const dx = i - fx,
              t = nx * dx + dot;
            if (t < -0.06) continue;
            const q = Math.max(0, 1 - (r + dx * dx + 0.7 * (t - 0.5) * (t - 0.5)) * 0.2);
            const w = q * q * q,
              base = (id - 1) * 6;
            sum +=
              w *
              (nx * nx * field[base + (nx < 0 ? 1 : 0)] +
                ny * ny * field[base + (ny < 0 ? 3 : 2)] +
                nz * nz * field[base + (nz < 0 ? 5 : 4)]);
            weight += w;
          }
        }
      if (weight > 0.00001) return sum / weight;
      // Curved or slanted surfaces can pass between probes. Extend just
      // these reconstruction kernels to the closest facing boundary.
      let closest = 20,
        value = 0;
      for (let j = iy - 3; j <= iy + 4; j++)
        for (let k = iz - 3; k <= iz + 4; k++)
          for (let i = ix - 3; i <= ix + 4; i++) {
            const id = cells[j * S + k * N + i];
            if (!(id > 1)) continue;
            const dx = i - fx,
              dy = j - fy,
              dz = k - fz,
              dot = nx * dx + ny * dy + nz * dz;
            const dist = dx * dx + dy * dy + dz * dz + 0.6 * (dot - 0.5) ** 2;
            if (dot < -0.5 || dist >= closest) continue;
            const base = (id - 1) * 6;
            value =
              nx * nx * field[base + (nx < 0 ? 1 : 0)] +
              ny * ny * field[base + (ny < 0 ? 3 : 2)] +
              nz * nz * field[base + (nz < 0 ? 5 : 4)];
            closest = dist;
          }
      return value;
    };
  }
  return { fill, solve };
}
