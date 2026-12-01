import { BAND_LEVELS } from './grid.js';
import { TILE, LEVEL, K, KIND_NAMES, coordinates, adjacent, opposite, bit, isEnclosed, isWalkable, seedHash, hashAt, randomFrom } from './world-grid.js';
import { planVolume, moduleOptions } from './world-plan.js';
import { coreAt, planGradeCore, planStratum, stratumBoundary } from './world-stratum.js';
import { ornamentCorners } from './world-grammar.js';
import { solveVolumeSteps, diagnoseCirculation, diagnoseLandmark } from './world-wfc.js';
import { diagnoseSupport } from './world-support.js';

export { SIZE, TILE, LEVEL, WIDTH } from './grid.js';
export { coreAt, CORE_DIR, stratumLevel, stratumSockets } from './world-stratum.js';

function guardEdges(i, modules) {
  const { kind, dir, ports } = modules[i];
  if (kind === K.stair || kind === K.landing) return 15 & ~bit(dir) & ~bit(opposite(dir));
  // A narrow bridge ends before the neighboring tile's wall begins.
  if (kind === K.bridge) return 15 & ~ports;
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
  const random = randomFrom(districtWord);
  const style = Math.floor(random() * 4);
  const core = coreAt(word, cx, cz);
  const plan = cy === 0 ? planVolume(word, cx, cz, random, style, core) : planStratum(word, cx, cz, cy, random);
  if (cy === 0 && core) planGradeCore(plan.slots);
  const boundary = stratumBoundary(word, cx, cz, cy);
  const yOffset = cy * BAND_LEVELS;
  const options = plan.options ?? moduleOptions(plan.slots);
  const landmarkCandidates = plan.landmarkCandidates ?? [];
  const role = plan.landmarkId;
  const selectedLandmark = role && landmarkCandidates.length ?
    landmarkCandidates[hashAt(districtWord, cx, cz, 0x31f4a2d7) % landmarkCandidates.length] : -1;
  const featureOption = domain => domain.find(option => option.feature === role);
  if (role && selectedLandmark >= 0) {
    for (const i of landmarkCandidates) if (i !== selectedLandmark) {
      options[i] = options[i].map(option => option.feature ? { ...option, feature: undefined } : option);
    }
  }
  const witness = options.map(domain => domain[0]);
  const witnessCandidates = selectedLandmark >= 0 && featureOption(options[selectedLandmark]) ? [selectedLandmark] : [];
  if (witnessCandidates.length) witness[selectedLandmark] = featureOption(options[selectedLandmark]);
  const support = { openSky: plan.openSky };
  const validate = modules => diagnoseSupport(modules, boundary, yOffset, support) ??
    diagnoseCirculation(modules, plan.spawn, yOffset) ??
    diagnoseLandmark(modules, role, landmarkCandidates);
  const globals = role ? [{ min: 1, max: 1, candidates: landmarkCandidates,
    match: option => option.feature === role }] : [];
  yield;
  let layout;
  try {
    layout = yield* solveVolumeSteps(options, random, observationBudget, boundary, yOffset, {
      witness, validate, globals,
    });
  } catch (error) {
    throw new Error(`WFC district ${cx},${cy},${cz} (seed ${JSON.stringify(seed)}): ${error.message}`);
  }
  const { modules } = layout;
  const landmark = role ? modules.findIndex(module => module?.feature === role) : -1;
  const cells = [];
  const gates = [];
  for (let i = 0; i < modules.length; i++) {
    const { kind, ports, dir, typed, frontage, form, cap, lintel, feature } = modules[i];
    if (kind === K.air) continue;
    const { x, y, z } = coordinates[i];
    const variant = hashAt(districtWord, x, z, y * 137 + kind * 53) & 3;
    const cell = { x, y, z, kind: KIND_NAMES[kind], ports, rails: guardEdges(i, modules), dir, variant };
    const corners = ornamentCorners(kind, hashAt(districtWord, x, z, 0x39603aa5 ^ (y * 137 + kind * 53)));
    if (corners !== undefined) cell.corners = corners;
    if (cap) cell.cap = true;
    if (lintel) cell.lintel = true;
    if (typed & ports) { cell.typed = typed & ports; cell.frontage = frontage; }
    if (form) cell.form = form;
    if (feature) cell.feature = feature;
    if (plan.openSky?.[i]) cell.openSky = true;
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
    landmarkId: role, landmarkCell: landmark < 0 ? null : { ...coordinates[landmark] },
    focus: { ...focus }, skeleton: plan.skeleton, relief: plan.relief,
    recovered: layout.recovered, solve: layout.stats,
  };
}

export function generateDistrict(seed, cx, cz, cy = 0, limits) {
  const steps = generateDistrictSteps(seed, cx, cz, cy, limits);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}
