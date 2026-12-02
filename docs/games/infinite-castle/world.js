import { SIZE, TILE, MIN_Y, MAX_Y, K, coordinates, hashAt, index, randomFrom, seedHash } from '../foldlight/world-grid.js';
import { BAND_LEVELS, DIRECTIONS, LEVEL } from '../foldlight/grid.js';
import { diagnoseCirculation, diagnoseVolume } from '../foldlight/world-wfc.js';
import { collapseCirculation, gateIndex, observe } from './circulation.js';
import { collapseArchitecture } from './architecture.js';
import { cleanSeed } from './seed.js';

export { cleanSeed };
const inLayer = (seed, cy, salt) => hashAt(seed, cy, 0, salt);
const columnCandidates = [], laneCandidates = [];
for (let lane = 1; lane < SIZE - 1; lane++) laneCandidates.push({ lane, weight: 1 + .12 * Math.min(lane, SIZE - 1 - lane) });
for (let z = 2; z < SIZE - 2; z++) for (let x = 2; x < SIZE - 2; x++) for (let dir = 0; dir < 4; dir++) {
  columnCandidates.push({ x, z, dir, weight: 1 + .15 * Math.min(x, z, SIZE - 1 - x, SIZE - 1 - z) });
}
const rhythms = [{ base: -1, weight: 1 }, { base: 0, weight: 1 }];
// Every shared face has at least one open crossing, with no preferred deck.
const edgeProfiles = [1, 2, 4, 3, 5, 6, 7].map((mask, i) => ({ mask, weight: i < 3 ? 1.8 : i < 6 ? .65 : .14 }));

export function walkLevels(seed, cy) {
  const { base } = observe(rhythms, randomFrom(inLayer(seed, cy, 0x9c5eb77b)));
  return [base, base + 2, base + 4];
}

// A contract is sampled only from coordinates shared by both consumers. The
// stack never needs to know which district or band was requested first.
export function stairAt(seed, cx, cz) {
  const { x, z, dir } = observe(columnCandidates, randomFrom(hashAt(seed, cx, cz, 0x72ec91a1)));
  return { x, z, dir };
}

export function sockets(seed, cx, cz, cy, dir) {
  if (dir >= 4) return [{ ...stairAt(seed, cx, cz), kind: K.core }];
  const isX = (dir & 1) !== 0;
  const plane = isX ? cx + Number(dir === 1) : cz + Number(dir === 2);
  const along = isX ? cz : cx;
  const axisSalt = isX ? 0xd5148a8d : 0x63ac04c2;
  const profileWord = hashAt(inLayer(seed, cy, 0x12d58afb), plane, along, axisSalt);
  const { mask } = observe(edgeProfiles, randomFrom(profileWord));
  return walkLevels(seed, cy).map((y, deck) => {
    const word = hashAt(inLayer(seed, cy, 0x2c8ce94b + deck), plane, along, axisSalt);
    const { lane } = observe(laneCandidates, randomFrom(word));
    return { lane, y, kind: K.deck, open: Boolean(mask & (1 << deck)) };
  });
}

function boundaryFrom(gates, shaft) {
  const faces = new Map();
  for (let d = 0; d < gates.length; d++) for (const socket of gates[d]) {
    faces.set(gateIndex(socket.lane, socket.y, d) * 6 + d, socket);
  }
  const { x, z } = shaft, socket = { ...shaft, kind: K.core };
  faces.set(index(x, MAX_Y, z) * 6 + 4, socket);
  faces.set(index(x, MIN_Y, z) * 6 + 5, socket);
  return (i, face) => faces.get(i * 6 + face);
}

const gateContracts = (seed, cx, cz, cy) => [0, 1, 2, 3].map(d => sockets(seed, cx, cz, cy, d));
export const boundaryFor = (seed, cx, cz, cy) => boundaryFrom(gateContracts(seed, cx, cz, cy), stairAt(seed, cx, cz));
const traversable = module => module.kind !== K.air;

export function* connectivity(seed, cx, cz, cy) {
  const band = inLayer(seed, cy, 0xed7b6ac1), gates = gateContracts(seed, cx, cz, cy);
  const random = randomFrom(hashAt(band, cx, cz, 0x7d119e27));
  const shaft = stairAt(seed, cx, cz), levels = walkLevels(seed, cy);
  const solved = yield* collapseCirculation(random, levels, shaft, gates);
  const boundary = boundaryFrom(gates, shaft), offset = cy * BAND_LEVELS;
  const problem = diagnoseVolume(solved.modules, boundary, offset) ?? diagnoseCirculation(solved.modules, solved.spawn, offset);
  if (problem) throw new Error(`Castle: inconsistent collapsed district: ${JSON.stringify(problem)}`);
  return { ...solved, boundary, traversable };
}

export function* buildCastleSteps(seedText, cx, cz, cy) {
  const seed = seedHash(cleanSeed(seedText));
  const { modules, spawn, launch, blocked, stats } = yield* connectivity(seed, cx, cz, cy);
  const cells = [];
  for (let i = 0; i < modules.length; i++) {
    const mod = modules[i];
    // The flight provides the landing's visible floor and collision in the same mesh.
    if (mod.kind === K.air || mod.kind === K.landing) continue;
    const kind = mod.kind === K.core ? 'core' : mod.kind === K.stair ? 'stair' : 'deck';
    const { dir, ports, role, drop, runway } = mod;
    cells.push({ ...coordinates[i], kind, dir, ports, ...(role && { role }), ...(drop && { drop }), ...(runway && { runway }) });
  }
  // Keep the landing clearance even though the flight renders the landing itself.
  const dressed = yield* collapseArchitecture(cells, seed, cx, cz, cy, blocked, modules);
  const { x, y, z } = coordinates[spawn], [dx, dz] = DIRECTIONS[launch];
  const pose = { x: (x + .5) * TILE, y: y * LEVEL, z: (z + .5) * TILE, yaw: Math.atan2(-dx, -dz), pitch: -.23 };
  return { cx, cz, cy, cells: dressed, spawn: pose, solve: stats };
}
