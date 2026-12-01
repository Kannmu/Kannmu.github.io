import { K, VOLUME, coordinates, neighbors, bit, isEnclosed, isWalkable } from './world-grid.js';

const oppositeFace = [2, 3, 0, 1, 5, 4];
const forwardFaces = [1, 2, 4];

function stacked(lower, upper, lowerY) {
  if (lower.kind === K.core || upper.kind === K.core) {
    return lower.kind === K.core && upper.kind === K.core && lower.dir === upper.dir;
  }
  if (upper.kind === K.canopy) return lower.kind === K.deck;
  if (upper.kind === K.deck || (upper.kind === K.stair && upper.form === 'flight')) return lower.kind === K.air;
  if (lower.kind === K.deck || lower.kind === K.canopy) return upper.kind === K.air;
  if (lower.kind === K.stair) return upper.kind === K.landing && upper.dir === lower.dir;
  if (upper.kind === K.landing) return false;
  if (upper.kind === K.air) return true;
  if (lower.kind === K.bridge) return false;
  if (lowerY < 0) return true; // Bedrock and buried grade may cap excavations.
  if (upper.kind === K.bridge) return lower.kind === K.air || lower.kind === K.court || lower.kind === K.canal;
  if (upper.lintel && lowerY === 0 && (lower.kind === K.street || lower.kind === K.court)) return true;
  return isEnclosed(lower.kind) || lower.kind === K.solid;
}

export function compatible(a, b, dir, y) {
  if (dir === 4) return stacked(a, b, y);
  if (dir === 5) return stacked(b, a, y - 1);
  const face = bit(dir), other = bit(oppositeFace[dir]);
  const open = Boolean(a.ports & face);
  if (open !== Boolean(b.ports & other)) return false;
  if (!open) return true;
  const usable = (mod, faceDir) => (mod.kind === undefined || isWalkable(mod.kind) || mod.kind === K.landing) &&
    (mod.kind !== K.core || mod.dir === faceDir);
  if (!usable(a, dir) || !usable(b, oppositeFace[dir])) return false;
  // Untyped entrances may connect to either kind of annex. Internal annex
  // sockets must agree on their architectural profile as well as being open.
  if ((a.typed & face) || (b.typed & other)) {
    return Boolean(a.typed & face) && Boolean(b.typed & other) && a.frontage === b.frontage;
  }
  return true;
}

const hasChoice = (mask) => (mask & (mask - 1)) !== 0;
const firstIndex = (mask) => 31 - Math.clz32(mask & -mask);

function fitsBoundary(module, i, boundary) {
  if (!boundary) return true;
  for (let d = 0; d < 6; d++) {
    if (neighbors[i * 6 + d] >= 0) continue;
    const socket = boundary(i, d);
    if (d >= 4) {
      if (socket) {
        if (module.kind !== socket.kind || module.dir !== socket.dir) return false;
      } else if (module.kind === K.core || (d === 4 && module.kind === K.stair) ||
          (d === 5 && (module.kind === K.landing || module.kind === K.canopy))) return false;
      continue;
    }
    const face = bit(d);
    if (!socket) {
      if (module.ports & face) return false;
    } else {
      const profile = module.typed & face ? module.frontage : undefined;
      if (!(module.ports & face) || module.kind !== socket.kind || profile !== socket.profile) return false;
    }
  }
  return true;
}

function* precompute(slots, boundary, yOffset) {
  const support = new Array(VOLUME * 6);
  const active = [];
  const start = new Uint16Array(VOLUME);
  const seeded = [];
  for (let i = 0; i < VOLUME; i++) {
    if (i && (i & 127) === 0) yield;
    const options = slots[i];
    if (!options.length || options.length > 16) throw new Error('Strata WFC: invalid module domain size');
    for (let a = 0; a < options.length; a++) if (fitsBoundary(options[a], i, boundary)) start[i] |= 1 << a;
    if (!start[i]) throw new Error('Strata WFC: missing boundary match');
    if (options.length > 1) active.push(i);
    let hasVariableEdge = false;
    for (const dir of forwardFaces) {
      const edge = i * 6 + dir, j = neighbors[edge];
      if (j < 0) continue;
      const other = slots[j];
      if (options.length === 1 && other.length === 1) {
        if (!compatible(options[0], other[0], dir, coordinates[i].y + yOffset)) {
          throw new Error('Strata WFC: incompatible fixed sockets');
        }
        continue;
      }
      const from = new Uint16Array(options.length), to = new Uint16Array(other.length);
      for (let a = 0; a < options.length; a++) for (let b = 0; b < other.length; b++) {
        if (!compatible(options[a], other[b], dir, coordinates[i].y + yOffset)) continue;
        from[a] |= 1 << b;
        to[b] |= 1 << a;
      }
      support[edge] = from;
      support[j * 6 + oppositeFace[dir]] = to;
      hasVariableEdge = true;
    }
    if (hasVariableEdge || support[i * 6] || support[i * 6 + 3] || support[i * 6 + 5]) seeded.push(i);
  }
  return { support, active, start, seeded };
}

function entropy(options, mask) {
  let sum = 0, weightedLog = 0;
  for (let left = mask; left; left &= left - 1) {
    const weight = options[firstIndex(left)].weight;
    sum += weight;
    weightedLog += weight * Math.log(weight);
  }
  return Math.log(sum) - weightedLog / sum;
}

function observe(options, mask, random) {
  let sum = 0;
  for (let left = mask; left; left &= left - 1) sum += options[firstIndex(left)].weight;
  let ticket = random() * sum;
  for (let left = mask; left; left &= left - 1) {
    const pick = firstIndex(left);
    ticket -= options[pick].weight;
    if (ticket < 0 || !hasChoice(left)) return 1 << pick;
  }
  return 0;
}

export function* solveVolumeSteps(slots, random, budget = VOLUME, boundary, yOffset = 0) {
  const fallback = () => {
    // The planner orders its required scaffold first in each domain; later
    // entries are extensions of that already compatible layout.
    const modules = slots.map((options, i) => options.find(option => fitsBoundary(option, i, boundary)));
    if (!validateVolume(modules, boundary, yOffset)) throw new Error('Strata WFC: incompatible fallback layout');
    return { modules, recovered: true };
  };
  if (budget <= 0) return fallback();
  const { support, active, start: wave, seeded: pending } = yield* precompute(slots, boundary, yOffset);
  const scores = new Float64Array(VOLUME).fill(Infinity);
  const jitter = new Float64Array(VOLUME);
  const queued = new Uint8Array(VOLUME);
  for (const i of pending) queued[i] = 1;
  for (const i of active) jitter[i] = random() * 1e-7;
  const trail = [], frames = [];
  let changesLeft = VOLUME * 16, retries = 32;

  function update(i, mask) {
    if (frames.length) trail.push(i, wave[i]);
    wave[i] = mask;
    if (!queued[i]) {
      queued[i] = 1;
      pending.push(i);
    }
  }
  function score(i) {
    const mask = wave[i];
    scores[i] = hasChoice(mask) ? entropy(slots[i], mask) + jitter[i] : Infinity;
  }
  function* propagate() {
    while (pending.length) {
      if ((changesLeft & 127) === 0) yield;
      const i = pending.pop();
      queued[i] = 0;
      const mask = wave[i];
      if (--changesLeft < 0) return false;
      score(i);
      for (let dir = 0; dir < 6; dir++) {
        const edge = i * 6 + dir, allowed = support[edge];
        if (!allowed) continue;
        const j = neighbors[edge];
        let next = 0;
        for (let left = mask; left; left &= left - 1) next |= allowed[firstIndex(left)];
        next &= wave[j];
        if (next === 0) return false;
        if (next !== wave[j]) update(j, next);
      }
    }
    return true;
  }
  function tryChoice(frame) {
    const pick = observe(slots[frame.i], frame.remaining, random);
    frame.remaining ^= pick;
    update(frame.i, pick);
  }
  function rewind() {
    while (pending.length) queued[pending.pop()] = 0;
    while (frames.length && retries-- > 0) {
      const frame = frames[frames.length - 1];
      while (trail.length > frame.save) {
        const mask = trail.pop(), i = trail.pop();
        wave[i] = mask;
        score(i);
      }
      if (frame.remaining) {
        tryChoice(frame);
        return true;
      }
      frames.pop();
    }
    return false;
  }

  if (!(yield* propagate())) return fallback();
  for (const i of active) score(i);
  for (let steps = 0; ; ) {
    let selected = -1, lowest = Infinity;
    for (const i of active) if (scores[i] < lowest) {
      selected = i;
      lowest = scores[i];
    }
    if (selected < 0) return { modules: slots.map((options, i) => options[firstIndex(wave[i])]), recovered: false };
    if (steps >= budget) return fallback();
    const frame = { i: selected, remaining: wave[selected], save: trail.length };
    frames.push(frame);
    tryChoice(frame);
    steps++;
    while (!(yield* propagate())) {
      if (changesLeft < 0 || steps >= budget || !rewind()) return fallback();
      steps++;
    }
  }
}

export function solveVolume(slots, random, budget, boundary, yOffset) {
  const steps = solveVolumeSteps(slots, random, budget, boundary, yOffset);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}

export function validateVolume(modules, boundary, yOffset = 0) {
  for (let i = 0; i < VOLUME; i++) {
    if (!modules[i] || !fitsBoundary(modules[i], i, boundary)) return false;
    for (const dir of forwardFaces) {
      const j = neighbors[i * 6 + dir];
      if (j >= 0 && (!modules[j] || !compatible(modules[i], modules[j], dir, coordinates[i].y + yOffset))) return false;
    }
  }
  return true;
}
