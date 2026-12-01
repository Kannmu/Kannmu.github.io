import { SIZE, TILE, MIN_Y, MAX_Y, VOLUME, K, adjacent, bit, coordinates, hashAt,
  index, randomFrom, seedHash } from '../foldlight/world-grid.js';
import { BAND_LEVELS, LEVEL } from '../foldlight/grid.js';
import { diagnoseCirculation, solveVolumeSteps } from '../foldlight/world-wfc.js';
import { gateIndex, planCirculation } from './circulation.js';
import { cleanSeed } from './seed.js';

export { cleanSeed };
const EAST = 1;
const AIR = Object.freeze({ kind: K.air, ports: 0, dir: 0, weight: 1 });
const OPEN_FORMS = new Set(['bridge', 'court', 'terrace', 'stair-porch', 'catch-court']);
const DECK_FORMS = [['bridge', 1.45], ['veranda', 1.2], ['hall', 1.55], ['terrace', .88]];
const inLayer = (seed, cy, salt) => hashAt(seed, cy, 0, salt);
export const walkLevels = (seed, cy) => {
  const base = cy === 0 ? 0 : -1 + (inLayer(seed, cy, 0x9c5eb77b) & 1);
  return [base, base + 2, base + 4];
};

export function stairAt(seed, cx, cz) {
  const word = hashAt(seed, cx, cz, 0x72ec91a1);
  // The footprint and orientation belong to the whole column, not one band.
  return cx === 0 && cz === 0 ? { x: 2, z: 3, dir: EAST } :
    { x: 2 + word % 5, z: 2 + (word >>> 12) % 5, dir: (word >>> 26) & 3 };
}

export function sockets(seed, cx, cz, cy, dir) {
  if (dir >= 4) return [{ ...stairAt(seed, cx, cz), kind: K.core }];
  const isX = (dir & 1) !== 0;
  const plane = isX ? cx + Number(dir === EAST) : cz + Number(dir === 2);
  const along = isX ? cz : cx;
  return walkLevels(seed, cy).map((y, deck) => {
    // Both sides of a boundary sample the same lattice plane, along-coordinate and band.
    const word = hashAt(inLayer(seed, cy, 0x2c8ce94b + deck), plane, along, isX ? 0xd5148a8d : 0x63ac04c2);
    return { lane: 1 + word % (SIZE - 2), y, kind: K.deck };
  });
}

export function boundaryFor(seed, cx, cz, cy) {
  const faces = new Map();
  for (let d = 0; d < 6; d++) for (const socket of sockets(seed, cx, cz, cy, d)) {
    const i = d < 4 ? gateIndex(socket.lane, socket.y, d) : index(socket.x, d === 4 ? MAX_Y : MIN_Y, socket.z);
    faces.set(i * 6 + d, socket);
  }
  return (i, face) => faces.get(i * 6 + face);
}

const isPublic = module => !module.keep &&
  (module.kind === K.deck || module.kind === K.core || module.kind === K.stair || module.kind === K.landing);

export function planCastle(seed, cx, cz, cy) {
  const band = inLayer(seed, cy, 0xed7b6ac1);
  const rng = randomFrom(hashAt(band, cx, cz, 0x7d119e27));
  const shaft = stairAt(seed, cx, cz), levels = walkLevels(seed, cy);
  const gates = [0, 1, 2, 3].map(d => sockets(seed, cx, cz, cy, d));
  const dropWord = hashAt(seed, cx, cz, 0x5de10f21);
  const { paths, flights, blocked, spawn } = planCirculation(rng, levels, shaft, gates, dropWord, cy, cx === 0 && cz === 0);
  const options = Array.from({ length: VOLUME }, () => [AIR]);
  const footprint = new Set(blocked);
  for (const [i, spec] of paths) {
    const { x, y, z } = coordinates[i];
    footprint.add(z * SIZE + x);
    const styles = spec.form ? [[spec.form, 1]] : DECK_FORMS;
    const picks = spec.optional ? [{ ...AIR, weight: 1.2 }] : [];
    for (let flags = 0; ; flags = (flags - spec.extras) & spec.extras) {
      for (const [form, weight] of styles) picks.push({ kind: K.deck, ports: spec.ports | flags, form, dir: 0, weight,
        ...(spec.drop && { drop: spec.drop }) });
      if (flags === spec.extras) break;
    }
    options[i] = picks;
    // The slot below another deck must stay air; the eaves themselves fit below that deck.
    if (!spec.drop && !OPEN_FORMS.has(spec.form) && y + 1 < MAX_Y && !paths.has(adjacent(adjacent(i, 4), 4)) && rng() < .72) {
      options[adjacent(i, 4)] = [AIR, { kind: K.canopy, ports: 0, dir: 0, weight: 2.4 }];
    }
  }
  for (const [i, module] of flights) options[i] = [module];
  for (let y = MIN_Y; y <= MAX_Y; y++) {
    options[index(shaft.x, y, shaft.z)] = [{ kind: K.core, ports: levels.includes(y) ? bit(shaft.dir) : 0, dir: shaft.dir, weight: 1 }];
  }

  // Decorative stacks frame the routes but don't occupy a stair or a lightwell.
  for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
    if (footprint.has(z * SIZE + x)) continue;
    const cluster = hashAt(band, cx * 3 + Math.floor(x / 3), cz * 3 + Math.floor(z / 3), 0x41ca860f) / 0x100000000;
    if (rng() > .47 + cluster * .44) continue;
    const y = -1 + Math.floor(rng() * 5), i = index(x, y, z);
    const make = (form, weight) => ({ kind: K.deck, ports: 0, dir: 0, keep: true, form, weight });
    options[i] = [{ ...AIR, weight: .42 }, make('stack', 1.6), make('inverted', 1.38), make('pagoda', .62)];
    options[adjacent(i, 4)] = [AIR, { kind: K.canopy, ports: 0, dir: 0, weight: 2.05 }];
  }
  return { options, spawn, random: rng };
}

export function* connectivity(seed, cx, cz, cy) {
  const { options, spawn, random } = planCastle(seed, cx, cz, cy);
  const boundary = boundaryFor(seed, cx, cz, cy), offset = cy * BAND_LEVELS;
  const validate = modules => diagnoseCirculation(modules.map(mod => mod.keep ? AIR : mod), spawn, offset);
  const solved = yield* solveVolumeSteps(options, random, VOLUME, boundary, offset, { validate });
  return { ...solved, spawn, boundary, traversable: isPublic };
}

export function* buildCastleSteps(seedText, cx, cz, cy) {
  const seed = seedHash(cleanSeed(seedText));
  const { modules, spawn, stats } = yield* connectivity(seed, cx, cz, cy);
  const detailSeed = hashAt(inLayer(seed, cy, 0x67d34571), cx, cz, 0x9e3779b9);
  const origin = cx === 0 && cz === 0 && cy === 0;
  const cells = [];
  for (let i = 0; i < VOLUME; i++) {
    const mod = modules[i];
    // Each flight meshes its own upper landing, including the floor at the next level.
    if (mod.kind === K.air || mod.kind === K.canopy || mod.kind === K.landing) continue;
    const { x, y, z } = coordinates[i];
    const above = modules[adjacent(i, 4)];
    const kind = mod.kind === K.core ? 'core' : mod.kind === K.stair ? 'stair' : mod.keep ? 'keep' : 'deck';
    cells.push({ x, y, z, kind, dir: mod.dir, ports: mod.ports, form: mod.form, ...(mod.drop && { drop: mod.drop }),
      canopy: !mod.drop && (mod.form === 'gatehouse' || mod.form === 'stair-gate' ||
        above?.kind === K.canopy && !OPEN_FORMS.has(mod.form)),
      variation: hashAt(detailSeed ^ y, x, z, 0xa184b0d1) });
  }
  const start = coordinates[spawn];
  const pose = { x: (start.x + .5) * TILE, y: start.y * LEVEL, z: (start.z + (origin ? .7 : .5)) * TILE };
  return { cx, cz, cy, cells, spawn: pose, solve: stats };
}
