import { BAND_LEVELS } from './grid.js';
import { TILE, LEVEL, K, KIND_NAMES, coordinates, adjacent, opposite, bit, isEnclosed, isWalkable, seedHash, hashAt, randomFrom } from './world-grid.js';
import { planVolume, moduleOptions } from './world-plan.js';
import { coreAt, planGradeCore, planStratum, stratumBoundary, upperCornerOccupied } from './world-stratum.js';
import { ornamentCorners } from './world-grammar.js';
import { solveVolumeSteps, diagnoseCirculation } from './world-wfc.js';

export { SIZE, TILE, LEVEL, WIDTH } from './grid.js';
export { coreAt, CORE_DIR, stratumLevel, stratumSockets } from './world-stratum.js';

function guardEdges(i, modules) {
  const { kind, dir, ports } = modules[i];
  if (kind === K.stair || kind === K.landing) return 15 & ~bit(dir) & ~bit(opposite(dir));
  if (!isWalkable(kind) || kind === K.room || kind === K.tower || kind === K.core) return 0;
  let rails = 0;
  for (let d = 0; d < 4; d++) {
    if (ports & bit(d)) continue;
    const n = modules[adjacent(i, d)]?.kind ?? K.air;
    if (isEnclosed(n) || n === K.solid || n === K.core) continue;
    if (kind !== K.gallery || coordinates[i].y >= 0) rails |= bit(d);
  }
  return rails;
}

export function* generateDistrictSteps(seed, cx, cz, cy = 0, { observationBudget } = {}) {
  if (!Number.isInteger(cy) || cy > 0) throw new RangeError(`WFC district band ${cy} is above the world envelope`);
  const word = seedHash(seed);
  const districtWord = hashAt(cy === 0 ? word : hashAt(word, cy, 0, 0x7db92ddb), cx, cz, 0x5128d66b);
  let random = randomFrom(districtWord);
  const style = Math.floor(random() * 4);
  const core = coreAt(word, cx, cz);
  let plan;
  if (cy === 0) {
    plan = planVolume(word, cx, cz, random, style);
    if (core && upperCornerOccupied(plan.slots)) {
      // Replan if the elevated route used the core's reserved corner.
      random = randomFrom(districtWord);
      random();
      plan = planVolume(word, cx, cz, random, style, true);
    }
  } else {
    plan = planStratum(word, cx, cz, cy, random);
  }
  if (cy === 0 && core) planGradeCore(plan.slots);
  const boundary = stratumBoundary(word, cx, cz, cy);
  const yOffset = cy * BAND_LEVELS;
  const options = plan.options ?? moduleOptions(plan.slots);
  // The unextended scaffold (before optional branches and ornament) supplies a
  // known candidate. It is checked against the exact same contracts on recovery.
  const witness = options.map(domain => domain[0]);
  const validate = modules => diagnoseCirculation(modules, plan.spawn, yOffset);
  yield;
  let layout;
  try {
    layout = yield* solveVolumeSteps(options, random, observationBudget, boundary, yOffset, { witness, validate });
  } catch (error) {
    throw new Error(`WFC district ${cx},${cy},${cz} (seed ${JSON.stringify(seed)}): ${error.message}`);
  }
  const { modules } = layout;
  const cells = [];
  const gates = [];
  for (let i = 0; i < modules.length; i++) {
    const { kind, ports, dir, typed, frontage, form, cap } = modules[i];
    if (kind === K.air) continue;
    const { x, y, z } = coordinates[i];
    const variant = hashAt(districtWord, x, z, y * 137 + kind * 53) & 3;
    const cell = { x, y, z, kind: KIND_NAMES[kind], ports, rails: guardEdges(i, modules), dir, variant };
    const corners = ornamentCorners(kind, hashAt(districtWord, x, z, 0x39603aa5 ^ (y * 137 + kind * 53)));
    if (corners !== undefined) cell.corners = corners;
    if (cap) cell.cap = true;
    if (typed & ports) { cell.typed = typed & ports; cell.frontage = frontage; }
    if (form) cell.form = form;
    if (y < 0 && plan.openSky?.[adjacent(i, 4)]) cell.openSky = true;
    if (i === plan.landmark) cell.feature = plan.landmarkId;
    cells.push(cell);
    for (let d = 0; d < 4; d++) {
      if (adjacent(i, d) < 0 && ports & bit(d)) gates.push({ x, y, z, dir: d });
    }
  }
  const { x, y, z } = coordinates[plan.spawn];
  const focus = coordinates[plan.focus];
  const spawn = { x: (x + 0.5) * TILE, y: y * LEVEL, z: (z + 0.5) * TILE, yaw: Math.atan2(x - focus.x, z - focus.z) };
  return {
    cx, cz, cy, seed, word: districtWord, style, cells, spawn, gates, core, center: { ...coordinates[plan.center] },
    landmarkId: plan.landmarkId, landmarkCell: plan.landmark < 0 ? null : { ...coordinates[plan.landmark] },
    focus: { ...focus }, skeleton: plan.skeleton, relief: plan.relief,
    recovered: layout.recovered, solve: layout.stats,
  };
}

export function generateDistrict(seed, cx, cz, cy = 0, limits) {
  const steps = generateDistrictSteps(seed, cx, cz, cy, limits);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}
