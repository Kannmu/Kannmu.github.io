import { TILE, LEVEL, SIZE, K, coordinates, adjacent, bit, index, isEnclosed, seedHash, hashAt, randomFrom, neighbors, oppositeFace, forwardFaces, VOLUME } from './world-grid.js';
import { stratumLevel } from './world-stratum.js';
import { coreSite, skyAt, TOP_BAND } from './world-sky.js';
import { macroBiasSteps, landmarkRegion } from './world-macro.js';
import { microDomains, verticalMode } from './world-plan.js';
import { auditMicroSupport } from './world-support.js';
import { microSignature, microFits } from './world-grammar.js';
import { boundaries, describeCell, districtContact, districtWordAt, boundaryStyleAt, seesSky } from './world-seams.js';
import { solveWaveSteps, WaveError } from './world-wfc.js';
import { WALK, circulation, auditCirculation } from './world-connect.js';

export { SIZE, TILE, LEVEL, WIDTH } from './grid.js';
export { coreAt, stratumLevel, stratumSockets, skyBandPresent } from './world-stratum.js';
export { TOP_BAND } from './world-sky.js';

function blueprint(districtWord, states, root, floor) {
  const flat = state => state.flags & WALK && ![K.stair, K.landing, K.core, K.bridge].includes(state.kind);
  const score = ({ x, y, z }, state) => Math.abs(x - 4.25) + Math.abs(z - 4.25) + Math.abs(y - floor) * 8 +
    (state.feature ? 9 : 0) + (isEnclosed(state.kind) ? 2 : 0) - (state.kind === K.court ? 1.7 : 0);
  let at = root < 0 ? 0 : root, best = Infinity, focus = -1, prominence = -Infinity;
  for (let i = 0; i < states.length; i++) {
    if (flat(states[i])) {
      const value = score(coordinates[i], states[i]);
      if (value < best) { best = value; at = i; }
    }
    const state = states[i];
    if (state.kind === K.air || state.hidden || state.kind === K.solid || state.kind === K.core) continue;
    const value = (state.feature ? 20 : 0) + (state.part ? 10 : 0) + (state.kind === K.bridge ? 5 : 0) +
      Math.max(coordinates[i].y - floor, 0) * 2 - score(coordinates[i], state) * .12;
    if (value > prominence) { prominence = value; focus = i; }
  }
  const { x, y, z } = coordinates[at], look = coordinates[focus < 0 ? at : focus];
  let yaw = Math.atan2(x - look.x, z - look.z);
  if (x === look.x && z === look.z) for (let d = 0; d < 4; d++) if (states[at].ports & bit(d)) { yaw = -d * Math.PI / 2; break; }
  return { center: coordinates[at], focus: look, spawn: { x: (x + .5) * TILE, y: y * LEVEL, z: (z + .5) * TILE, yaw } };
}

export function* generateDistrictSteps(seed, cx, cz, cy = 0, { observationBudget, rewindBudget, audit = false } = {}) {
  if (!Number.isSafeInteger(cx) || !Number.isSafeInteger(cz) || !Number.isSafeInteger(cy) || cy > TOP_BAND)
    throw new RangeError(`WFC district ${cx},${cy},${cz} is outside the world envelope`);
  const seedWord = seedHash(seed);
  const word = districtWordAt(seedWord, cx, cz, cy);
  const style = boundaryStyleAt(seedWord, cx, cz, cy);
  const skyAbove = cy === 0 && skyAt(seedWord, cx, cz);
  const skySite = (skyAbove || cy === TOP_BAND && skyAt(seedWord, cx, cz)) ? coreSite(seedWord, cx, cz) : null;
  const contact = districtContact(seedWord, cx, cz, cy);
  const landmark = cy <= 0 ? landmarkRegion(seedWord, cx, cz, cy) : null;
  const macro = yield* macroBiasSteps(seedWord, cx, cz, cy);
  const field = landmark && { fountain: 'green', basin: 'wet', vault: 'masonry', belfry: 'height' }[landmark.role];
  const biasAt = (x, z) => {
    const base = macro.at(x, z);
    return field ? { ...base, [field]: base[field] + (1 - base[field]) * landmark.strength * .31 } : base;
  };
  const biases = biasAt(4, 4);
  const micro = microDomains({ word, seedWord, cx, cz, cy, contact, biases, biasAt, landmark, skyAbove, skySite });
  yield;
  let layout;
  const attempts = observationBudget !== undefined || rewindBudget !== undefined ? 1 : 16;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const salt = attempt ? hashAt(word, attempt, 0, 0x5babd79d) : word;
    try {
      layout = yield* solveWaveSteps({ ...micro, neighbors, oppositeFaces: oppositeFace, signature: microSignature,
        fits: microFits, flags: state => state.flags, propagate: circulation(micro.root), random: randomFrom(salt),
        observationBudget, rewindBudget: attempt + 1 === attempts ? rewindBudget : 96 });
      const disconnected = auditCirculation(layout.modules, micro.root);
      if (disconnected) throw new WaveError('postsolve-circulation', { ...layout.stats, firstConflict: disconnected });
      layout.stats.attempts = attempt + 1;
      break;
    } catch (error) {
      // A retry is the same constrained wave with a different seed substream.
      // Root-level contradictions and user-specified limits are reported, not masked.
      if (!(error instanceof WaveError) || !['backtrack-budget', 'postsolve-circulation'].includes(error.reason) ||
          attempt + 1 === attempts)
        throw new Error(`WFC district ${cx},${cy},${cz} (seed ${JSON.stringify(seed)}): ${error.message}`, { cause: error });
    }
  }
  const { modules, stats } = layout;
  const gradeEarth = cy === 0 ? Uint8Array.from({ length: SIZE ** 2 }, (_, column) => {
    const x = column % SIZE, z = (column / SIZE) | 0;
    const ground = modules[index(x, 0, z)];
    return Number(ground.kind === K.air && !ground.part && modules[index(x, -1, z)].hidden === true);
  }) : undefined;
  const at = i => modules[i];
  const describe = (state, i, states) => describeCell(state, i, { word, cx, cz, cy, style, states,
    openSky: seesSky(states, cy, skyAbove ? skySite : null, i) });
  const gates = [], cells = [];
  let topY = null;
  for (let i = 0; i < modules.length; i++) {
    const state = modules[i];
    if (state.hidden || state.kind === K.air && !state.part) continue;
    const cell = describe(state, i, contact(i) ? contact : at);
    const { x, y, z } = cell;
    cells.push(cell);
    if (state.kind !== K.air) topY = topY === null ? y : Math.max(topY, y);
    for (let d = 0; d < 4; d++) if (adjacent(i, d) < 0 && state.ports & bit(d)) gates.push({ x, y, z, dir: d });
  }
  const external = audit ? new Array(VOLUME * 6) : null;
  const { halo, faces } = boundaries(seedWord, cx, cz, cy, i => describe(modules[i], i, contact),
    external ? (i, d, state) => { external[i * 6 + d] = state; } : undefined);
  const feature = modules.findIndex(state => state.feature);
  const site = blueprint(word, modules, micro.root, stratumLevel(seedWord, cy));
  const report = audit ? auditDistrict(modules, micro, external, cy) : undefined;
  return { cx, cz, cy, seed, word, style, cells, gates, halo, faces, topY, skyAbove, gradeEarth, biases,
    macro: { name: macro.name, tiles: macro.tiles, solve: macro.stats }, ...site,
    core: modules.some(state => state.kind === K.core), landmarkId: feature < 0 ? null : modules[feature].feature,
    landmarkCell: feature < 0 ? null : coordinates[feature], landmarkRegion: landmark,
    landmarkCandidates: micro.candidates.map(i => coordinates[i]), recovered: false, solve: stats,
    ...(report ? { audit: report } : {}) };
}

function auditDistrict(modules, micro, external, cy) {
  const faults = auditMicroSupport(modules, cy, i => external[i * 6 + 5]), counts = {};
  for (let i = 0; i < VOLUME; i++) {
    const state = modules[i];
    if (!state.hidden) counts[state.form ?? state.kind] = (counts[state.form ?? state.kind] ?? 0) + 1;
    for (let d = 0; d < 6; d++) {
      const j = adjacent(i, d);
      if (j >= 0 && !forwardFaces.includes(d)) continue;
      const neighbor = j < 0 ? external[i * 6 + d] : modules[j];
      const relation = j >= 0 ? micro.relation(i, d, j) : verticalMode(cy, coordinates[i].y - Number(d === 5));
      if (!neighbor || !microFits(microSignature(state, d), microSignature(neighbor, oppositeFace[d]), d, relation))
        faults.push({ type: j < 0 ? 'boundary-socket' : 'socket', cell: coordinates[i], face: d });
    }
  }
  const disconnected = auditCirculation(modules, micro.root);
  if (disconnected) faults.push(disconnected);
  for (const rule of micro.globals) {
    const n = rule.candidates.reduce((sum, i) => sum + Number(rule.match(modules[i])), 0);
    if (n < rule.min || n > rule.max) faults.push({ type: 'global-cardinality', n, min: rule.min, max: rule.max });
  }
  return { faults, counts };
}

export function generateDistrict(seed, cx, cz, cy = 0, limits) {
  const steps = generateDistrictSteps(seed, cx, cz, cy, limits);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}
