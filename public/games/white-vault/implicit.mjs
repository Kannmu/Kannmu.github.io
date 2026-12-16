import { BOX, COLUMN, ARCH_Z, ARCH_X, DOME, GROIN, POOL, SLOPE } from './field.mjs';

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const boxDistance = (p, b) => {
  const center = [(b[0] + b[4]) * 0.5, (b[1] + b[5]) * 0.5, (b[2] + b[6]) * 0.5];
  const half = [(b[4] - b[0]) * 0.5, (b[5] - b[1]) * 0.5, (b[6] - b[2]) * 0.5];
  const q = [Math.abs(p[0] - center[0]) - half[0], Math.abs(p[1] - center[1]) - half[1], Math.abs(p[2] - center[2]) - half[2]];
  return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0);
};

// A conservative signed distance to the analytic primitive envelope. It is
// used for streaming, collision prechecks and topology validation. Exact CSG
// intersection remains the final answer for thin architectural features.
export function primitiveDistance(block, p) {
  const d = boxDistance(p, block);
  if (block[3] === POOL) return d;
  if (block[3] === BOX || block[3] === SLOPE) return d;
  const u = p[0] - block[8], v = p[1] - block[9], w = p[2] - block[10];
  let radial;
  if (block[3] === COLUMN) radial = Math.hypot(u, w) - block[7];
  else if (block[3] === ARCH_Z) radial = Math.hypot(u, v) - block[7];
  else if (block[3] === ARCH_X) radial = Math.hypot(v, w) - block[7];
  else if (block[3] === DOME) radial = Math.hypot(u, v, w) - block[7];
  else if (block[3] === GROIN) radial = Math.max(Math.hypot(u, v) - block[7], Math.hypot(v, w) - block[11]);
  else radial = d;
  return radial < 0 ? radial : d;
}

export function sampleSolidDistance(field, point) {
  const p = [point[0] - field.ox, point[1], point[2] - field.oz];
  let best = Infinity;
  for (const block of field.blocks) best = Math.min(best, primitiveDistance(block, p));
  return best;
}

export function buildDistancePage(field, { nx = 16, ny = 8, nz = 16, span = 76 } = {}) {
  const values = new Float32Array(nx * ny * nz);
  for (let y = 0; y < ny; y++) {
    for (let z = 0; z < nz; z++) {
      for (let x = 0; x < nx; x++) {
        const p = [((x + 0.5) / nx - 0.5) * span, -2 + (y + 0.5) / ny * 26, ((z + 0.5) / nz - 0.5) * span];
        values[x + nx * (z + nz * y)] = clamp(sampleSolidDistance(field, [p[0] + field.ox, p[1], p[2] + field.oz]), -8, 8);
      }
    }
  }
  return { nx, ny, nz, span, values };
}

export function sampleDistancePage(page, point) {
  const q = [point[0] / page.span * page.nx + page.nx * 0.5 - 0.5, (point[1] + 2) / 26 * page.ny - 0.5, point[2] / page.span * page.nz + page.nz * 0.5 - 0.5];
  const i = q.map(Math.floor), f = q.map((v, k) => v - i[k]);
  let value = 0;
  for (let k = 0; k < 8; k++) {
    const x = clamp(i[0] + (k & 1), 0, page.nx - 1), y = clamp(i[1] + ((k >> 1) & 1), 0, page.ny - 1), z = clamp(i[2] + ((k >> 2) & 1), 0, page.nz - 1);
    const w = (k & 1 ? f[0] : 1 - f[0]) * (k & 2 ? f[1] : 1 - f[1]) * (k & 4 ? f[2] : 1 - f[2]);
    value += page.values[x + page.nx * (z + page.nz * y)] * w;
  }
  return value;
}
