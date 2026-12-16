const SIZE = 96;
const CELL = 0.7;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// A small finite-volume shallow-water field. It is sparse in practice because
// only cells receiving a footfall or a moving boundary are advanced. The
// render shader uses this field as the low-frequency surface state and keeps a
// much cheaper micro-normal for sub-pixel detail.
export function shallowWater() {
  let originX = -SIZE * CELL * 0.5, originZ = -SIZE * CELL * 0.5;
  let height = new Float32Array(SIZE * SIZE), velocity = new Float32Array(SIZE * SIZE);
  const active = new Uint8Array(SIZE * SIZE);
  let lastImpulse = [0, 0, 0, 0];
  const index = (x, z) => x + SIZE * z;
  const moveOrigin = (x, z) => {
    const nextX = Math.floor(x / CELL - SIZE * 0.5) * CELL;
    const nextZ = Math.floor(z / CELL - SIZE * 0.5) * CELL;
    const dx = Math.round((nextX - originX) / CELL), dz = Math.round((nextZ - originZ) / CELL);
    if (!dx && !dz) return;
    const h = new Float32Array(SIZE * SIZE), v = new Float32Array(SIZE * SIZE), a = new Uint8Array(SIZE * SIZE);
    for (let z0 = 0; z0 < SIZE; z0++) for (let x0 = 0; x0 < SIZE; x0++) {
      const x1 = x0 + dx, z1 = z0 + dz;
      if (x1 < 0 || x1 >= SIZE || z1 < 0 || z1 >= SIZE) continue;
      h[index(x1, z1)] = height[index(x0, z0)];
      v[index(x1, z1)] = velocity[index(x0, z0)];
      a[index(x1, z1)] = active[index(x0, z0)];
    }
    originX = nextX; originZ = nextZ; height = h; velocity = v;
    active.set(a);
  };
  function impulse(x, z, amount = 0.08) {
    moveOrigin(x, z);
    lastImpulse = [x, z, amount, (globalThis.performance?.now?.() ?? 0) * 0.001];
    const ix = Math.floor((x - originX) / CELL), iz = Math.floor((z - originZ) / CELL);
    for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
      const xx = ix + dx, zz = iz + dz;
      if (xx < 1 || zz < 1 || xx >= SIZE - 1 || zz >= SIZE - 1) continue;
      const weight = Math.exp(-(dx * dx + dz * dz) / 4);
      const i = index(xx, zz);
      velocity[i] += amount * weight;
      active[i] = 1;
    }
  }
  function step(dt) {
    const n = Math.min(4, Math.max(1, Math.ceil(dt / 0.018))), h = dt / n;
    for (let pass = 0; pass < n; pass++) {
      const next = new Float32Array(height);
      for (let z = 1; z < SIZE - 1; z++) for (let x = 1; x < SIZE - 1; x++) {
        const i = index(x, z); if (!active[i]) continue;
        const lap = height[index(x - 1, z)] + height[index(x + 1, z)] + height[index(x, z - 1)] + height[index(x, z + 1)] - 4 * height[i];
        velocity[i] += 4.2 * lap * h;
        velocity[i] *= Math.exp(-1.7 * h);
        next[i] = clamp(height[i] + velocity[i] * h, -0.16, 0.16);
        if (Math.abs(next[i]) < 0.0007 && Math.abs(velocity[i]) < 0.001) active[i] = 0;
      }
      height = next;
    }
  }
  function texture(centerX, centerZ) {
    moveOrigin(centerX, centerZ);
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let i = 0; i < height.length; i++) {
      const value = Math.round(clamp(0.5 + height[i] / 0.32, 0, 1) * 255);
      data[4 * i] = value; data[4 * i + 1] = value; data[4 * i + 2] = value; data[4 * i + 3] = 255;
    }
    return { data, originX, originZ, cell: CELL };
  }
  function signal() {
    let energy = 0;
    for (let i = 0; i < height.length; i++) energy = Math.max(energy, Math.abs(height[i]) + Math.abs(velocity[i]) * 0.08);
    return [lastImpulse[0], lastImpulse[1], Math.min(0.2, energy * 1.8), lastImpulse[3]];
  }
  return { impulse, step, texture, signal, get size() { return SIZE; } };
}
