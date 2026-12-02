import { K, KIND_NAMES, VOLUME, adjacent, bit, coordinates, isEnclosed, isWalkable, opposite } from './world-grid.js';
import { CLOSED, horizontalSocket } from './world-grammar.js';

const UP = 4, DOWN = 5, SPAN_LIMIT = 3;
const isMasonry = kind => kind === K.solid || isEnclosed(kind);
const canAbut = kind => kind === K.landing || (isWalkable(kind) && kind !== K.stair && kind !== K.bridge && kind !== K.deck);
const isSpan = kind => kind === K.bridge || kind === K.deck;

// Track foundations independently of WFC face matching. A pair of valid-looking
// sockets cannot support anything unless the load path eventually reaches earth.
function* findSupportIssues(modules, boundary, yOffset, openSky) {
  const rooted = new Uint8Array(VOLUME), seenSpan = new Uint8Array(VOLUME);
  const structures = [], spans = [], flights = new Map(), landings = new Map(), faults = new Map();
  const kindAt = i => modules[i]?.kind ?? K.air;
  const at = i => ({ ...coordinates[i], y: coordinates[i].y + yOffset });
  const height = i => coordinates[i].y + yOffset;
  const matches = (i, d, j) => {
    if (j < 0 || !modules[i] || !modules[j]) return false;
    const socket = horizontalSocket(modules[i], d);
    return socket > CLOSED && socket === horizontalSocket(modules[j], opposite(d));
  };
  const mark = (i, type, details) => {
    if (!faults.has(i)) faults.set(i, { type, cell: at(i), kind: KIND_NAMES[kindAt(i)], ...details });
  };
  // Only the grade band owns the implicit bedrock. A negative band must
  // prove its load through an in-volume cell or an explicit core boundary.
  const earth = (i, below) => height(i) <= 0 && (below < 0 ? yOffset === 0 :
    kindAt(below) === K.air && !openSky?.[below]);
  // A buried landing has no floor, but the gallery walls cut around the head
  // still bear the street slab above it. This exception ends at grade.
  const undercroft = below => below >= 0 && height(below) < 0 && !isSpan(kindAt(below)) &&
    kindAt(below) !== K.canopy && kindAt(below) !== K.core;
  const contact = below => below < 0 ? null : at(below);

  for (let i = 0; i < VOLUME; i++) {
    const kind = kindAt(i);
    if (kind === K.air) continue;
    const here = modules[i], { dir } = here;
    structures.push(i);
    if (kind === K.stair) {
      const head = adjacent(i, UP), low = adjacent(i, opposite(dir)), high = head >= 0 ? adjacent(head, dir) : -1;
      if (kindAt(head) !== K.landing || modules[head].dir !== dir) mark(i, 'stair-link', { end: 'head', target: contact(head) });
      else {
        landings.set(head, i);
        flights.set(i, { low, high });
        if (!canAbut(kindAt(low)) && !isSpan(kindAt(low)) || !matches(i, opposite(dir), low)) {
          mark(i, 'stair-link', { end: 'foot', target: contact(low) });
        } else if (!canAbut(kindAt(high)) && !isSpan(kindAt(high)) || !matches(head, dir, high)) {
          mark(i, 'stair-link', { end: 'summit', target: contact(high) });
        }
      }
    }
    if (!isSpan(kind) || seenSpan[i]) continue;
    const axis = kind === K.bridge ? dir & 1 : here.ports === 10 ? 1 : 0;
    const reverse = opposite(axis), mask = bit(axis) | bit(reverse);
    const sameAxis = j => kindAt(j) === kind && (kind === K.bridge ? (modules[j].dir & 1) === axis : modules[j].ports === mask);
    let start = i;
    // Walk the physical run rather than the port graph: a broken joint may not
    // split a long span into two independently accepted short spans.
    while (sameAxis(adjacent(start, reverse))) start = adjacent(start, reverse);
    const run = [];
    for (let j = start; j >= 0 && !seenSpan[j]; j = adjacent(j, axis)) {
      if (j !== i && !sameAxis(j)) break;
      seenSpan[j] = 1;
      run.push(j);
    }
    const end = run.at(-1), a = adjacent(start, reverse), b = adjacent(end, axis);
    const prefix = kind === K.bridge ? 'bridge' : 'deck';
    if (run.length > SPAN_LIMIT) mark(start, `${prefix}-length`, { axis, length: run.length, limit: SPAN_LIMIT });
    for (const j of run) if (modules[j].ports !== mask) mark(j, `${prefix}-shape`, { axis, ports: modules[j].ports });
    for (let n = 1; n < run.length; n++) if (!matches(run[n - 1], axis, run[n])) {
      mark(run[n - 1], `${prefix}-joint`, { axis, target: at(run[n]) });
    }
    for (const [j, d, endpoint] of [[start, reverse, a], [end, axis, b]]) {
      if (!canAbut(kindAt(endpoint)) || !matches(j, d, endpoint)) {
        mark(j, `${prefix}-abutment`, { axis, face: d, target: contact(endpoint) });
      }
    }
    spans.push({ run, a, b });
  }

  const hasRoot = i => i >= 0 && rooted[i] === 1;
  let changed;
  do {
    changed = false;
    for (const i of structures) {
      if (rooted[i] || faults.has(i)) continue;
      const { kind, dir, lintel } = modules[i], y = height(i), below = adjacent(i, DOWN), base = kindAt(below);
      let bears;
      if (isSpan(kind)) continue;
      if (kind === K.core) {
        const socket = below < 0 ? boundary?.(i, DOWN) : undefined;
        bears = below < 0 ? socket?.kind === K.core && socket.dir === dir :
          base === K.core && modules[below].dir === dir && !modules[below].cap && hasRoot(below);
      } else if (kind === K.landing) {
        bears = hasRoot(landings.get(i));
      } else if (kind === K.canopy) {
        bears = base === K.deck && hasRoot(below);
      } else if (lintel) {
        // The kit puts four masonry piers down to the actual grade paving.
        bears = kind === K.solid && y === 1 && (base === K.street || base === K.court) && hasRoot(below);
      } else {
        bears = (isMasonry(base) && hasRoot(below)) || earth(i, below) ||
          (y <= 0 && undercroft(below) && hasRoot(below));
        if (!bears && kind === K.stair && y < 0) {
          const ends = flights.get(i);
          bears = ends && hasRoot(ends.low) && hasRoot(ends.high);
        }
      }
      if (bears) rooted[i] = 1, changed = true;
    }
    for (const { run, a, b } of spans) {
      if (rooted[run[0]] || !hasRoot(a) || !hasRoot(b) || run.some(i => faults.has(i))) continue;
      for (const i of run) rooted[i] = 1;
      changed = true;
    }
  } while (changed);

  for (const i of structures) {
    const fault = faults.get(i);
    if (fault) { yield fault; continue; }
    if (rooted[i]) continue;
    const { kind, lintel } = modules[i], below = adjacent(i, DOWN);
    const type = kind === K.stair ? 'unsupported-stair' : kind === K.landing ? (landings.has(i) ? 'unsupported-landing' : 'landing-link') :
      kind === K.core ? 'unsupported-core' : kind === K.bridge ? 'unsupported-bridge' : kind === K.deck ? 'unsupported-deck' :
      kind === K.canopy ? 'unsupported-canopy' : lintel ? 'unplanted-lintel' : 'unsupported-mass';
    yield { type, cell: at(i), kind: KIND_NAMES[kind], below: contact(below), belowKind: KIND_NAMES[kindAt(below)] };
  }
}

export function diagnoseSupport(modules, boundary, yOffset = 0, { openSky } = {}) {
  return findSupportIssues(modules, boundary, yOffset, openSky).next().value ?? null;
}

export function supportIssues(modules, boundary, yOffset = 0, { openSky } = {}) {
  return [...findSupportIssues(modules, boundary, yOffset, openSky)];
}

// Independently trace actual load paths, rather than treating a pair of legal
// sockets as proof that either cell is founded. A span can depend on two
// already-founded abutments but may not root itself or another span.
export function auditMicroSupport(modules, cy, contact) {
  const rooted = new Uint8Array(VOLUME), bad = new Set(), faults = [];
  const mark = (i, type) => { if (!bad.has(i)) { bad.add(i); faults.push({ type, cell: coordinates[i] }); } };
  const load = i => i >= 0 && rooted[i];
  const port = (i, d, j) => j >= 0 && modules[i].ports & bit(d) && modules[j].ports & bit(opposite(d));
  const supportedMass = state => state && (state.hidden || isEnclosed(state.kind) || state.kind === K.solid ||
    state.kind === K.deck && state.span === undefined);
  const runs = [];
  for (let i = 0; i < VOLUME; i++) {
    const state = modules[i];
    if (state.hidden) { rooted[i] = 1; continue; }
    if (state.span === undefined || state.span !== 0) continue;
    const { dir } = state, reverse = opposite(dir);
    const a = adjacent(i, reverse), run = [i];
    let last = i, b = adjacent(last, dir);
    while (b >= 0 && modules[b].span === run.length && modules[b].dir === dir && port(last, dir, b)) {
      run.push(b); last = b; b = adjacent(last, dir);
    }
    if (run.length > SPAN_LIMIT || !port(i, reverse, a) || !port(last, dir, b) ||
      modules[a].span !== undefined || modules[b].span !== undefined) { mark(i, 'span-abutment'); continue; }
    runs.push({ a, b, run });
  }
  let changed;
  do {
    changed = false;
    for (let i = 0; i < VOLUME; i++) {
      const state = modules[i], { kind, dir } = state;
      if (rooted[i] || kind === K.air || state.span !== undefined || bad.has(i)) continue;
      const j = adjacent(i, DOWN), below = j < 0 ? contact(i) : modules[j];
      if (!below) continue;
      const bearing = j < 0 || load(j);
      let rootedHere;
      if (kind === K.core) rootedHere = below.kind === K.core && below.dir === dir && !below.cap && bearing;
      else if (kind === K.landing) rootedHere = below.kind === K.stair && below.dir === dir && below.form === state.form && bearing;
      else if (state.waterDown) rootedHere = below.kind === K.canal && below.waterUp && bearing;
      else if (kind === K.canopy) rootedHere = below.kind === K.deck && bearing;
      else rootedHere = bearing && (supportedMass(below) || (cy < 0 || cy === 0 && coordinates[i].y === 0) &&
        !below.part && [K.street, K.court, K.landing, K.canal, K.terrace].includes(below.kind));
      if (rootedHere) { rooted[i] = 1; changed = true; }
    }
    for (const { a, b, run } of runs) if (!rooted[run[0]] && load(a) && load(b)) {
      for (const i of run) rooted[i] = 1;
      changed = true;
    }
  } while (changed);
  for (let i = 0; i < VOLUME; i++) if (modules[i].kind !== K.air && !rooted[i])
    mark(i, modules[i].span !== undefined ? 'unsupported-span' : 'unsupported-mass');
  return faults;
}
