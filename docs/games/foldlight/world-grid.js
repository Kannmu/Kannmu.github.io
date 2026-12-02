import { SIZE, DIRECTIONS, LOWEST_LEVEL, BAND_LEVELS } from './grid.js';

export { SIZE, TILE, LEVEL, WIDTH } from './grid.js';
export const MIN_Y = LOWEST_LEVEL;
export const MAX_Y = MIN_Y + BAND_LEVELS - 1;
export const AREA = SIZE * SIZE;
export const VOLUME = AREA * (MAX_Y - MIN_Y + 1);
export const DX = DIRECTIONS.map(([dx]) => dx);
export const DZ = DIRECTIONS.map(([, dz]) => dz);
export const opposite = (dir) => (dir + 2) & 3;
export const oppositeFace = Object.freeze([2, 3, 0, 1, 5, 4]);
export const forwardFaces = Object.freeze([1, 2, 4]);
export const UP = 4, DOWN = 5;
export const isEdge = (x, z) => x === 0 || z === 0 || x === SIZE - 1 || z === SIZE - 1;
export const bit = (dir) => 1 << dir;
export const index = (x, y, z) => (y - MIN_Y) * AREA + z * SIZE + x;
export const inBounds = (x, y, z) => x >= 0 && x < SIZE && z >= 0 && z < SIZE && y >= MIN_Y && y <= MAX_Y;
export const coordinates = Array.from({ length: VOLUME }, (_, i) => ({
  x: i % SIZE,
  y: Math.floor(i / AREA) + MIN_Y,
  z: Math.floor(i / SIZE) % SIZE,
}));
export const neighbors = Int16Array.from(coordinates.flatMap(({ x, y, z }) => [
  ...DX.map((dx, dir) => [x + dx, y, z + DZ[dir]]),
  [x, y + 1, z], [x, y - 1, z],
].map(([nx, ny, nz]) => inBounds(nx, ny, nz) ? index(nx, ny, nz) : -1)));
export const adjacent = (i, dir) => neighbors[i * 6 + dir];

export const K = Object.freeze({
  air: 0, street: 1, court: 2, canal: 3, room: 4, gallery: 5, bridge: 6,
  stair: 7, landing: 8, terrace: 9, roof: 10, solid: 11, tower: 12, core: 13, deck: 14, canopy: 15,
});
export const KIND_NAMES = Object.keys(K);
export const isEnclosed = (kind) => kind === K.room || kind === K.gallery || kind === K.tower;
export const isWalkable = (kind) => isEnclosed(kind) || kind === K.street || kind === K.court ||
  kind === K.bridge || kind === K.terrace || kind === K.stair || kind === K.core || kind === K.deck;

function mix(word) {
  word = Math.imul(word ^ (word >>> 16), 0x7feb352d);
  word = Math.imul(word ^ (word >>> 15), 0x846ca68b);
  return (word ^ (word >>> 16)) >>> 0;
}

export function seedHash(seed) {
  const text = String(seed ?? 0);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return mix(hash);
}

export function hashAt(seed, x, z, salt) {
  // Fold the high words as well, so far districts do not repeat at 2^32.
  let state = mix(seed ^ salt);
  state = mix(state ^ x);
  state = mix(state ^ Math.floor(x / 0x100000000));
  state = mix(state ^ z);
  return mix(state ^ Math.floor(z / 0x100000000));
}

export function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    return mix(state) / 0x100000000;
  };
}

function edgeWord(seed, cx, cz, dir, saltX, saltZ) {
  const axisX = (dir & 1) !== 0;
  const plane = axisX ? cx + Number(dir === 1) : cz + Number(dir === 2);
  return hashAt(seed, plane, axisX ? cz : cx, axisX ? saltX : saltZ);
}

// Name an edge by its lattice plane and the coordinate along that plane.
export function edgeLanes(seed, cx, cz, dir) {
  const word = edgeWord(seed, cx, cz, dir, 0xdf94ab3b, 0x2de08a23);
  const lane = 1 + (word % (SIZE - 2));
  if (((word >>> 10) & 3) !== 0) return [lane];
  const choices = [];
  for (let i = 1; i < SIZE - 1; i++) if (Math.abs(lane - i) >= 3) choices.push(i);
  const other = choices[(word >>> 18) % choices.length];
  return lane < other ? [lane, other] : [other, lane];
}

export const HIGH_GATE_Y = 2;
export const LOW_GATE_Y = -1;

export function edgeSockets(seed, cx, cz, dir) {
  const grade = edgeLanes(seed, cx, cz, dir);
  const sockets = grade.map((lane) => ({ lane, y: 0 }));
  const word = edgeWord(seed, cx, cz, dir, 0x4c62a2bf, 0xa82f14db);
  if ((word & 7) < 3) {
    const lanes = [];
    for (let lane = 1; lane < SIZE - 1; lane++) if (!grade.includes(lane)) lanes.push(lane);
    sockets.push({ lane: lanes[(word >>> 8) % lanes.length], y: HIGH_GATE_Y });
  }
  const buried = edgeWord(seed, cx, cz, dir, 0xa63c7197, 0x4936cc8d);
  if ((buried & 7) < 2) {
    const lanes = [];
    for (let lane = 1; lane < SIZE - 1; lane++) if (!sockets.some(socket => socket.lane === lane)) lanes.push(lane);
    sockets.push({ lane: lanes[(buried >>> 8) % lanes.length], y: LOW_GATE_Y });
  }
  return sockets;
}

// A world-aligned field, not a random color or a hard 3x3 plot assignment.
export function fieldAt(seed, x, z, spacing, salt) {
  const ix = Math.floor(x / spacing), iz = Math.floor(z / spacing);
  const u = x / spacing - ix, v = z / spacing - iz;
  const s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v);
  const sample = (a, b) => hashAt(seed, a, b, salt) / 0x100000000;
  const a = sample(ix, iz), b = sample(ix, iz + 1);
  const north = a + (sample(ix + 1, iz) - a) * s;
  const south = b + (sample(ix + 1, iz + 1) - b) * s;
  return north + (south - north) * t;
}

export function reliefAt(seed, cx, cz) {
  const spacing = 5;
  const x = Math.floor(cx / spacing), z = Math.floor(cz / spacing);
  const u = (cx / spacing) - x, v = (cz / spacing) - z;
  const sample = (a, b) => (hashAt(seed, a, b, 0xa87cf56b) >>> 24) / 255;
  const row = (b) => sample(x, b) * (1 - u) + sample(x + 1, b) * u;
  return Math.min(2, Math.floor(3 * (row(z) * (1 - v) + row(z + 1) * v)));
}
