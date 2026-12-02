// Castle keeps its volume solver independent of Strata Courts' hierarchical wave.
import { K, VOLUME, adjacent, coordinates, neighbors, oppositeFace, forwardFaces, bit, isWalkable } from '../foldlight/world-grid.js';
import { CLOSED, aperture, horizontalSocket, stackProfile, stackBand, stackFits, validModule } from '../foldlight/world-grammar.js';

const outside = coordinates.map((_, i) => [0, 1, 2, 3, 4, 5].filter(d => neighbors[i * 6 + d] < 0));
const traversable = module => module && (isWalkable(module.kind) || module.kind === K.landing);
const sidesFit = (a, b) => a >= CLOSED && a === b;

export function compatible(a, b, dir, y) {
  if (dir === 4) return stackFits(stackProfile(a), stackProfile(b), stackBand(y));
  if (dir === 5) return stackFits(stackProfile(b), stackProfile(a), stackBand(y - 1));
  return sidesFit(horizontalSocket(a, dir), horizontalSocket(b, oppositeFace[dir]));
}

const firstIndex = mask => 31 - Math.clz32(mask & -mask);
const hasChoice = mask => (mask & (mask - 1)) !== 0;

function fitsFace(module, d, socket) {
  if (d >= 4) {
    if (socket) return module.kind === socket.kind && module.dir === socket.dir && !(d === 4 && module.cap);
    if (module.kind === K.core) return d === 4 && module.cap === true;
    return !((d === 4 && module.kind === K.stair) ||
      (d === 5 && (module.kind === K.landing || module.kind === K.canopy)));
  }
  const opening = horizontalSocket(module, d);
  if (!socket) return opening === CLOSED;
  return opening > CLOSED && module.kind === socket.kind && opening === aperture(socket.profile);
}

function fitsBoundary(module, i, boundary) {
  if (!boundary) return true;
  for (const d of outside[i]) if (!fitsFace(module, d, boundary(i, d))) return false;
  return true;
}

// Group by the same numeric contracts used by final validation. Cache support
// by exact face-domain layouts for this compile only, including the Y policy.
function faceGroups(options, d, width, profiles) {
  const faceCode = d < 4 ? option => horizontalSocket(option, d) : stackProfile;
  const first = faceCode(options[0]);
  let sequence;
  for (let i = 1; i < options.length; i++) {
    const code = faceCode(options[i]);
    if (!sequence && code !== first) sequence = new Array(i).fill(first);
    if (sequence) sequence.push(code);
  }
  const key = sequence ? sequence.join(',') : `${options.length}:${first}`;
  const known = profiles.get(key);
  if (known) return known;
  const ids = [], groups = new Map();
  if (!sequence) ids.push(first);
  else for (const code of sequence) if (!groups.has(code)) groups.set(code, ids.push(code) - 1);
  const members = new Uint32Array(ids.length * width);
  for (let i = 0; i < options.length; i++) {
    const group = sequence ? groups.get(sequence[i]) : 0;
    members[group * width + (i >>> 5)] |= 1 << (i & 31);
  }
  const result = { id: profiles.size, ids, members, width };
  profiles.set(key, result);
  return result;
}

function compilePair(a, b, band) {
  const from = new Uint32Array(a.ids.length * b.width), to = new Uint32Array(b.ids.length * a.width);
  let matches = 0;
  for (let i = 0; i < a.ids.length; i++) for (let j = 0; j < b.ids.length; j++) {
    if (!(band < 0 ? sidesFit(a.ids[i], b.ids[j]) : stackFits(a.ids[i], b.ids[j], band))) continue;
    matches++;
    for (let w = 0; w < b.width; w++) from[i * b.width + w] |= b.members[j * b.width + w];
    for (let w = 0; w < a.width; w++) to[j * a.width + w] |= a.members[i * a.width + w];
  }
  if (matches === a.ids.length * b.ids.length) return null;
  return { from, to };
}

function* compile(slots, boundary, yOffset, stats) {
  if (slots.length !== VOLUME) throw new RangeError(`WFC expected ${VOLUME} domains, received ${slots.length}`);
  const offsets = new Uint32Array(VOLUME + 1), active = [], logs = new Array(VOLUME);
  let maxDomain = 0, optionsTotal = 0;
  for (let i = 0; i < VOLUME; i++) {
    const options = slots[i];
    if (!options?.length) throw new RangeError(`WFC empty domain at ${locationOf(i, yOffset)}`);
    maxDomain = Math.max(maxDomain, options.length);
    optionsTotal += options.length;
    offsets[i + 1] = offsets[i] + Math.ceil(options.length / 32);
    if (options.length > 1) {
      active.push(i);
      logs[i] = Float64Array.from(options, ({ weight } = {}) => {
        const limit = Number.MAX_VALUE / (1024 * options.length);
        if (!(weight > 0 && weight <= limit)) throw new RangeError(`WFC invalid weight at ${locationOf(i, yOffset)}`);
        return weight * Math.log(weight);
      });
    }
  }
  const wave = new Uint32Array(offsets[VOLUME]), support = new Array(VOLUME * 6), work = new Uint8Array(VOLUME);
  const pairs = new Map(), profiles = new Map();
  for (let i = 0; i < VOLUME; i++) {
    if (i && (i & 127) === 0) yield;
    const options = slots[i], start = offsets[i], words = offsets[i + 1] - start;
    if (options.length > 1) work[i] = 1;
    for (let a = 0; a < options.length; a++) {
      if (validModule(options[a]) && fitsBoundary(options[a], i, boundary)) wave[start + (a >>> 5)] |= 1 << (a & 31);
    }
    let nonempty = 0;
    for (let w = start; w < start + words; w++) nonempty |= wave[w];
    if (!nonempty) throw new Error(`WFC no valid boundary/domain match at ${locationOf(i, yOffset)}`);
    const y = coordinates[i].y + yOffset;
    for (const d of forwardFaces) {
      const edge = i * 6 + d, j = neighbors[edge];
      if (j < 0) continue;
      const other = slots[j], back = oppositeFace[d];
      if (options.length === 1 && other.length === 1) {
        if (!compatible(options[0], other[0], d, y)) throw new Error(`WFC incompatible fixed face ${d} at ${locationOf(i, yOffset)}`);
        continue;
      }
      const from = faceGroups(options, d, words, profiles);
      const to = faceGroups(other, back, offsets[j + 1] - offsets[j], profiles);
      const band = d === 4 ? stackBand(y) : -1;
      const key = `${band}:${from.id}/${to.id}`;
      let rows = pairs.get(key);
      if (rows === undefined) {
        rows = compilePair(from, to, band);
        pairs.set(key, rows);
        stats.compiledPairs++;
      } else stats.reusedPairs++;
      if (!rows) continue;
      support[edge] = { rows: rows.from, source: from, target: j, width: to.width };
      support[j * 6 + back] = { rows: rows.to, source: to, target: i, width: from.width };
      work[i] = work[j] = 1;
    }
  }
  return { wave, support, offsets, active, logs, work, maxDomain, optionsTotal };
}

// Indexed min heap: propagation updates only changed slots and keeps ties in
// lattice order, including after reverting a choice.
class EntropyQueue {
  heap = new Int32Array(VOLUME);
  positions = new Int32Array(VOLUME).fill(-1);
  scores = new Float64Array(VOLUME).fill(Infinity);
  size = 0;

  before(a, b) { return this.scores[a] < this.scores[b] || this.scores[a] === this.scores[b] && a < b; }

  set(slot, score) {
    const { heap, positions, scores } = this;
    let i = positions[slot], moved = slot;
    scores[slot] = score;
    if (score === Infinity) {
      if (i < 0) return;
      positions[slot] = -1;
      moved = heap[--this.size];
      if (i === this.size) return;
    } else if (i < 0) i = this.size++;
    for (let p = (i - 1) >>> 1; i > 0 && this.before(moved, heap[p]); p = (i - 1) >>> 1) {
      positions[heap[p]] = i;
      heap[i] = heap[p];
      i = p;
    }
    for (let child = i * 2 + 1; child < this.size; child = i * 2 + 1) {
      if (child + 1 < this.size && this.before(heap[child + 1], heap[child])) child++;
      if (!this.before(heap[child], moved)) break;
      positions[heap[child]] = i;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = moved;
    positions[moved] = i;
  }

  first() { return this.size ? this.heap[0] : -1; }
}

const locationOf = (i, yOffset = 0) => {
  const { x, y, z } = coordinates[i];
  return `${x},${y + yOffset},${z}`;
};

export function diagnoseGlobals(modules, globals) {
  for (const rule of globals ?? []) {
    const count = modules.reduce((total, module) => total + Number(Boolean(module && rule.match(module))), 0);
    if (count < rule.min) return { type: 'global-minimum', count, min: rule.min };
    if (count > rule.max) return { type: 'global-maximum', count, max: rule.max };
  }
  return null;
}

export function diagnoseLandmark(modules, role, candidates = []) {
  if (!role) return null;
  const count = modules.reduce((total, module) => total + Number(module?.feature === role), 0);
  if (count !== 1) return { type: 'landmark-cardinality', role, count, candidates: candidates.length };
  if (candidates.length && !candidates.some(i => modules[i]?.feature === role)) {
    return { type: 'landmark-candidate', role, count };
  }
  return null;
};

// A planner may supply a known legal assembly and a global (non-local) rule.
// A recovered result must satisfy the same full contract as a normal result.
export function* solveVolumeSteps(slots, random, budget = VOLUME, boundary, yOffset = 0, { witness, validate, globals = [] } = {}) {
  const stats = { maxDomain: 0, observations: 0, propagations: 0, backtracks: 0, fallback: null,
    compiledPairs: 0, reusedPairs: 0, firstConflict: null, globalPrunes: 0 };
  const confirm = modules => diagnoseVolume(modules, boundary, yOffset) ?? validate?.(modules) ?? diagnoseGlobals(modules, globals);
  const fallback = reason => {
    const modules = witness ? witness.slice() : slots.map((options, i) =>
      options.find(option => validModule(option) && fitsBoundary(option, i, boundary)));
    const bad = modules.findIndex((option, i) => !slots[i]?.includes(option));
    const problem = confirm(modules) ?? (bad >= 0 ? { type: 'witness-outside-domain', cell: locationOf(bad, yOffset) } : null);
    if (problem) throw new Error(`WFC invalid fallback (${reason}): ${JSON.stringify(problem)}`);
    stats.fallback = reason;
    return { modules, recovered: true, stats };
  };
  if (budget <= 0) {
    stats.maxDomain = slots.reduce((max, domain) => Math.max(max, domain?.length ?? 0), 0);
    return fallback('observation-budget');
  }
  const { offsets, wave, support, active, logs, work: queued, maxDomain, optionsTotal } = yield* compile(slots, boundary, yOffset, stats);
  stats.maxDomain = maxDomain;
  const needsScratch = new Uint32Array(Math.ceil(maxDomain / 32));
  const jitter = new Float64Array(VOLUME), entropy = new EntropyQueue();
  const pending = [], trail = [], frames = [], touched = [];
  const globalSlots = globals.map(rule => rule.candidates ?? Array.from({ length: VOLUME }, (_, i) => i));
  for (let i = 0; i < VOLUME; i++) if (queued[i]) pending.push(i);
  for (const i of active) jitter[i] = random() * 1e-7;
  const changeBudget = Math.max(VOLUME * 16, optionsTotal * 8);
  const rewindBudget = 32;

  function update(i, at, next) {
    if (frames.length) trail.push(i, at, wave[at]);
    wave[at] = next;
    if (!queued[i]) { queued[i] = 1; pending.push(i); }
  }

  function score(i) {
    if (slots[i].length === 1) return;
    const a = offsets[i], b = offsets[i + 1];
    if (b === a + 1 && !hasChoice(wave[a])) { entropy.set(i, Infinity); return; }
    let sum = 0, weightedLog = 0, count = 0;
    for (let w = a; w < b; w++) for (let left = wave[w]; left; left &= left - 1) {
      const option = (w - a) * 32 + firstIndex(left);
      sum += slots[i][option].weight;
      weightedLog += logs[i][option];
      count++;
    }
    entropy.set(i, count > 1 ? Math.log(sum) - weightedLog / sum + jitter[i] : Infinity);
  }

  function enforceGlobals() {
    if (!globals.length) return { ok: true, changed: false };
    let changed = false;
    for (let ruleIndex = 0; ruleIndex < globals.length; ruleIndex++) {
      const rule = globals[ruleIndex], selected = [], optional = [];
      for (const i of globalSlots[ruleIndex]) {
        const start = offsets[i], end = offsets[i + 1];
        let hasMatch = false, hasOther = false;
        for (let at = start; at < end; at++) {
          let left = wave[at];
          const base = (at - start) * 32;
          while (left) {
            const option = base + firstIndex(left);
            if (rule.match(slots[i][option])) hasMatch = true;
            else hasOther = true;
            left &= left - 1;
          }
        }
        if (!hasMatch) continue;
        (hasOther ? optional : selected).push(i);
      }
      const possible = selected.length + optional.length;
      if (selected.length > rule.max || possible < rule.min) {
        stats.firstConflict ??= { type: 'global-cardinality', selected: selected.length, possible,
          min: rule.min, max: rule.max };
        return { ok: false, changed };
      }
      const force = possible === rule.min;
      const remove = selected.length === rule.max;
      for (const i of optional) {
        if (!force && !remove) continue;
        const start = offsets[i], end = offsets[i + 1];
        for (let at = start; at < end; at++) {
          const current = wave[at];
          if (!current) continue;
          let matching = 0, left = current;
          const base = (at - start) * 32;
          while (left) {
            const bit = left & -left;
            const option = base + firstIndex(bit);
            if (rule.match(slots[i][option])) matching = (matching | bit) >>> 0;
            left ^= bit;
          }
          const next = (force ? current & matching : current & ~matching) >>> 0;
          if (!next) {
            stats.firstConflict ??= { type: 'global-cardinality', cell: locationOf(i, yOffset) };
            return { ok: false, changed };
          }
          if (next !== current) {
            update(i, at, next);
            stats.globalPrunes++;
            changed = true;
          }
        }
      }
    }
    return { ok: true, changed };
  }

  function* propagate() {
    while (true) {
      while (pending.length) {
        if (stats.propagations && (stats.propagations & 127) === 0) yield;
      if (++stats.propagations > changeBudget) return false;
      const i = pending.pop();
      queued[i] = 0;
      score(i);
      const a = offsets[i], startEdge = i * 6;
      for (let edge = startEdge; edge < startEdge + 6; edge++) {
        const allowed = support[edge];
        if (!allowed) continue;
        const { target: j, width, rows, source } = allowed, begin = offsets[j];
        const { ids, members, width: sourceWidth } = source;
        needsScratch.fill(0, 0, width);
        for (let g = 0; g < ids.length; g++) {
          const group = g * sourceWidth;
          for (let w = 0; w < sourceWidth; w++) {
            if (!(wave[a + w] & members[group + w])) continue;
            const row = g * width;
            for (let k = 0; k < width; k++) needsScratch[k] |= rows[row + k];
            break;
          }
        }
        let nonempty = 0;
        for (let k = 0; k < width; k++) nonempty |= needsScratch[k] &= wave[begin + k];
        if (!nonempty) {
          stats.firstConflict ??= { type: 'no-support', cell: locationOf(i, yOffset), face: edge - startEdge,
            neighbor: locationOf(j, yOffset) };
          return false;
        }
        for (let k = 0; k < width; k++) if (needsScratch[k] !== wave[begin + k]) update(j, begin + k, needsScratch[k]);
        }
      }
      const globalsState = enforceGlobals();
      if (!globalsState.ok) return false;
      if (!globalsState.changed) return true;
    }
  }

  function tryChoice(frame) {
    const { i, remaining } = frame, options = slots[i], start = offsets[i];
    let total = 0, chosen = -1;
    const single = typeof remaining === 'number', width = single ? 1 : remaining.length;
    for (let w = 0; w < width; w++) for (let left = single ? remaining : remaining[w]; left; left &= left - 1) {
      total += options[w * 32 + firstIndex(left)].weight;
    }
    let ticket = random() * total;
    pick: for (let w = 0; w < width; w++) for (let left = single ? remaining : remaining[w]; left; left &= left - 1) {
      chosen = w * 32 + firstIndex(left);
      if ((ticket -= options[chosen].weight) < 0) break pick;
    }
    const word = chosen >>> 5, mask = (1 << (chosen & 31)) >>> 0;
    if (single) frame.remaining = (remaining ^ mask) >>> 0;
    else remaining[word] ^= mask;
    for (let w = 0; w < width; w++) {
      const next = w === word ? mask : 0;
      if (next !== wave[start + w]) update(i, start + w, next);
    }
    stats.observations++;
  }

  function rewind() {
    while (pending.length) queued[pending.pop()] = 0;
    while (frames.length && stats.backtracks < rewindBudget) {
      const frame = frames.at(-1);
      stats.backtracks++;
      while (trail.length > frame.save) {
        const old = trail.pop(), at = trail.pop(), i = trail.pop();
        wave[at] = old;
        if (!queued[i]) { queued[i] = 1; touched.push(i); }
      }
      for (const i of touched) { queued[i] = 0; score(i); }
      touched.length = 0;
      if (typeof frame.remaining === 'number' ? frame.remaining : frame.remaining.some(Boolean)) {
        tryChoice(frame);
        return true;
      }
      frames.pop();
    }
    return false;
  }

  let stable = yield* propagate();
  if (!stable) return fallback(stats.propagations > changeBudget ? 'propagation-budget' : 'no-support');
  while (true) {
    if (!stable) {
      if (stats.propagations > changeBudget) return fallback('propagation-budget');
      if (stats.observations >= budget) return fallback('observation-budget');
      if (!rewind()) return fallback(frames.length ? 'backtrack-budget' : 'no-solution');
      stable = yield* propagate();
      continue;
    }
    const i = entropy.first();
    if (i < 0) {
      const modules = slots.map((options, i) => {
        let w = offsets[i];
        while (w < offsets[i + 1] && !wave[w]) w++;
        return w < offsets[i + 1] ? options[(w - offsets[i]) * 32 + firstIndex(wave[w])] : undefined;
      });
      const problem = confirm(modules);
      if (!problem) return { modules, recovered: false, stats };
      stats.firstConflict ??= problem;
      stable = false;
      continue;
    }
    if (stats.observations >= budget) return fallback('observation-budget');
    const a = offsets[i], b = offsets[i + 1];
    const frame = { i, remaining: b === a + 1 ? wave[a] : wave.slice(a, b), save: trail.length };
    frames.push(frame);
    tryChoice(frame);
    stable = yield* propagate();
  }
}

export function solveVolume(slots, random, budget, boundary, yOffset, rules) {
  const steps = solveVolumeSteps(slots, random, budget, boundary, yOffset, rules);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}

export function diagnoseVolume(modules, boundary, yOffset = 0) {
  if (modules.length !== VOLUME) return { type: 'volume-size', expected: VOLUME, actual: modules.length };
  for (let i = 0; i < VOLUME; i++) {
    const location = () => ({ ...coordinates[i], y: coordinates[i].y + yOffset });
    const module = modules[i];
    if (!module) return { type: 'missing-module', cell: location() };
    if (!validModule(module)) return { type: 'module-contract', cell: location(), module };
    if (boundary) for (const face of outside[i]) {
      const expected = boundary(i, face);
      if (!fitsFace(module, face, expected)) return { type: 'boundary', cell: location(), face, module, expected };
    }
    for (const face of forwardFaces) {
      const j = neighbors[i * 6 + face];
      if (j >= 0 && (!modules[j] || !compatible(module, modules[j], face, coordinates[i].y + yOffset))) {
        return { type: 'adjacency', cell: location(), face, module, neighbor: modules[j] };
      }
    }
  }
  return null;
}

export function validateVolume(modules, boundary, yOffset = 0) {
  return diagnoseVolume(modules, boundary, yOffset) === null;
}

// Only structural sockets that actually carry foot traffic are graph edges.
// A landing is a ramp head, not an ordinary floor that can be entered sideways.
export function diagnoseCirculation(modules, start, yOffset = 0) {
  const cellAt = i => ({ ...coordinates[i], y: coordinates[i].y + yOffset });
  if (!traversable(modules[start])) return { type: 'invalid-spawn', cell: cellAt(start) };
  const seen = new Uint8Array(VOLUME), queue = [start];
  seen[start] = 1;
  for (let n = 0; n < queue.length; n++) {
    const i = queue[n], here = modules[i];
    for (let face = 0; face < 6; face++) {
      if (face < 4 && !(here.ports & bit(face))) continue;
      if (face === 4 && here.kind !== K.stair && (here.kind !== K.core || here.cap)) continue;
      if (face === 5 && here.kind !== K.landing && here.kind !== K.core) continue;
      const j = adjacent(i, face), there = modules[j];
      if (j < 0 || seen[j] || !traversable(there)) continue;
      if (face < 4) {
        if (!compatible(here, there, face)) continue;
      } else {
        const target = here.kind === K.core ? K.core : face === 4 ? K.landing : K.stair;
        if (there.kind !== target || !compatible(here, there, face, coordinates[i].y + yOffset)) continue;
      }
      seen[j] = 1;
      queue.push(j);
    }
  }
  const first = modules.findIndex((module, i) => traversable(module) && !seen[i]);
  return first < 0 ? null : { type: 'disconnected-circulation', cell: cellAt(first), kind: modules[first].kind,
    reachable: queue.length };
}
