import { BAND_LEVELS } from './grid.js';
import { TILE, LEVEL, K, KIND_NAMES, coordinates, adjacent, opposite, bit, isEnclosed, isWalkable, seedHash, hashAt, randomFrom } from './world-grid.js';
import { planVolume, moduleOptions } from './world-plan.js';
import { coreAt, gradeCore, planStratum, stratumBoundary, upperCornerOccupied } from './world-stratum.js';
import { solveVolumeSteps, validateVolume } from './world-wfc.js';

export { SIZE, TILE, LEVEL, WIDTH } from './grid.js';
export { coreAt, CORE_DIR, stratumLevel, stratumSockets } from './world-stratum.js';

const LANDMARKS = {
  fountain: 'Fountain of Light',
  basin: 'Mirror Basin',
  vault: 'Lantern Vault',
  belfry: 'Crown Belfry',
};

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

function allReachable(modules, start) {
  const seen = new Uint8Array(modules.length), queue = [];
  const usable = kind => isWalkable(kind) || kind === K.landing;
  function visit(i) {
    if (i < 0 || seen[i] || !usable(modules[i]?.kind)) return;
    queue.push(i);
    seen[i] = 1;
  }
  visit(start);
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n], { kind, ports } = modules[i];
    for (let d = 0; d < 4; d++) if (ports & bit(d)) visit(adjacent(i, d));
    if (kind === K.stair || kind === K.core) visit(adjacent(i, 4));
    if (kind === K.landing || kind === K.core) visit(adjacent(i, 5));
  }
  return modules.every(({ kind }, i) => !usable(kind) || seen[i]);
}

export function* generateDistrictSteps(seed, cx, cz, cy = 0) {
  const word = seedHash(seed);
  const districtWord = hashAt(cy === 0 ? word : hashAt(word, cy, 0, 0x7db92ddb), cx, cz, 0x5128d66b);
  let random = randomFrom(districtWord);
  const style = Math.floor(random() * 4);
  const core = coreAt(word, cx, cz);
  let plan;
  if (cy === 0) {
    plan = planVolume(word, cx, cz, random, style);
    if (core && upperCornerOccupied(plan.slots)) {
      // A rare skyway uses this corner; reroute it with the core's footprint reserved.
      random = randomFrom(districtWord);
      random();
      plan = planVolume(word, cx, cz, random, style, true);
    }
  } else {
    plan = planStratum(word, cx, cz, cy, random);
  }
  const boundary = stratumBoundary(word, cx, cz, cy);
  const yOffset = cy * BAND_LEVELS;
  const needsGradeCore = cy === 0 && core;
  const gradeBoundary = needsGradeCore ? (i, d) => d < 4 ? boundary(i, d) : undefined : boundary;
  yield;
  const layout = yield* solveVolumeSteps(plan.options ?? moduleOptions(plan.slots), random, undefined, gradeBoundary, yOffset);
  let { modules } = layout;
  if (needsGradeCore) {
    // The corner becomes a fixed domain in a second pass so the original WFC
    // choices and random sequence elsewhere in the district do not change.
    const fixed = gradeCore(modules).map(module => [module]);
    ({ modules } = yield* solveVolumeSteps(fixed, random, undefined, boundary, yOffset));
  }
  if (!validateVolume(modules, boundary, yOffset) || !allReachable(modules, plan.spawn)) {
    throw new Error(`Strata plan: invalid solved district at ${cx},${cy},${cz}`);
  }
  const cells = [];
  const gates = [];
  for (let i = 0; i < modules.length; i++) {
    const { kind, ports, dir, typed, frontage, form } = modules[i];
    if (kind === K.air) continue;
    const { x, y, z } = coordinates[i];
    const variant = hashAt(districtWord, x, z, y * 137 + kind * 53) & 3;
    const cell = { x, y, z, kind: KIND_NAMES[kind], ports, rails: guardEdges(i, modules), dir, variant };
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
    landmark: LANDMARKS[plan.landmarkId], landmarkId: plan.landmarkId,
    landmarkCell: plan.landmark < 0 ? null : { ...coordinates[plan.landmark] }, focus: { ...focus },
    skeleton: plan.skeleton, relief: plan.relief, recovered: layout.recovered,
  };
}

export function generateDistrict(seed, cx, cz, cy = 0) {
  const steps = generateDistrictSteps(seed, cx, cz, cy);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}
