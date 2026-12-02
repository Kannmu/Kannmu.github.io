import { AREA, SIZE, MIN_Y, MAX_Y, K, adjacent, bit, coordinates, index, opposite } from '../foldlight/world-grid.js';

const SIDES = [0, 1, 2, 3], LAST = SIZE - 1;
const tileAt = (x, z) => index(x, MIN_Y, z);
const atLevel = (tile, y) => tile + (y - MIN_Y) * AREA;
const local = coordinates.slice(0, AREA);
const interior = local.map(({ x, z }) => x > 0 && x < LAST && z > 0 && z < LAST);
const pocket = local.map(({ x, z }) => x > 1 && x < LAST - 1 && z > 1 && z < LAST - 1);
const walkNeighbors = local.map((_, tile) => SIDES.map(dir => adjacent(tile, dir)).filter(next => interior[next]));
const distance = ({ x, z }) => Math.abs(x - LAST / 2) + Math.abs(z - LAST / 2);
const AIR = Object.freeze({ kind: K.air, ports: 0, dir: 0 });
const lowBit = set => set & -set;
const valueOf = flag => 31 - Math.clz32(flag);

export const gateIndex = (lane, y, d) => index(d === 1 ? LAST : d === 3 ? 0 : lane, y,
  d === 0 ? 0 : d === 2 ? LAST : lane);

export function observe(candidates, random) {
  let ticket = random() * candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
  for (const candidate of candidates) if ((ticket -= candidate.weight) < 0) return candidate;
  return candidates.at(-1);
}

// Intermediate porch paths, expressed relative to the first flight. The last
// step enters the second flight, which continues in that same direction.
const forms = [
  { steps: [0], weight: 1.9 },
  { steps: [0, -1], weight: 1.1 }, { steps: [0, 1], weight: 1.1 },
  { steps: [0, -1, 2], weight: .9 }, { steps: [0, 1, 2], weight: .9 },
];
const drops = [], stairs = [];
for (let start = 0; start < AREA; start++) if (interior[start]) for (const dir of SIDES) {
  const first = adjacent(start, dir), second = adjacent(first, dir);
  if (pocket[start] && pocket[first] && pocket[second]) {
    drops.push({ start, dir, target: first, runout: second, tiles: [first, second], footprint: [start, first, second],
      weight: 1 + .18 * distance(local[second]) });
  }
  if (!interior[first]) continue;
  for (const { steps, weight } of forms) {
    const headings = steps.map(turn => (dir + turn + 4) & 3), porches = [], tiles = [first];
    let last = first;
    for (let i = 0; i < headings.length; i++) {
      last = adjacent(last, headings[i]);
      if (!interior[last]) break;
      tiles.push(last);
      if (i + 1 < headings.length) porches.push({ tile: last, ports: bit(opposite(headings[i])) | bit(headings[i + 1]) });
    }
    if (!interior[last]) continue;
    const endDir = headings.at(-1), end = adjacent(last, endDir);
    if (!interior[end]) continue;
    const edgeTiles = tiles.reduce((count, tile) => count + Number(!pocket[tile]), 0);
    stairs.push({ id: stairs.length, start, dir, first, porches, last, end, endDir, tiles,
      footprint: [start, ...tiles, end], weight: weight * .88 ** edgeTiles });
  }
}

// An observed footprint removes every competing translation touching it,
// including approach and exit columns, even across different deck transitions.
const wordCount = Math.ceil(stairs.length / 32);
const fullWave = new Uint32Array(wordCount);
const footprintOptions = Array.from({ length: AREA }, () => new Uint32Array(wordCount));
const bodyOptions = Array.from({ length: AREA }, () => new Uint32Array(wordCount));
for (const [i, { footprint, tiles }] of stairs.entries()) {
  const word = i >>> 5, flag = bit(i & 31);
  fullWave[word] |= flag;
  for (const tile of footprint) footprintOptions[tile][word] |= flag;
  for (const tile of tiles) bodyOptions[tile][word] |= flag;
}
function exclude(wave, tiles, tileOptions = footprintOptions) {
  for (const tile of tiles) for (let w = 0; w < wordCount; w++) wave[w] &= ~tileOptions[tile][w];
  return wave;
}
function hasRoom(wave, needed) {
  for (const word of wave) for (let set = word; set; set &= set - 1) if (--needed === 0) return true;
  return false;
}

const launchHeights = [{ layer: 1, weight: 1 }, { layer: 2, weight: 1 }];

function* collapseStructure(random, core, entry, gates, transitions, stats) {
  const blocked = new Set([core]);
  const seen = new Uint8Array(AREA), queue = new Uint8Array(AREA);
  function connected({ tiles }) {
    seen.fill(0);
    for (const tile of blocked) seen[tile] = 1;
    for (const tile of tiles) seen[tile] = 1;
    // Keep an optimistic approach graph from the shaft door to every remaining
    // interior tile, including the reserved inlets of all exterior gates.
    let size = 1;
    queue[0] = entry; seen[entry] = 1;
    for (let n = 0; n < size; n++) for (const j of walkNeighbors[queue[n]]) {
      if (seen[j]) continue;
      queue[size++] = j; seen[j] = 1;
    }
    return size + blocked.size + tiles.length === (SIZE - 2) ** 2;
  }
  const order = Array.from({ length: transitions }, (_, layer) => layer);
  if (random() < .5) order.reverse();
  const flights = Array.from({ length: transitions }, () => []);
  const slots = [...order, ...order];
  function* observeFlights(wave, depth) {
    if (depth === slots.length) return true;
    const domain = [], remaining = slots.length - depth;
    let work = 0;
    for (let w = 0; w < wordCount; w++) for (let set = wave[w]; set; set &= set - 1) {
      const flag = lowBit(set), motif = stairs[w * 32 + valueOf(flag)];
      if (connected(motif)) domain.push(motif);
      else wave[w] ^= flag;
      if ((++work & 31) === 0) yield;
    }
    if (domain.length < remaining) return false;
    const list = flights[slots[depth]];
    while (domain.length) {
      const motif = observe(domain, random);
      const next = remaining > 1 ? exclude(wave.slice(), motif.footprint) : null;
      // A variant cannot fill a slot if it leaves too little support for the others.
      if (next && !hasRoom(next, remaining - 1)) {
        domain.splice(domain.indexOf(motif), 1);
        wave[motif.id >>> 5] &= ~bit(motif.id & 31);
        if ((++work & 31) === 0) yield;
        continue;
      }
      stats.motifObservations++;
      for (const tile of motif.tiles) blocked.add(tile);
      list.push(motif);
      if (yield* observeFlights(next, depth + 1)) return true;
      // Rewind only this local motif decision, never the deck or district.
      stats.motifRewinds++;
      list.pop();
      for (const tile of motif.tiles) blocked.delete(tile);
      domain.splice(domain.indexOf(motif), 1);
      wave[motif.id >>> 5] &= ~bit(motif.id & 31);
      yield;
    }
    return false;
  }
  const dropDomain = [];
  for (const drop of drops) {
    if (!drop.footprint.includes(core) && !drop.footprint.includes(entry) && connected(drop)) dropDomain.push(drop);
  }
  const inlets = gates.flatMap((sockets, dir) => sockets.map(({ lane }) =>
    adjacent(gateIndex(lane, MIN_Y, dir), opposite(dir))));
  // A porch may receive a gate; a flight passing through that column may not.
  const open = exclude(exclude(fullWave.slice(), [core, entry]), inlets, bodyOptions);
  while (dropDomain.length) {
    const drop = observe(dropDomain, random);
    for (const tile of drop.tiles) blocked.add(tile);
    if (yield* observeFlights(exclude(open.slice(), drop.footprint), 0)) {
      return { blocked, launch: { ...drop, layer: observe(launchHeights, random).layer }, flights };
    }
    for (const tile of drop.tiles) blocked.delete(tile);
    dropDomain.splice(dropDomain.indexOf(drop), 1);
    yield;
  }
  throw new Error('Castle: no supported drop and staircase assembly');
}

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
    const external = spec?.external ?? 0;
    let allowed = external;
    for (const d of SIDES) {
      const j = adjacent(i, d);
      if (enabled(j)) { allowed |= bit(d); links[i * 4 + d] = j; }
    }
    allowed &= spec?.allowed ?? 15;
    for (const mask of MASKS) if (!(mask & ~allowed) && (mask & required) === required &&
        (!spec || (mask & ~external))) wave[i] |= bit(mask);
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
  const stats = { observations: 0, rejected: 0, motifObservations: 0, motifRewinds: 0, flights: 0, decks: 0, opened: 0 };
  const { blocked, launch, flights } = yield* collapseStructure(random, core, entry, gates, levels.length - 1, stats);
  const modules = new Array(AREA * (MAX_Y - MIN_Y + 1)).fill(AIR);
  for (let y = MIN_Y; y <= MAX_Y; y++) {
    modules[atLevel(core, y)] = { kind: K.core, ports: levels.includes(y) ? bit(shaft.dir) : 0, dir: shaft.dir };
  }
  for (const [layer, y] of levels.entries()) {
    const specs = new Map();
    function terminal(tile, required, external, role, allowed) {
      specs.set(tile, { required, external, allowed, role });
    }
    const corePort = bit(opposite(shaft.dir));
    terminal(entry, corePort, corePort, 'stair-gate');
    for (const d of SIDES) {
      const socket = gates[d][layer], tile = gateIndex(socket.lane, MIN_Y, d), ports = bit(d) | bit(opposite(d));
      terminal(tile, ports, bit(d), socket.open ? 'open-boundary' : 'boundary', ports);
    }
    for (const { start, dir } of flights[layer] ?? []) terminal(start, bit(dir), bit(dir), 'stair-porch');
    for (const { end, endDir } of flights[layer - 1] ?? []) {
      const port = bit(opposite(endDir));
      terminal(end, port, port, 'stair-porch');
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
      } else if (role === 'catch') {
        module.runway = tile === launch.target ? bit(launch.dir) : bit(opposite(launch.dir));
      }
      modules[atLevel(tile, y)] = module;
      stats.decks++;
      if (role === 'open-boundary') stats.opened++;
    }
  }
  function flight(tile, h, dir) {
    modules[atLevel(tile, h)] = { kind: K.stair, dir, ports: bit(opposite(dir)), form: 'flight' };
    modules[atLevel(tile, h + 1)] = { kind: K.landing, dir, ports: bit(dir) };
  }
  for (const [layer, links] of flights.entries()) for (const stair of links) {
    const y = levels[layer];
    flight(stair.first, y, stair.dir);
    flight(stair.last, y + 1, stair.endDir);
    for (const { tile, ports } of stair.porches) modules[atLevel(tile, y + 1)] = {
      kind: K.deck, dir: 0, ports, role: 'stair-porch',
    };
    stats.flights++;
  }
  // Decoration must leave the entire shaft and the launch's column clear.
  blocked.add(launch.start);
  return { modules, spawn: atLevel(launch.start, levels[launch.layer]), launch: launch.dir, blocked, stats };
}
