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
