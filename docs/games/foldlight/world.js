import { SIZE, TILE, LEVEL, K, KIND_NAMES, coordinates, adjacent, opposite, bit, isEnclosed, isWalkable, seedHash, hashAt, randomFrom } from './world-grid.js';
import { planVolume, moduleOptions } from './world-plan.js';
import { solveVolumeSteps } from './world-wfc.js';

export { SIZE, TILE, LEVEL, WIDTH } from './grid.js';

const LANDMARKS = {
  fountain: 'Fountain of Light',
  basin: 'Mirror Basin',
  vault: 'Lantern Vault',
  belfry: 'Crown Belfry',
};

function guardEdges(i, modules) {
  const { kind, dir, ports } = modules[i];
  if (kind === K.stair || kind === K.landing) return 15 & ~bit(dir) & ~bit(opposite(dir));
  if (!isWalkable(kind) || kind === K.room || kind === K.tower) return 0;
  let rails = 0;
  for (let d = 0; d < 4; d++) {
    if (ports & bit(d)) continue;
    const n = modules[adjacent(i, d)]?.kind ?? K.air;
    if (isEnclosed(n) || n === K.solid) continue;
    if (kind !== K.gallery || coordinates[i].y >= 0) rails |= bit(d);
  }
  return rails;
}

export function* generateDistrictSteps(seed, cx, cz) {
  const word = seedHash(seed);
  const districtWord = hashAt(word, cx, cz, 0x5128d66b);
  const random = randomFrom(districtWord);
  const style = Math.floor(random() * 4);
  const plan = planVolume(word, cx, cz, random, style);
  yield;
  const { modules, recovered } = yield* solveVolumeSteps(moduleOptions(plan.slots), random);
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
    if (y < 0 && plan.openSky[adjacent(i, 4)]) cell.openSky = true;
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
    cx, cz, seed, word: districtWord, style, cells, spawn, gates, center: { ...coordinates[plan.center] },
    landmark: LANDMARKS[plan.landmarkId], landmarkId: plan.landmarkId,
    landmarkCell: { ...coordinates[plan.landmark] }, focus: { ...focus }, skeleton: plan.skeleton, relief: plan.relief, recovered,
  };
}

export function generateDistrict(seed, cx, cz) {
  const steps = generateDistrictSteps(seed, cx, cz);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}
