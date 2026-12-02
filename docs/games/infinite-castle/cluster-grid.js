// Four contributing sources per cell. An explicit sentinel keeps an empty cell
// from sampling whichever lamp happened to occupy slot zero.
export const NX = 32, NY = 16, NZ = 32, CELL = 4, REACH = 16, LIMIT = 512;
export const EMPTY = 0xffff;

export function buildClusters({ source, x, y, z, anchorY = 0 }) {
  const p = { x, y, z };
  const origin = new Float32Array([
    (Math.floor(x / CELL) - NX / 2) * CELL,
    (Math.floor((y + anchorY) / CELL) - NY / 2) * CELL - anchorY,
    (Math.floor(z / CELL) - NZ / 2) * CELL,
  ]);
  const ids = new Uint16Array(NX * NY * NZ * 4).fill(EMPTY);
  const edges = new Uint8Array(ids.length);
  const data = new Float32Array(LIMIT * 4);
  const rank = new Float32Array(ids.length).fill(Infinity);
  const candidates = [];
  for (let i = 0; i < source.length; i += 4) {
    const lx = source[i], ly = source[i + 1], lz = source[i + 2], power = source[i + 3];
    if (power <= 0 || lx < origin[0] - REACH || lx > origin[0] + NX * CELL + REACH ||
      ly < origin[1] - REACH || ly > origin[1] + NY * CELL + REACH ||
      lz < origin[2] - REACH || lz > origin[2] + NZ * CELL + REACH) continue;
    candidates.push({ x: lx, y: ly, z: lz, power,
      score: ((lx - p.x) ** 2 + (ly - p.y) ** 2 + (lz - p.z) ** 2) / (1 + power * .3) });
  }
  candidates.sort((a, b) => a.score - b.score);
  const count = Math.min(LIMIT, candidates.length);
  const crowded = candidates.length > LIMIT;
  const cutoff = crowded ? candidates[LIMIT].score : Infinity;
  const width = crowded ? Math.max(.001, cutoff - candidates[LIMIT - 24].score) : 1;
  for (let i = 0; i < count; i++) {
    const { x: lx, y: ly, z: lz, score } = candidates[i];
    const t = Math.max(0, Math.min(1, (cutoff - score) / width));
    const power = candidates[i].power * t * t * (3 - 2 * t);
    if (power <= 0) continue;
    data.set([lx, ly, lz, power], 4 * i);
    const cx = (lx - origin[0]) / CELL - .5, cy = (ly - origin[1]) / CELL - .5, cz = (lz - origin[2]) / CELL - .5;
    const radius = REACH / CELL + .87;
    for (let k = Math.max(0, Math.ceil(cz - radius)); k <= Math.min(NZ - 1, cz + radius); k++)
      for (let j = Math.max(0, Math.ceil(cy - radius)); j <= Math.min(NY - 1, cy + radius); j++)
        for (let h = Math.max(0, Math.ceil(cx - radius)); h <= Math.min(NX - 1, cx + radius); h++) {
          const d = (h - cx) ** 2 + (j - cy) ** 2 + (k - cz) ** 2;
          if (d > radius * radius) continue;
          const base = 4 * ((k * NY + j) * NX + h), value = (.25 + d) / power;
          let slot = 3;
          if (value >= rank[base + slot]) continue;
          while (slot > 0 && value < rank[base + slot - 1]) {
            rank[base + slot] = rank[base + slot - 1];
            ids[base + slot] = ids[base + slot - 1];
            slot--;
          }
          rank[base + slot] = value;
          ids[base + slot] = i;
        }
  }
  const has = (base, id) => ids[base] === id || ids[base + 1] === id || ids[base + 2] === id || ids[base + 3] === id;
  for (let k = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let h = 0; h < NX; h++) {
    const base = 4 * ((k * NY + j) * NX + h);
    for (let n = 0; n < 4; n++) {
      if (rank[base + n] === Infinity) continue;
      const id = ids[base + n];
      edges[base + n] = (h && has(base - 4, id) ? 1 : 0) | (h + 1 < NX && has(base + 4, id) ? 2 : 0) |
        (j && has(base - 4 * NX, id) ? 4 : 0) | (j + 1 < NY && has(base + 4 * NX, id) ? 8 : 0) |
        (k && has(base - 4 * NX * NY, id) ? 16 : 0) | (k + 1 < NZ && has(base + 4 * NX * NY, id) ? 32 : 0);
    }
  }
  return { ids, edges, data, origin, count };
}
