import { K, VOLUME, coordinates, neighbors, bit, isEnclosed, isWalkable } from './world-grid.js';

const oppositeFace = [2, 3, 0, 1, 5, 4];
const forwardFaces = [1, 2, 4];
const outside = coordinates.map((_, i) => [0, 1, 2, 3, 4, 5].filter(d => neighbors[i * 6 + d] < 0));
const usable = (mod, faceDir) => (mod.kind === undefined || isWalkable(mod.kind) || mod.kind === K.landing) &&
  (mod.kind !== K.core || mod.dir === faceDir);

function stacked(lower, upper, lowerY) {
  if (lower.kind === K.core || upper.kind === K.core) {
    return lower.kind === K.core && !lower.cap && upper.kind === K.core && lower.dir === upper.dir;
  }
  if (upper.kind === K.canopy) return lower.kind === K.deck;
  if (upper.kind === K.deck || (upper.kind === K.stair && upper.form === 'flight')) return lower.kind === K.air;
  if (lower.kind === K.deck || lower.kind === K.canopy) return upper.kind === K.air;
  if (lower.kind === K.stair) return upper.kind === K.landing && upper.dir === lower.dir;
  if (upper.kind === K.landing) return false;
  if (upper.kind === K.air) return true;
  if (lower.kind === K.bridge) return false;
  if (lowerY < 0) return true;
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
  if (!usable(a, dir) || !usable(b, oppositeFace[dir])) return false;
  if ((a.typed & face) || (b.typed & other)) {
    return Boolean(a.typed & face) && Boolean(b.typed & other) && a.frontage === b.frontage;
  }
  return true;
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
  const face = bit(d);
  if (!socket) return !(module.ports & face);
  const profile = module.typed & face ? module.frontage : undefined;
  return Boolean(module.ports & face) && module.kind === socket.kind && profile === socket.profile;
}

function fitsBoundary(module, i, boundary) {
  if (!boundary) return true;
  for (const d of outside[i]) if (!fitsFace(module, d, boundary(i, d))) return false;
  return true;
}

// Decorative variants of a large domain can share one compatibility row. The
// actual variants and their individual weights stay in the wave for sampling.
function socketSignature(module, d) {
  if (d < 4) {
    const face = bit(d);
    if (!(module.ports & face)) return 'closed';
    if (!usable(module, d)) return 'blocked';
    return module.typed & face ? `profile:${module.frontage}` : 'open';
  }
  const { kind, dir, form, lintel } = module;
  const rotation = kind === K.core || kind === K.stair || kind === K.landing ? dir : 0;
  return `${kind}:${rotation}:${kind === K.stair && form === 'flight'}:${Boolean(lintel)}:${Boolean(module.cap)}`;
}

function faceGroups(options, d, words) {
  if (options.length <= 32) return { count: options.length, leaders: options, groupOf: null, members: null };
  const ids = new Map(), leaders = [];
  const groupOf = new Uint32Array(options.length);
  for (let i = 0; i < options.length; i++) {
    const signature = socketSignature(options[i], d);
    let id = ids.get(signature);
    if (id === undefined) {
      ids.set(signature, id = leaders.length);
      leaders.push(options[i]);
    }
    groupOf[i] = id;
  }
  const members = new Uint32Array(leaders.length * words);
  for (let i = 0; i < options.length; i++) members[groupOf[i] * words + (i >>> 5)] |= 1 << (i & 31);
  return { count: leaders.length, leaders, groupOf, members };
}

function addGroup(dest, begin, groups, id, width) {
  if (!groups.members) { dest[begin] |= 1 << id; return; }
  const offset = id * width;
  for (let w = 0; w < width; w++) dest[begin + w] |= groups.members[offset + w];
}

function* compile(slots, boundary, yOffset) {
  if (slots.length !== VOLUME) throw new RangeError(`WFC expected ${VOLUME} domains, received ${slots.length}`);
  const offsets = new Uint32Array(VOLUME + 1), active = [], logs = new Array(VOLUME);
  let maxDomain = 0, optionsTotal = 0;
  for (let i = 0; i < VOLUME; i++) {
    const options = slots[i];
    if (!options?.length) throw new RangeError(`WFC empty domain at ${locationOf(i)}`);
    maxDomain = Math.max(maxDomain, options.length);
    optionsTotal += options.length;
    offsets[i + 1] = offsets[i] + Math.ceil(options.length / 32);
    if (options.length > 1) {
      active.push(i);
      logs[i] = Float64Array.from(options, ({ weight }) => {
        if (!(weight > 0) || !Number.isFinite(weight)) throw new RangeError(`WFC invalid weight at ${locationOf(i)}`);
        return weight * Math.log(weight);
      });
    }
  }
  const wave = new Uint32Array(offsets[VOLUME]), support = new Array(VOLUME * 6), work = new Uint8Array(VOLUME);
  for (let i = 0; i < VOLUME; i++) {
    if (i && (i & 127) === 0) yield;
    const options = slots[i], start = offsets[i], words = offsets[i + 1] - start;
    wave.fill(0xffffffff, start, start + words);
    const tail = options.length & 31;
    if (tail) wave[start + words - 1] = 0xffffffff >>> (32 - tail);
    if (boundary && outside[i].length) {
      for (const d of outside[i]) {
        const socket = boundary(i, d);
        for (let a = 0; a < options.length; a++) if (!fitsFace(options[a], d, socket)) {
          wave[start + (a >>> 5)] &= ~(1 << (a & 31));
        }
      }
      let nonempty = 0;
      for (let w = start; w < start + words; w++) nonempty |= wave[w];
      if (!nonempty) throw new Error(`WFC no boundary match at ${locationOf(i)}`);
    }
    const y = coordinates[i].y + yOffset;
    for (const d of forwardFaces) {
      const edge = i * 6 + d, j = neighbors[edge];
      if (j < 0) continue;
      const other = slots[j], back = oppositeFace[d];
      if (options.length === 1 && other.length === 1) {
        if (!compatible(options[0], other[0], d, y)) throw new Error(`WFC incompatible fixed face ${d} at ${locationOf(i)}`);
        continue;
      }
      const targetWords = offsets[j + 1] - offsets[j];
      if (words === 1 && targetWords === 1) {
        const from = new Uint32Array(options.length), to = new Uint32Array(other.length);
        for (let a = 0; a < options.length; a++) for (let b = 0; b < other.length; b++) {
          if (!compatible(options[a], other[b], d, y)) continue;
          from[a] |= 1 << b;
          to[b] |= 1 << a;
        }
        support[edge] = from;
        support[j * 6 + back] = to;
        work[i] = work[j] = 1;
        continue;
      }
      const from = faceGroups(options, d, words), to = faceGroups(other, back, targetWords);
      const rows = new Uint32Array(from.count * targetWords), reverse = new Uint32Array(to.count * words);
      for (let a = 0; a < from.count; a++) for (let b = 0; b < to.count; b++) {
        if (!compatible(from.leaders[a], to.leaders[b], d, y)) continue;
        addGroup(rows, a * targetWords, to, b, targetWords);
        addGroup(reverse, b * words, from, a, words);
      }
      support[edge] = { rows, groupOf: from.groupOf, target: j, width: targetWords };
      support[j * 6 + back] = { rows: reverse, groupOf: to.groupOf, target: i, width: words };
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

const locationOf = i => {
  const { x, y, z } = coordinates[i];
  return `${x},${y},${z}`;
};

export function* solveVolumeSteps(slots, random, budget = VOLUME, boundary, yOffset = 0) {
  const stats = { maxDomain: 0, observations: 0, propagations: 0, backtracks: 0, fallback: null };
  const fallback = reason => {
    // The first fitting option in each planner domain is its legal witness.
    const modules = slots.map((options, i) => options.find(option => fitsBoundary(option, i, boundary)));
    const problem = diagnoseVolume(modules, boundary, yOffset);
    if (problem) throw new Error(`WFC invalid fallback (${reason}): ${JSON.stringify(problem)}`);
    stats.fallback = reason;
    return { modules, recovered: true, stats };
  };
  if (budget <= 0) return fallback('observation-budget');
  const { offsets, wave, support, active, logs, work: queued, maxDomain, optionsTotal } = yield* compile(slots, boundary, yOffset);
  stats.maxDomain = maxDomain;
  const needsScratch = maxDomain > 32 ? new Uint32Array(Math.ceil(maxDomain / 32)) : null;
  const jitter = new Float64Array(VOLUME), entropy = new EntropyQueue();
  const pending = [], trail = [], frames = [], touched = [];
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

  function* propagate() {
    while (pending.length) {
      if (stats.propagations && (stats.propagations & 127) === 0) yield;
      if (++stats.propagations > changeBudget) return false;
      const i = pending.pop();
      queued[i] = 0;
      score(i);
      const a = offsets[i], end = offsets[i + 1], startEdge = i * 6;
      for (let edge = startEdge; edge < startEdge + 6; edge++) {
        const allowed = support[edge];
        if (!allowed) continue;
        if (allowed instanceof Uint32Array) {
          const j = neighbors[edge], begin = offsets[j];
          let next = 0;
          for (let left = wave[a]; left; left &= left - 1) next |= allowed[firstIndex(left)];
          next = (next & wave[begin]) >>> 0;
          if (!next) return false;
          if (next !== wave[begin]) update(j, begin, next);
          continue;
        }
        const { target: j, width, rows, groupOf } = allowed, begin = offsets[j];
        needsScratch.fill(0, 0, width);
        for (let w = a; w < end; w++) for (let left = wave[w]; left; left &= left - 1) {
          const option = (w - a) * 32 + firstIndex(left);
          const row = (groupOf ? groupOf[option] : option) * width;
          for (let k = 0; k < width; k++) needsScratch[k] |= rows[row + k];
        }
        let nonempty = 0;
        for (let k = 0; k < width; k++) nonempty |= needsScratch[k] &= wave[begin + k];
        if (!nonempty) return false;
        for (let k = 0; k < width; k++) if (needsScratch[k] !== wave[begin + k]) update(j, begin + k, needsScratch[k]);
      }
    }
    return true;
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

  if (!(yield* propagate())) return fallback(stats.propagations > changeBudget ? 'propagation-budget' : 'no-support');
  while (true) {
    const i = entropy.first();
    if (i < 0) {
      const modules = slots.map((options, i) => {
        let w = offsets[i];
        while (!wave[w]) w++;
        return options[(w - offsets[i]) * 32 + firstIndex(wave[w])];
      });
      return { modules, recovered: false, stats };
    }
    if (stats.observations >= budget) return fallback('observation-budget');
    const a = offsets[i], b = offsets[i + 1];
    const frame = { i, remaining: b === a + 1 ? wave[a] : wave.slice(a, b), save: trail.length };
    frames.push(frame);
    tryChoice(frame);
    while (!(yield* propagate())) {
      if (stats.propagations > changeBudget) return fallback('propagation-budget');
      if (stats.observations >= budget) return fallback('observation-budget');
      if (!rewind()) return fallback('backtrack-budget');
    }
  }
}

export function solveVolume(slots, random, budget, boundary, yOffset) {
  const steps = solveVolumeSteps(slots, random, budget, boundary, yOffset);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}

export function diagnoseVolume(modules, boundary, yOffset = 0) {
  for (let i = 0; i < VOLUME; i++) {
    const location = () => ({ ...coordinates[i], y: coordinates[i].y + yOffset });
    const module = modules[i];
    if (!module) return { type: 'missing-module', cell: location() };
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
