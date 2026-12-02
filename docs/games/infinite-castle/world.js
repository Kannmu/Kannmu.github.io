import { K, MIN_Y, MAX_Y, SIZE, TILE, VOLUME, adjacent, coordinates, index, randomFrom, seedHash } from '../foldlight/world-grid.js';
import { BAND_LEVELS, DIRECTIONS, LEVEL, WIDTH } from '../foldlight/grid.js';
import { diagnoseCirculation, solveVolumeSteps } from '../foldlight/world-wfc.js';
import { castleFieldAt, wellAt } from './castle-field.js';
import { circulationDomains, gateIndex } from './circulation.js';
import { collapseArchitecture } from './architecture.js';
import { districtTopology, sockets, towerAxes } from './castle-topology.js';
import { cleanSeed } from './seed.js';

export { cleanSeed, districtTopology, sockets };
export { keepSockets, overlookAt } from './castle-topology.js';
// Diagnostic compatibility: these are boundary elevations, not generation layers.
export const walkLevels = (seed, cy, cx = 0, cz = 0) => [...new Set(districtTopology(seed, cx, cz, cy).gates.flat().map(s => s.y))].sort((a, b) => a - b);
export const stairAt = (seed, cx, cz, plane = 0) => towerAxes(seed, cx, cz, plane)[0];

function boundaryOf({ gates, bottom, top, shafts }, local = false) {
  const lookup = new Map();
  gates.forEach((face, d) => face.forEach(s => lookup.set(gateIndex(s.lane, s.y, d) * 6 + d, s)));
  // The shared grammar requires a footing under a bottom core. Supply a
  // local-only footing even when the real lower band has no shaft here.
  for (const s of local ? shafts : bottom) lookup.set(index(s.x, MIN_Y, s.z) * 6 + 5, s);
  for (const s of top) lookup.set(index(s.x, MAX_Y, s.z) * 6 + 4, s);
  return (i, face) => lookup.get(i * 6 + face);
}
export const boundaryFor = (seed, cx, cz, cy) => boundaryOf(districtTopology(seed, cx, cz, cy));

export function* connectivity(seed, cx, cz, cy) {
  const topology = districtTopology(seed, cx, cz, cy), boundary = boundaryOf(topology), field = new Array(VOLUME);
  if (topology.void) {
    const reserved = new Set(), air = Object.freeze({ kind: K.air, dir: 0, ports: 0 });
    return { topology, boundary, modules: Array(VOLUME).fill(air), spawn: -1, launch: -1, blocked: reserved, reserved,
      field: [], stats: { flights: 0, changed: 0, shafts: 0, volume: { fallback: null, observations: 0 } } };
  }
  const offset = cy * BAND_LEVELS;
  for (const [i, { x, y, z }] of coordinates.entries()) {
    field[i] = castleFieldAt(seed, (cx * SIZE + x + .5) * TILE, (offset + y + .5) * LEVEL, (cz * SIZE + z + .5) * TILE);
    if ((i & 63) === 63) yield;
  }
  const random = randomFrom(topology.word), plan = yield* circulationDomains(topology, field, random);
  const { witness, spawn, launch, protectedAir, slots } = plan;
  const { modules, stats: volume } = yield* solveVolumeSteps(slots, random, VOLUME * 3, boundaryOf(topology, true), offset,
    { witness, validate: selected => diagnoseCirculation(selected, spawn, offset) });
  const reserved = new Set(protectedAir);
  let flights = 0, changed = 0;
  for (const [i, m] of modules.entries()) {
    if (m.kind === K.stair) flights++;
    if (m.kind !== witness[i].kind) changed++;
    if (m.kind === K.air) continue;
    reserved.add(i);
    const above = adjacent(i, 4);
    if (above >= 0) reserved.add(above);
  }
  return { modules, spawn, launch, blocked: reserved, reserved, boundary, topology, field,
    stats: { flights, changed, shafts: topology.shafts.length, volume } };
}

export function* buildCastleSteps(seedText, cx, cz, cy) {
  const seed = seedHash(cleanSeed(seedText));
  const { modules, spawn, launch, reserved, stats, topology, field } = yield* connectivity(seed, cx, cz, cy);
  if (topology.void) return { cx, cz, cy, cells: [], solve: stats, topology, reserved: [], blocked: reserved, spawn: null };
  const cells = [];
  for (const [i, m] of modules.entries()) {
    if (m.kind === K.air || m.kind === K.landing) continue;
    const { dir, ports, role, drop, runway, contract, bridgeSpan, platformHalf, outlook } = m;
    cells.push({ ...coordinates[i], kind: m.kind === K.core ? 'core' : m.kind === K.stair ? 'stair' : 'deck',
      dir, ports, role, drop, runway, contract, ...(bridgeSpan && { bridgeSpan }), ...(platformHalf && { platformHalf }),
      ...(m.cap && { shaftTop: true }), ...(m.shaftBottom && { shaftBottom: true }),
      ...(outlook !== undefined && { outlook }), ...(m.hall && { hall: m.hall }), ...(m.hallCanopy && { hallCanopy: m.hallCanopy }) });
  }
  const dressed = yield* collapseArchitecture(cells, seed, cx, cz, cy, reserved, modules, field, topology.keeps);
  const { x, y, z } = coordinates[spawn], [dx, dz] = DIRECTIONS[launch];
  const ledge = dressed.find(c => c.role === 'overlook');
  let overlook;
  if (ledge) {
    const [ex, ez] = DIRECTIONS[ledge.outlook], px = (ledge.x + .5) * TILE + ex * 1.8, pz = (ledge.z + .5) * TILE + ez * 1.8;
    const well = wellAt(seed, (cx + ex + .5) * WIDTH, cy * BAND_LEVELS * LEVEL, (cz + ez + .5) * WIDTH);
    const vx = (well.cx - cx + .5) * WIDTH - px, vz = (well.cz - cz + .5) * WIDTH - pz;
    overlook = { x: px, y: ledge.y * LEVEL, z: pz, yaw: Math.atan2(-vx, -vz), pitch: -.19 };
  }
  return { cx, cz, cy, cells: dressed, solve: stats, topology, reserved: [...reserved], blocked: reserved,
    ...(overlook && { overlook }),
    spawn: { x: (x + .5) * TILE, y: y * LEVEL, z: (z + .5) * TILE, yaw: Math.atan2(-dx, -dz), pitch: -.16 } };
}
