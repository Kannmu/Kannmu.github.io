import { K, VOLUME, adjacent, coordinates, neighbors as districtNeighbors, oppositeFace, forwardFaces, bit, isWalkable } from './world-grid.js';
import { CLOSED, aperture, horizontalSocket, stackProfile, stackBand, stackFits, validModule } from './world-grammar.js';

const lowestBit = bits => 31 - Math.clz32(bits & -bits);
const unit = () => 1;

class EntropyQueue {
  constructor(size) {
    this.heap = new Int32Array(size);
    this.positions = new Int32Array(size).fill(-1);
    this.scores = new Float64Array(size).fill(Infinity);
    this.size = 0;
  }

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

export class WaveError extends Error {
  constructor(reason, stats) {
    super(`WFC ${reason}${stats.firstConflict ? `: ${JSON.stringify(stats.firstConflict)}` : ''}`);
    this.name = 'WaveError';
    this.reason = reason;
    this.stats = stats;
  }
}

// A support counter represents a face signature rather than each of its
// equivalent states. Only removing its last member can affect the far face.
function* compile(slots, neighbors, oppositeFaces, signature, fits, relation, stats) {
  const size = slots.length, faces = oppositeFaces.length;
  const domains = [], profiles = new Map(), layouts = new Map(), pairs = new Map();
  const statesAt = new Uint32Array(size + 1), wordsAt = new Uint32Array(size + 1);
  const groupsAt = new Uint32Array(size * faces + 1), unsupported = [];
  const feeds = new Array(size * faces);
  for (let i = 0; i < size; i++) {
    if (i && (i & 63) === 0) yield;
    const states = slots[i];
    if (!states?.length) throw new RangeError(`WFC empty domain at ${i}`);
    if (states.length > 65535) throw new RangeError(`WFC domain too large at ${i}`);
    let domain = layouts.get(states);
    if (!domain) {
      domain = oppositeFaces.map((_, d) => {
        const codes = states.map(state => signature(state, d));
        const key = codes.join(',');
        let profile = profiles.get(key);
        if (!profile) {
          const ids = new Map(), members = [], groupOf = new Uint16Array(states.length), values = [];
          for (let k = 0; k < codes.length; k++) {
            const code = codes[k];
            if (!ids.has(code)) { ids.set(code, values.push(code) - 1); members.push([]); }
            const group = groupOf[k] = ids.get(code);
            members[group].push(k);
          }
          profile = { id: profiles.size, values, members, groupOf };
          profiles.set(key, profile);
        }
        return profile;
      });
      layouts.set(states, domain);
    }
    domains.push(domain);
    stats.maxDomain = Math.max(stats.maxDomain, states.length);
    statesAt[i + 1] = statesAt[i] + states.length;
    wordsAt[i + 1] = wordsAt[i] + Math.ceil(states.length / 32);
    for (let d = 0; d < faces; d++) {
      const edge = i * faces + d;
      groupsAt[edge + 1] = groupsAt[edge] + domain[d].values.length;
    }
  }
  const members = new Uint16Array(groupsAt.at(-1)), support = new Uint16Array(members.length);
  for (let i = 0; i < size; i++) {
    if (i && (i & 63) === 0) yield;
    for (let d = 0; d < faces; d++) {
      const edge = i * faces + d, j = neighbors[edge];
      if (j < 0 || j * faces + oppositeFaces[d] <= edge) continue;
      const back = oppositeFaces[d], rev = j * faces + back;
      const a = domains[i][d], b = domains[j][back], rel = relation?.(i, d, j);
      let table = pairs.get(rel);
      if (!table) { table = new Map(); pairs.set(rel, table); }
      const key = `${d}/${a.id}/${b.id}`;
      let pair = table.get(key);
      if (pair === undefined) {
        const from = a.values.map(() => []), to = b.values.map(() => []);
        let count = 0;
        for (let k = 0; k < from.length; k++) for (let l = 0; l < to.length; l++) {
          if (!fits(a.values[k], b.values[l], d, rel)) continue;
          from[k].push(l);
          to[l].push(k);
          count++;
        }
        pair = count === from.length * to.length ? null : [from, to];
        table.set(key, pair);
        stats.compiledPairs++;
      } else stats.reusedPairs++;
      if (!pair) continue;
      feeds[edge] = pair[0];
      feeds[rev] = pair[1];
      for (let k = 0; k < pair[0].length; k++) {
        members[groupsAt[edge] + k] = a.members[k].length;
        if (!(support[groupsAt[edge] + k] = pair[0][k].length)) unsupported.push(edge, k);
      }
      for (let k = 0; k < pair[1].length; k++) {
        members[groupsAt[rev] + k] = b.members[k].length;
        if (!(support[groupsAt[rev] + k] = pair[1][k].length)) unsupported.push(rev, k);
      }
    }
  }
  return { domains, statesAt, wordsAt, groupsAt, members, support, feeds, unsupported };
}

export function* solveWaveSteps({ slots, neighbors, oppositeFaces = oppositeFace, signature, fits = (a, b) => a === b,
    relation, random, weight = state => state.weight ?? 1, bias = unit, flags = () => 0, globals = [], propagate,
    observationBudget = slots.length * 12, rewindBudget = slots.length * 3 }) {
  const size = slots.length, faces = oppositeFaces.length;
  if (neighbors.length !== size * faces) throw new RangeError('WFC topology and domains differ');
  const stats = { maxDomain: 0, observations: 0, propagations: 0, removals: 0, backtracks: 0, backjumps: 0,
    compiledPairs: 0, reusedPairs: 0, globalPrunes: 0, graphChecks: 0, graphPrunes: 0, firstConflict: null };
  if (observationBudget <= 0) throw new WaveError('observation-budget', stats);
  const { domains, statesAt, wordsAt, groupsAt, members, support, feeds, unsupported } =
    yield* compile(slots, neighbors, oppositeFaces, signature, fits, relation, stats);
  const bits = new Uint32Array(wordsAt.at(-1)), counts = Uint16Array.from(slots, states => states.length);
  const weights = new Float64Array(statesAt.at(-1)), logs = new Float64Array(weights.length);
  const tags = new Uint32Array(weights.length), reasons = new Array(weights.length).fill(0n);
  const sums = new Float64Array(size), sumLogs = new Float64Array(size), jitter = new Float64Array(size);
  const entropy = new EntropyQueue(size), tickets = new Float64Array(stats.maxDomain);
  const pending = [], trail = [], counterTrail = [], frames = [], scores = [];
  const scoreDirty = new Uint8Array(size), flagDirty = new Uint8Array(size).fill(1);
  const possible = new Uint32Array(size), certain = new Uint32Array(size);
  const graphDirty = new Uint8Array(size);
  let changed = [], spare = [], choices = 0n, failure = null;

  function touch(i) {
    if (!scoreDirty[i]) { scoreDirty[i] = 1; scores.push(i); }
    flagDirty[i] = 1;
    if (propagate && !graphDirty[i]) { graphDirty[i] = 1; changed.push(i); }
  }

  for (let i = 0; i < size; i++) {
    if (i && (i & 63) === 0) yield;
    jitter[i] = counts[i] > 1 ? random() * 1e-7 : 0;
    for (let k = 0, offset = statesAt[i]; k < slots[i].length; k++) {
      const state = slots[i][k], w = weight(state, i);
      if (!(w >= 1e-12 && w <= 1e12)) throw new RangeError(`WFC invalid weight at ${i}/${k}`);
      weights[offset + k] = w;
      logs[offset + k] = w * Math.log(w);
      tags[offset + k] = flags(state, i);
      sums[i] += w;
      sumLogs[i] += logs[offset + k];
      bits[wordsAt[i] + (k >>> 5)] |= 1 << (k & 31);
    }
    touch(i);
  }

  const live = (i, k) => Boolean(bits[wordsAt[i] + (k >>> 5)] & (1 << (k & 31)));
  function each(i, fn) {
    for (let w = wordsAt[i], k = 0; w < wordsAt[i + 1]; w++, k += 32) {
      for (let remaining = bits[w]; remaining; remaining &= remaining - 1) {
        if (fn(k + lowestBit(remaining))) return true;
      }
    }
    return false;
  }

  function refreshFlags(i) {
    if (!flagDirty[i]) return;
    const start = statesAt[i];
    let some = 0, all = ~0;
    each(i, k => { some |= tags[start + k]; all &= tags[start + k]; });
    possible[i] = some;
    certain[i] = counts[i] ? all : 0;
    flagDirty[i] = 0;
  }

  function fail(issue, reason) {
    if (!failure) failure = { issue, reason };
    stats.firstConflict ??= issue;
  }

  function remove(i, k, reason) {
    const word = wordsAt[i] + (k >>> 5), mask = 1 << (k & 31);
    if (!(bits[word] & mask)) return;
    const at = statesAt[i] + k;
    if (frames.length) trail.push(i, k);
    bits[word] ^= mask;
    reasons[at] = reason;
    sums[i] -= weights[at];
    sumLogs[i] -= logs[at];
    stats.removals++;
    touch(i);
    if (!--counts[i]) {
      let causes = 0n;
      for (let a = statesAt[i]; a < statesAt[i + 1]; a++) causes |= reasons[a];
      fail({ type: 'empty-domain', cell: i }, causes);
    }
    const edge0 = i * faces;
    for (let d = 0; d < faces; d++) {
      const edge = edge0 + d;
      if (!feeds[edge]) continue;
      const group = domains[i][d].groupOf[k];
      if (!--members[groupsAt[edge] + group]) pending.push(edge, group);
    }
  }

  function restrict(i, predicate, reason) {
    let removed = 0;
    each(i, k => { if (!predicate(slots[i][k])) { remove(i, k, reason); removed++; } });
    return removed;
  }

  const wave = {
    changed: [], count: i => counts[i],
    forEach(i, visit) { each(i, k => { visit(slots[i][k]); }); },
    any(i, predicate) { return each(i, k => predicate(slots[i][k])); },
    possible(i) { refreshFlags(i); return possible[i]; },
    certain(i) { refreshFlags(i); return certain[i]; },
    restrict(i, predicate) { return restrict(i, predicate, choices); },
  };

  const rules = globals.map(rule => {
    const matches = new Map(), candidates = [];
    for (const i of rule.candidates ?? slots.keys()) {
      const states = slots[i];
      let matching = matches.get(states);
      if (!matching) {
        matching = [];
        for (let k = 0; k < states.length; k++) if (rule.match(states[k])) matching.push(k);
        matches.set(states, matching);
      }
      if (matching.length) candidates.push({ i, matching });
    }
    return { ...rule, candidates };
  });

  function enforceGlobals() {
    for (const rule of rules) {
      const selected = [], optional = [], absent = [];
      for (const { i, matching } of rule.candidates) {
        let count = 0;
        for (const k of matching) count += Number(live(i, k));
        if (!count) absent.push({ i, matching });
        else if (count === counts[i]) selected.push(i);
        else optional.push({ i, matching });
      }
      const available = selected.length + optional.length;
      const require = available === rule.min, forbid = selected.length === rule.max;
      const tooFew = available < rule.min, tooMany = selected.length > rule.max;
      if (!tooFew && !tooMany && (!optional.length || !require && !forbid)) continue;
      const fromAbsences = require || tooFew;
      let cause = 0n;
      if (fromAbsences) {
        for (const { i, matching } of absent) for (const k of matching) cause |= reasons[statesAt[i] + k];
      } else {
        for (const i of selected) for (let k = 0; k < slots[i].length; k++) {
          if (!rule.match(slots[i][k])) cause |= reasons[statesAt[i] + k];
        }
      }
      if (tooFew || tooMany) {
        fail({ type: 'global-cardinality', selected: selected.length, possible: available, min: rule.min, max: rule.max }, cause);
        return;
      }
      for (const { i, matching } of optional) {
        if (require) stats.globalPrunes += restrict(i, rule.match, cause);
        else for (const k of matching) if (live(i, k)) { remove(i, k, cause); stats.globalPrunes++; }
      }
    }
  }

  function eliminateGroup(edge, group, reason) {
    const i = Math.floor(edge / faces), d = edge % faces;
    for (const k of domains[i][d].members[group]) remove(i, k, reason);
  }

  for (let k = 0; k < unsupported.length && !failure; k += 2) eliminateGroup(unsupported[k], unsupported[k + 1], 0n);

  // Explanations use a bit per active decision. Compute them only when the
  // last support disappears; ordinary decrements perform no set operations.
  function explain(edge, group, source, d, sourceEdge) {
    if (!frames.length) return 0n;
    let why = 0n;
    const start = statesAt[source], profile = domains[source][d];
    for (const g of feeds[edge][group]) {
      if (members[groupsAt[sourceEdge] + g]) continue;
      for (const k of profile.members[g]) why |= reasons[start + k];
    }
    return why;
  }

  function* settle() {
    while (!failure) {
      while (pending.length && !failure) {
        const group = pending.pop(), edge = pending.pop();
        const d = edge % faces, j = neighbors[edge];
        const reverse = j * faces + oppositeFaces[d], start = groupsAt[reverse], row = feeds[edge][group];
        if (frames.length) counterTrail.push(edge, group);
        for (const g of row) --support[start + g];
        for (const g of row) if (!support[start + g] && members[start + g]) {
          eliminateGroup(reverse, g, explain(reverse, g, Math.floor(edge / faces), d, edge));
        }
        if ((++stats.propagations & 511) === 0) yield;
      }
      if (failure) return;
      const before = stats.removals;
      enforceGlobals();
      if (failure) return;
      if (stats.removals !== before) continue;
      if (propagate && changed.length) {
        for (const i of changed) graphDirty[i] = 0;
        wave.changed = changed;
        changed = spare;
        const issue = propagate(wave);
        spare = wave.changed;
        spare.length = 0;
        stats.graphChecks++;
        stats.graphPrunes += stats.removals - before;
        if (issue) fail(issue, choices);
      }
      if (stats.removals === before) return;
    }
  }

  function scoreChanged() {
    for (const i of scores) {
      scoreDirty[i] = 0;
      if (counts[i] <= 1) { entropy.set(i, Infinity); continue; }
      let sum = sums[i], weighted = sumLogs[i];
      // A discarded high-weight tile can leave only much smaller weights.
      if (!(sum > 1e-6) || !Number.isFinite(weighted / sum)) {
        sum = weighted = 0;
        each(i, k => { sum += weights[statesAt[i] + k]; weighted += logs[statesAt[i] + k]; });
        sums[i] = sum;
        sumLogs[i] = weighted;
      }
      entropy.set(i, Math.log(sum) - weighted / sum + jitter[i]);
    }
    scores.length = 0;
  }

  function observe(i) {
    let total = 0, pick = -1;
    each(i, k => {
      const w = weights[statesAt[i] + k] * bias(slots[i][k], i, wave);
      if (!(w > 0 && Number.isFinite(w))) throw new RangeError(`WFC invalid adaptive weight at ${i}/${k}`);
      total += tickets[k] = w;
      pick = k;
    });
    let ticket = random() * total;
    each(i, k => { if ((ticket -= tickets[k]) < 0) { pick = k; return true; } return false; });
    const flag = 1n << BigInt(frames.length);
    frames.push({ i, pick, flag, save: trail.length, counters: counterTrail.length });
    choices |= flag;
    each(i, k => { if (k !== pick) remove(i, k, flag); });
    stats.observations++;
  }

  function rewind() {
    if (!failure.reason) throw new WaveError('no-solution', stats);
    if (stats.backtracks >= rewindBudget) throw new WaveError('backtrack-budget', stats);
    let depth = frames.length - 1;
    while (depth >= 0 && !(frames[depth].flag & failure.reason)) depth--;
    if (depth < 0) throw new Error('WFC invalid conflict explanation');
    const frame = frames[depth], reason = failure.reason ^ frame.flag;
    if (depth < frames.length - 1) stats.backjumps++;
    stats.backtracks++;
    pending.length = 0;
    while (counterTrail.length > frame.counters) {
      const g = counterTrail.pop(), edge = counterTrail.pop(), d = edge % faces;
      const start = groupsAt[neighbors[edge] * faces + oppositeFaces[d]];
      for (const target of feeds[edge][g]) ++support[start + target];
    }
    while (trail.length > frame.save) {
      const k = trail.pop(), i = trail.pop(), at = statesAt[i] + k;
      bits[wordsAt[i] + (k >>> 5)] |= 1 << (k & 31);
      reasons[at] = 0n;
      sums[i] += weights[at];
      sumLogs[i] += logs[at];
      ++counts[i];
      for (let d = 0; d < faces; d++) {
        const edge = i * faces + d;
        if (feeds[edge]) ++members[groupsAt[edge] + domains[i][d].groupOf[k]];
      }
      touch(i);
    }
    frames.length = depth;
    choices = frame.flag - 1n;
    failure = null;
    remove(frame.i, frame.pick, reason);
  }

  for (let rounds = 0; ; rounds++) {
    if ((rounds & 31) === 0) yield;
    yield* settle();
    if (failure) { rewind(); continue; }
    scoreChanged();
    const i = entropy.first();
    if (i < 0) {
      const modules = slots.map((states, j) => {
        let result;
        each(j, k => { result = states[k]; return true; });
        return result;
      });
      return { modules, stats };
    }
    if (stats.observations >= observationBudget) throw new WaveError('observation-budget', stats);
    observe(i);
  }
}

export function solveWave(inputs) {
  const steps = solveWaveSteps(inputs);
  for (let step = steps.next(); ; step = steps.next()) if (step.done) return step.value;
}

// Infinite Castle uses these validators for its own circulation grammar.
const outside = coordinates.map((_, i) => oppositeFace.flatMap((_, d) => adjacent(i, d) < 0 ? [d] : []));
const traversable = module => module && (isWalkable(module.kind) || module.kind === K.landing);

export function compatible(a, b, dir, y) {
  if (dir === 4) return stackFits(stackProfile(a), stackProfile(b), stackBand(y));
  if (dir === 5) return stackFits(stackProfile(b), stackProfile(a), stackBand(y - 1));
  const side = horizontalSocket(a, dir);
  return side >= CLOSED && side === horizontalSocket(b, oppositeFace[dir]);
}

function fitsFace(module, d, socket) {
  if (d >= 4) {
    if (socket) return module.kind === socket.kind && module.dir === socket.dir && !(d === 4 && module.cap);
    if (module.kind === K.core) return d === 4 && module.cap === true;
    return !((d === 4 && module.kind === K.stair) || (d === 5 && (module.kind === K.landing || module.kind === K.canopy)));
  }
  const opening = horizontalSocket(module, d);
  return socket ? opening > CLOSED && module.kind === socket.kind && opening === aperture(socket.profile) : opening === CLOSED;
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
      const j = districtNeighbors[i * 6 + face];
      if (j >= 0 && (!modules[j] || !compatible(module, modules[j], face, coordinates[i].y + yOffset))) {
        return { type: 'adjacency', cell: location(), face, module, neighbor: modules[j] };
      }
    }
  }
  return null;
}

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
  return first < 0 ? null : { type: 'disconnected-circulation', cell: cellAt(first), kind: modules[first].kind, reachable: queue.length };
}
