import { BAND_LEVELS, LEVEL, LOWEST_LEVEL, SIZE, TILE } from './grid.js';
import { fieldAt, seedHash } from './world-grid.js';

const XZ = SIZE + 2, AREA = XZ * XZ, HEIGHT = BAND_LEVELS + 2;
const MIN = LOWEST_LEVEL - 1, TOP = MIN + HEIGHT - 1;
const offset = [-XZ, 1, XZ, -1, AREA, -AREA];
const opposite = [2, 3, 0, 1, 5, 4];
const edge = (x, y, z) => (y - MIN) * AREA + (z + 1) * XZ + x + 1;
const roomKinds = new Set(['room', 'gallery', 'tower']);
const slabKinds = new Set(['street', 'court', 'canal', 'terrace', 'roof', ...roomKinds]);
const verticalOpen = new Set(['air', 'headroom', 'stair-up', 'stair-down', 'core', 'shaft', 'atrium-link', 'sky']);
const verticalClosed = new Set(['ceiling', 'bearing', 'load', 'water-down', 'water-up']);
const wallKind = cell => cell.kind === 'solid' || cell.kind === 'rock';
const isAtrium = cell => cell.form === 'atrium';
const isAir = cell => cell.kind === 'air';
const rock = { kind: 'rock' }, air = { kind: 'air' };
const bit = (mask, d) => Boolean(mask & (1 << d));
const brightness = value => Math.max(0, Math.min(15, Math.round(value) || 0));
const authoredBrightness = value => brightness(value > 0 && value < 1 ? value * 15 : value);

function horizontal(a, b, d, underground) {
  const od = opposite[d];
  if (bit(a.ports, d) && bit(b.ports, od)) {
    const socket = a.sockets?.[d] ?? b.sockets?.[od];
    return socket === 'jamb' ? 3 : socket === 'loggia' || socket === 'atrium-link' ? 1 : 2;
  }
  if (bit(a.window, d) || bit(b.window, od)) return 5;
  // Sides of rooms, cores and unported earth excavations are walls, even
  // when the adjacent volume happens to be empty. Outside, rails pass light.
  if (roomKinds.has(a.kind) || roomKinds.has(b.kind) || a.kind === 'core' || b.kind === 'core') return 0;
  if (underground && !(isAir(a) && isAir(b)) && !(isAtrium(a) && isAtrium(b))) return 0;
  if (a.sockets?.[d] === 'wall' || b.sockets?.[od] === 'wall') return 0;
  return 1;
}

function vertical(lower, upper, underground) {
  if (lower.cap) return 0;
  const a = lower.sockets?.[4], b = upper.sockets?.[5];
  if (verticalClosed.has(a) || verticalClosed.has(b)) return 0;
  if (lower.kind === 'core' || upper.kind === 'core') return lower.kind === upper.kind ? 2 : 0;
  if (lower.kind === 'stair' && upper.kind === 'landing') return 1;
  if (isAtrium(lower) && isAtrium(upper) && (isAir(upper) || b === 'atrium-link')) return 1;
  if (slabKinds.has(upper.kind) || roomKinds.has(lower.kind) && !isAtrium(lower)) return 0;
  // An actual span leaves air alongside its deck; a full-width bridge does not.
  if (upper.kind === 'bridge') return upper.ports & ((upper.dir & 1) ? 5 : 10) ? 0 : 3;
  if (upper.kind === 'deck' || upper.kind === 'canopy') return 3;
  if (underground && !isAir(lower) && !(lower.openSky || isAtrium(lower) || verticalOpen.has(a) && verticalOpen.has(b))) return 0;
  return 1;
}

function flood(values, links) {
  // Integer levels use 16 descending buckets. Positive losses mean an edge
  // can only enqueue a lower level; stale entries need no removal.
  const buckets = Array.from({ length: 16 }, () => []);
  for (let i = 0; i < values.length; i++) if (values[i]) buckets[values[i]].push(i);
  for (let level = 15; level > 1; level--) for (const i of buckets[level]) {
    if (values[i] !== level) continue;
    for (let d = 0; d < 6; d++) {
      const loss = links[i * 6 + d];
      if (!loss) continue;
      const next = i + offset[d], lit = level - loss;
      if (lit <= values[next]) continue;
      values[next] = lit;
      buckets[lit].push(next);
    }
  }
}

const inside = (x, y, z) => x >= -1 && x <= SIZE && z >= -1 && z <= SIZE && y >= MIN && y <= TOP;
const openKind = cell => !wallKind(cell) && (!roomKinds.has(cell.kind) || isAtrium(cell)) && !cell.cap && cell.kind !== 'core';
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
function materialAt(seed, x, z) {
  const field = .78 * fieldAt(seed, x, z, 22, 0x3564cca8) + .22 * fieldAt(seed, x, z, 7, 0x719f15aa);
  return field < .34 ? 1 : field < .57 ? 0 : field < .72 ? 2 : 3;
}

// A disabled upper district contains no walkable cell or occluder. Return
// a correctly shaped packet without assembling or flooding a halo graph.
function emptySkyEnvironment(seed, cx, cz, cy) {
  const area = SIZE * SIZE, volume = BAND_LEVELS * area;
  const light = new Uint8Array(volume).fill(15), water = new Uint8Array(volume), material = new Uint8Array(volume);
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    material[z * SIZE + x] = materialAt(seed, cx * SIZE + x, cz * SIZE + z);
  }
  for (let y = 1; y < BAND_LEVELS; y++) material.copyWithin(y * area, 0, area);
  return { environment: { y0: cy * BAND_LEVELS + LOWEST_LEVEL, light, water, material },
    materialAt: (x, z) => material[z * SIZE + x], sample: () => 0xff0f };
}

export function buildWorldLight(district, lampSites, traceLamps = true) {
  const { cy = 0, cx = 0, cz = 0, cells, halo, skyAbove } = district;
  const seed = seedHash(district.seed);
  if (cy > 0 && !cells.length) return emptySkyEnvironment(seed, cx, cz, cy);
  const count = AREA * HEIGHT, levels = new Array(count);
  for (let y = MIN; y <= TOP; y++) {
    // Below habitable layers an omitted voxel is earth, unless the planner
    // supplies explicit shaft air as a compound cell or halo descriptor.
    const fallback = cy < 0 || cy === 0 && y < 0 ? rock : air;
    levels.fill(fallback, (y - MIN) * AREA, (y - MIN + 1) * AREA);
  }
  // Unknown diagonal or remote faces do not invent transmitting sockets.
  for (let y = MIN; y <= TOP; y++) for (const z of [-1, SIZE]) for (const x of [-1, SIZE]) levels[edge(x, y, z)] = rock;
  for (const cell of halo ?? []) if (inside(cell.x, cell.y, cell.z)) levels[edge(cell.x, cell.y, cell.z)] = cell;
  for (const cell of cells) if (cell && inside(cell.x, cell.y, cell.z)) levels[edge(cell.x, cell.y, cell.z)] = cell;
  const links = new Uint8Array(count * 6), sky = new Uint8Array(count), lamp = new Uint8Array(count);
  const solid = new Uint8Array(count), rockByColumn = new Uint8Array(AREA);
  for (let z = -1; z <= SIZE; z++) for (let x = -1; x <= SIZE; x++) {
    rockByColumn[(z + 1) * XZ + x + 1] = materialAt(seed, cx * SIZE + x, cz * SIZE + z);
    for (let y = MIN; y <= TOP; y++) {
      const i = edge(x, y, z), cell = levels[i];
      if (wallKind(cell)) { solid[i] = 1; continue; }
      const topExposure = y === TOP && cy >= 0 && !halo && !(skyAbove && x <= 5 && z <= 5);
      if (openKind(cell) && (cell.openSky || topExposure)) sky[i] = 15;
      if (traceLamps) lamp[i] = Math.max(lamp[i], authoredBrightness(cell.lamp));
      if (traceLamps && lampSites && cell !== air && cell !== rock) for (const [px, py, pz, strength = 15] of lampSites(cell)) {
        const sx = Math.floor(px / TILE), sy = Math.floor(py / LEVEL), sz = Math.floor(pz / TILE);
        const j = inside(sx, sy, sz) && !wallKind(levels[edge(sx, sy, sz)]) ? edge(sx, sy, sz) : i;
        lamp[j] = Math.max(lamp[j], brightness(strength));
      }
      for (const d of [1, 2, 4]) {
        const nx = x + (d === 1), nz = z + (d === 2), ny = y + (d === 4);
        if (!inside(nx, ny, nz)) continue;
        const j = i + offset[d], next = levels[j];
        if (wallKind(next)) continue;
        const underground = cy < 0 || y < 0;
        const loss = d === 4 ? vertical(cell, next, underground) : horizontal(cell, next, d, underground);
        links[i * 6 + d] = links[j * 6 + opposite[d]] = loss;
      }
    }
  }
  // Direct, unobstructed columns don't lose a level per tile. The same shaft
  // can therefore bring daylight below grade; ordinary sideways paths fade.
  for (let y = TOP - 1; y >= MIN; y--) for (let z = -1; z <= SIZE; z++) for (let x = -1; x <= SIZE; x++) {
    const i = edge(x, y, z);
    if (sky[i + AREA] === 15 && links[i * 6 + 4] === 1 && openKind(levels[i])) sky[i] = 15;
  }
  flood(sky, links);
  if (traceLamps) flood(lamp, links);

  const volume = BAND_LEVELS * SIZE * SIZE;
  const light = new Uint8Array(volume), water = new Uint8Array(volume), material = new Uint8Array(volume);
  let p = 0;
  for (let y = LOWEST_LEVEL; y < LOWEST_LEVEL + BAND_LEVELS; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++, p++) {
    const i = edge(x, y, z), cell = levels[i];
    light[p] = sky[i] | (lamp[i] << 4);
    water[p] = cell.kind === 'canal' ? 1 : cell.feature === 'fountain' || cell.feature === 'basin' ? 2 : 0;
    material[p] = rockByColumn[i % AREA];
  }

  return {
    environment: { y0: cy * BAND_LEVELS + LOWEST_LEVEL, light, water, material },
    materialAt: (x, z) => rockByColumn[(clamp(z, -1, SIZE) + 1) * XZ + clamp(x, -1, SIZE) + 1],
    sample(x, y, z, nx = 0, ny = 0, nz = 0) {
      // Probe on the visible side of the polygon. Sampling a wall's far side
      // would light a closed room merely for sharing a corner with outdoors.
      const u = clamp((x + nx * .24) / TILE, -.499, SIZE + .499);
      const v = clamp((y + ny * .24) / LEVEL, MIN + .501, TOP + .499);
      const w = clamp((z + nz * .24) / TILE, -.499, SIZE + .499);
      const ax = Math.floor(u), ay = Math.floor(v), az = Math.floor(w), home = edge(ax, ay, az);
      const ix = Math.floor(u - .5), iy = Math.floor(v - .5), iz = Math.floor(w - .5);
      const tx = u - .5 - ix, ty = v - .5 - iy, tz = w - .5 - iz;
      const faces = home * 6;
      let S = 0, L = 0, blocked = 0;
      for (let dy = 0; dy < 2; dy++) for (let dz = 0; dz < 2; dz++) for (let dx = 0; dx < 2; dx++) {
        const X = ix + dx, Y = iy + dy, Z = iz + dz, i = edge(X, Y, Z);
        const weight = (dx ? tx : 1 - tx) * (dy ? ty : 1 - ty) * (dz ? tz : 1 - tz);
        const bX = X !== ax && !links[faces + (X > ax ? 1 : 3)];
        const bY = Y !== ay && !links[faces + (Y > ay ? 4 : 5)];
        const bZ = Z !== az && !links[faces + (Z > az ? 2 : 0)];
        const hidden = bX || bY || bZ || solid[i];
        const j = hidden ? home : i;
        S += sky[j] * weight;
        L += lamp[j] * weight;
        // Ambient occlusion estimates the two tangent walls and their corner;
        // the block behind the face must not darken every flat surface.
        const tangent = (bX && Math.abs(nx) < .5) || (bY && Math.abs(ny) < .5) || (bZ && Math.abs(nz) < .5);
        if (tangent || (solid[i] && !bX && !bY && !bZ)) blocked += weight;
      }
      return Math.round(S) | (Math.round(L) << 4) | (Math.round(255 - blocked * 127) << 8);
    },
  };
}
