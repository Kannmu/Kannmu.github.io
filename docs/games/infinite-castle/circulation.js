import { AREA, SIZE, MIN_Y, MAX_Y, K, adjacent, bit, coordinates, index, opposite } from '../foldlight/world-grid.js';

const SIDES = [0, 1, 2, 3], LAST = SIZE - 1;
const tileAt = (x, z) => index(x, MIN_Y, z);
const atLevel = (tile, y) => tile + (y - MIN_Y) * AREA;
const local = coordinates.slice(0, AREA);
const interior = local.map(({ x, z }) => x > 0 && x < LAST && z > 0 && z < LAST);
const pocket = local.map(({ x, z }) => x > 1 && x < LAST - 1 && z > 1 && z < LAST - 1);
const distance = ({ x, z }) => Math.abs(x - LAST / 2) + Math.abs(z - LAST / 2);
const AIR = Object.freeze({ kind: K.air, ports: 0, dir: 0 });

export const gateIndex = (lane, y, d) => index(d === 1 ? LAST : d === 3 ? 0 : lane, y,
  d === 0 ? 0 : d === 2 ? LAST : lane);

export function observe(candidates, random) {
  let ticket = random() * candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
  for (const candidate of candidates) if ((ticket -= candidate.weight) < 0) return candidate;
  return candidates.at(-1);
}

// Translate and rotate every vertical motif over the same interior lattice.
const drops = [], stairs = [];
for (let start = 0; start < AREA; start++) if (interior[start]) for (const dir of SIDES) {
  const first = adjacent(start, dir), second = adjacent(first, dir);
  if (pocket[start] && pocket[first] && pocket[second]) {
    drops.push({ start, dir, target: first, runout: second, tiles: [first, second],
      weight: 1 + .18 * distance(local[second]) });
  }
  for (const turn of [0, -1, 1]) {
    const endDir = (dir + turn + 4) & 3;
    const bend = turn ? second : -1;
    const last = turn ? adjacent(bend, endDir) : second, end = adjacent(last, endDir);
    if (!pocket[first] || !pocket[last] || !interior[end] || (turn && !pocket[bend])) continue;
    stairs.push({ start, dir, first, bend, last, end, endDir, tiles: turn ? [first, bend, last] : [first, last],
      weight: turn ? 1.15 : 1.35 });
  }
}

const emptyFlight = { tiles: [], weight: 3 };
const launchHeights = [{ layer: 1, weight: 1 }, { layer: 2, weight: 1 }];

function* collapseStructure(random, core, entry) {
  const blocked = new Set([core]), anchors = new Set([entry]);
  const seen = new Uint8Array(AREA), queue = new Uint8Array(AREA);
  function viable(motif) {
    if (blocked.has(motif.start) || blocked.has(motif.end) ||
        motif.tiles.some(tile => blocked.has(tile) || anchors.has(tile))) return false;
    if (!motif.tiles.length) return true;
    seen.fill(0);
    for (const tile of blocked) seen[tile] = 1;
    for (const tile of motif.tiles) seen[tile] = 1;
    // Optimistic graph: rejecting this footprint before observation avoids sealing off other terminals.
    let size = 1;
    queue[0] = entry; seen[entry] = 1;
    for (let n = 0; n < size; n++) for (const d of SIDES) {
      const j = adjacent(queue[n], d);
      if (!interior[j] || seen[j]) continue;
      queue[size++] = j; seen[j] = 1;
    }
    return size + blocked.size + motif.tiles.length === (SIZE - 2) ** 2;
  }
  function reserve(motif) {
    for (const tile of motif.tiles) blocked.add(tile);
    if (motif.start !== undefined) anchors.add(motif.start);
    if (motif.end !== undefined) anchors.add(motif.end);
    return motif;
  }
  function* supported(candidates) {
    const domain = [];
    for (let n = 0; n < candidates.length; n++) {
      if (viable(candidates[n])) domain.push(candidates[n]);
      if ((n & 31) === 31) yield;
    }
    return domain;
  }
  const dropDomain = yield* supported(drops);
  if (!dropDomain.length) throw new Error('Castle: empty drop motif domain');
  const launch = { ...reserve(observe(dropDomain, random)), layer: observe(launchHeights, random).layer };
  const flights = new Array(2);
  const first = Number(random() < .5);
  for (const layer of [first, 1 - first]) {
    const domain = yield* supported(stairs);
    domain.push(emptyFlight);
    // The empty stair has a real weight; allow up to one such observation per band.
    const choices = flights[1 - layer] === emptyFlight && domain.length > 1 ? domain.slice(0, -1) : domain;
    flights[layer] = reserve(observe(choices, random));
  }
  return { blocked, launch, flights };
}

const lowBit = set => set & -set;
const valueOf = flag => 31 - Math.clz32(flag);
const multiple = set => (set & (set - 1)) !== 0;
const MASKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
const OPEN_MASKS = SIDES.map(dir => MASKS.reduce((set, mask) => mask & bit(dir) ? set | bit(mask) : set, 0));
const BASE_WEIGHTS = [14, .45, .45, 2.9, .45, 3.8, 2.9, 1.8, .45, 2.9, 3.8, 1.8, 2.9, 1.8, 1.8, .72];
const weightLogs = BASE_WEIGHTS.map(weight => weight * Math.log(weight));
const entropy = new Float32Array(65536);
function domainEntropy(domain) {
  if (entropy[domain]) return entropy[domain];
  let sum = 0, logs = 0;
  for (let set = domain; set; set &= set - 1) {
    const mask = valueOf(lowBit(set));
    sum += BASE_WEIGHTS[mask]; logs += weightLogs[mask];
  }
  return entropy[domain] = Math.log(sum) - logs / sum;
}

// Each tile's wave is a set of door masks. Edge support requires the same socket
// at both ends. The flood additionally prunes states no longer reachable from the core.
function* collapseDeck(random, blocked, specs, entry, stats) {
  const wave = new Uint16Array(AREA), links = new Int16Array(AREA * 4).fill(-1);
  const ties = Float32Array.from(wave, () => random() * .28);
  const root = entry, seen = new Uint8Array(AREA), queue = new Uint8Array(AREA), old = new Uint16Array(AREA);
  const pending = [], queued = new Uint8Array(AREA);
  const enabled = i => Boolean(specs.has(i) || (interior[i] && !blocked.has(i)));
  for (let i = 0; i < AREA; i++) {
    if (!enabled(i)) { wave[i] = 1; continue; }
    const spec = specs.get(i), required = spec?.required ?? 0;
    let allowed = spec?.external ?? 0;
    for (const d of SIDES) {
      const j = adjacent(i, d);
      if (enabled(j)) { allowed |= bit(d); links[i * 4 + d] = j; }
    }
    allowed &= spec?.allowed ?? 15;
    for (const mask of MASKS) if (!(mask & ~allowed) && (mask & required) === required && (mask || !spec)) wave[i] |= bit(mask);
  }
  function enqueue(i) {
    if (queued[i]) return;
    pending.push(i); queued[i] = 1;
  }
  function propagate() {
    while (true) {
      for (; pending.length; ) {
        const i = pending.pop(); queued[i] = 0;
        const from = wave[i];
        if (!from) return false;
        for (const d of SIDES) {
          const j = links[i * 4 + d];
          if (j < 0) continue;
          const out = OPEN_MASKS[d], back = OPEN_MASKS[opposite(d)];
          const keep = from & out ? (from & ~out ? 65535 : back) : ~back;
          const to = wave[j] & keep;
          if (to !== wave[j]) { wave[j] = to; enqueue(j); }
        }
      }
      seen.fill(0);
      let size = 1;
      queue[0] = root; seen[root] = 1;
      for (let n = 0; n < size; n++) {
        const i = queue[n];
        for (const d of SIDES) {
          const j = links[i * 4 + d];
          if (j < 0 || seen[j] || !(wave[i] & OPEN_MASKS[d])) continue;
          queue[size++] = j; seen[j] = 1;
        }
      }
      for (let i = 0; i < AREA; i++) if (!seen[i]) {
        if (!(wave[i] & 1)) return false;
        if (wave[i] !== 1) { wave[i] = 1; enqueue(i); }
      }
      if (!pending.length) return true;
    }
  }
  for (let i = 0; i < AREA; i++) if (enabled(i)) enqueue(i);
  if (!propagate()) throw new Error('Castle: impossible structural terminals');
  let slice = 0;
  while (true) {
    let best = Infinity, at = -1;
    for (let i = 0; i < AREA; i++) if (multiple(wave[i])) {
      const score = domainEntropy(wave[i]) + ties[i];
      if (score < best) { best = score; at = i; }
    }
    if (at < 0) return wave;
    let domain = wave[at];
    old.set(wave);
    // Every eligible shared edge is independent until a mask is observed. At least
    // the mask opening all supported edges can keep optimistic terminals connected.
    for (;;) {
      let total = 0;
      for (let set = domain; set; set &= set - 1) total += BASE_WEIGHTS[valueOf(lowBit(set))];
      let ticket = random() * total, next = 0;
      for (let set = domain; set; set &= set - 1) {
        next = lowBit(set);
        if ((ticket -= BASE_WEIGHTS[valueOf(next)]) < 0) break;
      }
      wave[at] = next; enqueue(at); stats.observations++;
      if (propagate()) break;
      stats.rejected++;
      wave.set(old); pending.length = 0; queued.fill(0); domain ^= next;
      if (!domain) throw new Error('Castle: no supported tile observation');
    }
    if (++slice === 8) { slice = 0; yield; }
  }
}

export function* collapseCirculation(random, levels, shaft, gates) {
  const core = tileAt(shaft.x, shaft.z), entry = adjacent(core, shaft.dir);
  const { blocked, launch, flights } = yield* collapseStructure(random, core, entry);
  const modules = new Array(AREA * (MAX_Y - MIN_Y + 1)).fill(AIR);
  const stats = { observations: 0, rejected: 0, flights: 0, decks: 0, opened: 0 };
  for (let y = MIN_Y; y <= MAX_Y; y++) {
    modules[atLevel(core, y)] = { kind: K.core, ports: levels.includes(y) ? bit(shaft.dir) : 0, dir: shaft.dir };
  }
  for (const [layer, y] of levels.entries()) {
    const specs = new Map();
    function terminal(tile, required, external, role, allowed) {
      const current = specs.get(tile);
      specs.set(tile, { required: required | (current?.required ?? 0), external: external | (current?.external ?? 0),
        allowed: allowed ?? current?.allowed, role: current?.role ?? role });
    }
    const corePort = bit(opposite(shaft.dir));
    terminal(entry, corePort, corePort, 'stair-gate');
    for (const d of SIDES) {
      const socket = gates[d][layer], tile = gateIndex(socket.lane, MIN_Y, d), ports = bit(d) | bit(opposite(d));
      terminal(tile, ports, bit(d), socket.open ? 'open-boundary' : 'boundary', ports);
    }
    const outgoing = flights[layer], incoming = flights[layer - 1];
    if (outgoing?.tiles.length) terminal(outgoing.start, bit(outgoing.dir), bit(outgoing.dir), 'stair-porch');
    if (incoming?.tiles.length) {
      const port = bit(opposite(incoming.endDir));
      terminal(incoming.end, port, port, 'stair-porch');
    }
    if (layer === launch.layer - 1) {
      const forward = bit(launch.dir), back = bit(opposite(launch.dir));
      terminal(launch.start, forward, 0);
      terminal(launch.target, forward | back, 0, 'catch', forward | back);
      terminal(launch.runout, back, 0, 'catch', back);
    } else if (layer === launch.layer) terminal(launch.start, 0, 0, 'drop');
    const deck = yield* collapseDeck(random, blocked, specs, entry, stats);
    for (let tile = 0; tile < AREA; tile++) {
      const ports = valueOf(deck[tile]);
      if (!ports) continue;
      const role = specs.get(tile)?.role;
      const module = { kind: K.deck, ports, dir: 0, ...(role && { role }) };
      if (layer === launch.layer && tile === launch.start) {
        module.role = 'drop';
        module.drop = { dir: launch.dir, opening: true };
      } else if (layer === 0 && role === 'catch') {
        module.runway = tile === launch.target ? bit(launch.dir) : bit(opposite(launch.dir));
      }
      modules[atLevel(tile, y)] = module;
      stats.decks++;
      if (role === 'open-boundary') stats.opened++;
    }
  }
  for (const [layer, stair] of flights.entries()) if (stair.tiles.length) {
    const y = levels[layer];
    function flight(tile, h, dir) {
      modules[atLevel(tile, h)] = { kind: K.stair, dir, ports: bit(opposite(dir)), form: 'flight' };
      modules[atLevel(tile, h + 1)] = { kind: K.landing, dir, ports: bit(dir) };
    }
    flight(stair.first, y, stair.dir);
    flight(stair.last, y + 1, stair.endDir);
    if (stair.bend >= 0) modules[atLevel(stair.bend, y + 1)] = {
      kind: K.deck, dir: 0, ports: bit(opposite(stair.dir)) | bit(stair.endDir), role: 'stair-porch',
    };
    stats.flights++;
  }
  // Decoration must leave the entire shaft and the launch's column clear.
  blocked.add(launch.start);
  return { modules, spawn: atLevel(launch.start, levels[launch.layer]), launch: launch.dir, blocked, stats };
}
