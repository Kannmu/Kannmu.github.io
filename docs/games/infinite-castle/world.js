import { K, coordinates, seedHash } from '../foldlight/world-grid.js';
import { BAND_HEIGHT, WIDTH, bandBase } from '../foldlight/grid.js';
import { solveMicroDistrict } from './micro-wfc.js';
import { decorateMicroCells } from './architecture.js';
import { districtTopology, sockets, towerAxes } from './castle-topology.js';
import { cleanSeed } from './seed.js';
import { macroVolumeParts, macroEntry } from './macro-wfc.js';

export { cleanSeed, districtTopology, sockets };
export { keepSockets, overlookAt } from './castle-topology.js';
// Diagnostic compatibility: these are boundary elevations, not generation layers.
export const walkLevels = (seed, cy, cx = 0, cz = 0) => [...new Set(districtTopology(seed, cx, cz, cy).gates.flat().map(s => s.y))].sort((a, b) => a - b);
export const stairAt = (seed, cx, cz, plane = 0) => towerAxes(seed, cx, cz, plane)[0];

export function* connectivity(seed, cx, cz, cy) {
  const topology = districtTopology(seed, cx, cz, cy);
  return yield* solveMicroDistrict(seed, cx, cz, cy, topology);
}

export function* buildCastleSteps(seedText, cx, cz, cy) {
  const seed = seedHash(cleanSeed(seedText));
  const allParts = macroVolumeParts(seed, [cx * WIDTH, bandBase(cy)-.5, cz * WIDTH],
    [(cx + 1) * WIDTH, bandBase(cy + 1), (cz + 1) * WIDTH]);
  const { modules, reserved, stats, topology } = yield* connectivity(seed, cx, cz, cy);
  const cells = [];
  for (const [i, m] of modules.entries()) {
    if (m.kind === K.air) continue;
    cells.push({...coordinates[i], ...m, kind:'deck'});
  }
  const entry = macroEntry(seed, false);
  yield* decorateMicroCells(cells,seed,cx,cz,cy);
  const local = p => p.cx===cx && p.cy===cy && p.cz===cz ? {x:p.x-cx*WIDTH,y:p.y-cy*BAND_HEIGHT,
    z:p.z-cz*WIDTH,yaw:p.yaw,pitch:p.pitch} : null;
  return {cx,cz,cy,cells,solve:stats,topology,macroParts:allParts,reserved:[...reserved],
    spawn:local(entry),overlook:local(macroEntry(seed,true))};
}
