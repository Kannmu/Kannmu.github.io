import { BAND_BOTTOM, BAND_HEIGHT, BAND_LEVELS, DIRECTIONS, LEVEL, TILE, WIDTH } from '../foldlight/grid.js';
import { K, SIZE, seedHash } from '../foldlight/world-grid.js';
import { macroAt, macroEntry, macroFace, macroVolumeParts } from './macro-wfc.js';
import { cleanSeed } from './seed.js';

const rootOf = seed => typeof seed === 'number' ? seed >>> 0 : seedHash(seed);
const opposite = face => [2, 3, 0, 1, 5, 4][face];
const gateFor = (seed, cx, cz, cy, face) => {
  const base = [cx * WIDTH, cy * BAND_HEIGHT + BAND_BOTTOM, cz * WIDTH];
  const max = [base[0] + WIDTH, base[1] + BAND_HEIGHT, base[2] + WIDTH];
  const parts = macroVolumeParts(seed, base, max).filter(part => {
    if (!['deck', 'landing', 'floor', 'span', 'crossing'].includes(part.role)) return false;
    const edge = face === 0 ? part.min[2] <= base[2] + .01 : face === 1 ? part.max[0] >= max[0] - .01 :
      face === 2 ? part.max[2] >= max[2] - .01 : part.min[0] <= base[0] + .01;
    return edge;
  }).sort((a, b) => a.y - b.y || a.x - b.x || a.z - b.z);
  const part = parts[0];
  if (!part) return [];
  const along = face & 1 ? part.z : part.x, origin = face & 1 ? base[2] : base[0];
  const lane = Math.max(1, Math.min(SIZE - 2, Math.floor((along - origin) / TILE)));
  const y = Math.max(-1, Math.min(2, Math.floor((part.y - base[1]) / LEVEL)));
  const style = part.role === 'span' || part.role === 'crossing' ? 'bridge' : 'hall';
  return [{ lane, y, kind: K.deck, style, open: true, ridgeAxis: face & 1,
    palette: Math.min(2, Math.floor((part.mood ?? .5) * 3)), mood: part.mood ?? .5,
    hallId: style === 'bridge' ? '' : `hall:${part.compositeId}` }];
};

export function sockets(seed, cx, cz, cy, face) {
  if (face >= 4) return towerAxes(seed, cx, cz, cy + Number(face === 4));
  return gateFor(rootOf(seed), cx, cz, cy, face);
}

export function towerAxes(seed, cx, cz, plane = 0) {
  seed = rootOf(seed);
  const macro = macroAt(seed, (cx + .5) * WIDTH, plane * BAND_HEIGHT, (cz + .5) * WIDTH);
  if (macro.type !== 'tower-core' && macro.type !== 'cascade-stair') return [];
  return [{ x: 4, z: 4, dir: macro.gravityFace & 3, kind: K.core, vertical: true,
    axisId: `macro-tower:${Math.floor((cx + .5) * WIDTH / 32)},${Math.floor((cz + .5) * WIDTH / 32)},${plane}`, ridgeAxis: macro.gravityFace & 1,
    palette: Math.min(2, Math.floor(macro.field.mood * 3)) }];
}

export function keepSockets() { return []; }

export function districtTopology(seed, cx, cz, cy) {
  seed = rootOf(seed);
  const macro = macroAt(seed, (cx + .5) * WIDTH, cy * BAND_HEIGHT + LEVEL, (cz + .5) * WIDTH);
  const voidSpace = macro.type === 'abyss';
  const gates = [0, 1, 2, 3].map(face => sockets(seed, cx, cz, cy, face));
  const bottom = towerAxes(seed, cx, cz, cy), top = towerAxes(seed, cx, cz, cy + 1);
  const shafts = [...new Map([...bottom, ...top].map(axis => [axis.axisId, axis])).values()];
  return { void: voidSpace, well: { inside: voidSpace }, field: macro.field, word: macro.seed,
    approaches: gates.map(face => face[0]), gates, gateVoids: gates.map(face => !face.length), bottom, top,
    keeps: { bottom: [], top: [], run: null }, shafts, corners: [], bridges: [], macro };
}

export function overlookAt(seedText) {
  return macroEntry(seedHash(cleanSeed(seedText)), true);
}

export const wellAt = (seed, x, y, z) => ({ inside: macroAt(seed, x, y, z).type === 'abyss', cx: Math.floor(x / WIDTH), cz: Math.floor(z / WIDTH), low: -Infinity, high: Infinity, bottom: -Infinity, top: Infinity });
