import { AREA, SIZE, MIN_Y, K, adjacent, bit, coordinates, hashAt, index, opposite } from '../foldlight/world-grid.js';

const SIDES = [0, 1, 2, 3];
const LAST = SIZE - 1;
const tileAt = (x, z) => index(x, MIN_Y, z);
const atLevel = (tile, y) => tile + (y - MIN_Y) * AREA;
const inner = (v, margin = 1) => v >= margin && v < SIZE - margin;
const tiles = coordinates.slice(0, AREA);
const interior = tiles.map(({ x, z }) => inner(x) && inner(z));
const pocket = tiles.map(({ x, z }) => inner(x, 2) && inner(z, 2));
const openingBridge = [5, 4, 3, 2].map(z => tileAt(4, z));
const openingWell = [tileAt(5, 5), tileAt(5, 6)];
const DROP_INTERVAL = 3;

function planDrop(core, door, word, cy, originColumn) {
  const sites = [];
  for (let z = 3; z <= 5; z++) for (let x = 3; x <= 5; x++) {
    const target = tileAt(x, z);
    if (target === core || target === door) continue;
    for (const dir of SIDES) {
      const approach = adjacent(target, opposite(dir));
      if (approach !== core) sites.push({ target, approach, dir });
    }
  }
  // The same void and approach are reserved through the whole column.
  const site = originColumn ? { target: openingWell[0], approach: openingBridge[0], dir: 1 } : sites[word % sites.length];
  const catches = (cy - (originColumn ? 1 : (word >>> 8) % DROP_INTERVAL)) % DROP_INTERVAL === 0;
  const variant = hashAt(word, cy, 0, 0x5195fd2b);
  const firstDrop = originColumn && cy === 0;
  const launch = firstDrop ? 0 : catches ? 1 + (variant >>> 1) % 2 : (variant >>> 1) % 3;
  return { ...site, catches, launch, style: firstDrop || (variant & 1) ? 'balcony' : 'notch' };
}

export const gateIndex = (lane, y, d) => index(d === 1 ? LAST : d === 3 ? 0 : lane, y,
  d === 0 ? 0 : d === 2 ? LAST : lane);

function skyStair(start, dir, turn) {
  const first = adjacent(start, dir), endDir = (dir + turn + 4) & 3;
  const middle = turn ? adjacent(first, dir) : -1;
  const second = adjacent(turn ? middle : first, endDir), end = adjacent(second, endDir);
  if (!pocket[first] || !pocket[second] || (turn && !pocket[middle]) || !interior[end]) return null;
  return { start, end, dir, endDir, middle, first, second, tiles: turn ? [first, middle, second] : [first, second] };
}

const stairsByShape = [[], []], wells = [];
for (let i = 0; i < AREA; i++) {
  if (!interior[i]) continue;
  for (const dir of SIDES) for (const turn of [0, -1, 1]) {
    const stair = skyStair(i, dir, turn);
    if (stair) stairsByShape[Number(Boolean(turn))].push(stair);
  }
  if (pocket[i]) for (const dir of [1, 2]) {
    const next = adjacent(i, dir);
    if (pocket[next]) wells.push([i, next]);
  }
}

function pick(items, rng, fits) {
  const first = Math.floor(rng() * items.length);
  for (let n = 0; n < items.length; n++) {
    const item = items[(first + n) % items.length];
    if (fits(item)) return item;
  }
}

function reserveSpace(rng, core, entry, opening, drop) {
  const blocked = new Set([core, drop.target, ...(opening ? openingWell : [])]);
  const protectedTiles = new Set([entry, drop.approach, ...(opening ? openingBridge : [])]);
  const stairs = [];
  function fits(cells) {
    if (cells.some(i => blocked.has(i) || protectedTiles.has(i))) return false;
    // Keep the remaining interior connected before reserving a tall footprint.
    const queue = [tileAt(1, 1)], seen = new Set(queue);
    for (const i of queue) for (const d of SIDES) {
      const j = adjacent(i, d);
      if (!interior[j] || blocked.has(j) || cells.includes(j) || seen.has(j)) continue;
      queue.push(j); seen.add(j);
    }
    return seen.size + blocked.size + cells.length === (SIZE - 2) ** 2;
  }
  const firstShape = opening ? 1 : Number(rng() < .5);
  for (let n = 0; n < 2; n++) {
    const shape = firstShape ^ n;
    const available = s => !blocked.has(s.start) && !blocked.has(s.end) && fits(s.tiles);
    const stair = opening && n === 0 ? skyStair(openingBridge[1], 1, -1) :
      pick(stairsByShape[shape], rng, available) ?? pick(stairsByShape[1 - shape], rng, available);
    if (!stair || !available(stair)) throw new Error('Castle: unable to reserve a sky stair');
    for (const tile of stair.tiles) blocked.add(tile);
    protectedTiles.add(stair.start); protectedTiles.add(stair.end);
    stairs.push(stair);
  }
  if (!opening) for (const tile of pick(wells, rng, fits) ?? []) blocked.add(tile);
  return { blocked, stairs };
}

export function planCirculation(rng, levels, shaft, gates, dropWord, cy, originColumn) {
  const core = tileAt(shaft.x, shaft.z), entry = adjacent(core, shaft.dir);
  const opening = originColumn && cy === 0;
  const drop = planDrop(core, entry, dropWord, cy, originColumn);
  const { blocked, stairs } = reserveSpace(rng, core, entry, opening, drop);
  const paths = new Map(), flights = new Map();
  const room = i => {
    if (!paths.has(i)) paths.set(i, { ports: 0, extras: 0 });
    return paths.get(i);
  };
  function link(i, j, d, retractable = false) {
    room(i)[retractable ? 'extras' : 'ports'] |= bit(d);
    room(j).ports |= bit(opposite(d));
  }
  function flight(tile, y, dir) {
    flights.set(atLevel(tile, y), { kind: K.stair, dir, ports: bit(opposite(dir)), form: 'flight', weight: 1 });
    flights.set(atLevel(tile, y + 1), { kind: K.landing, dir, ports: bit(dir), weight: 1 });
  }
  let spawn;
  for (const [layer, y] of levels.entries()) {
    const canUse = i => i >= 0 && interior[i % AREA] && !blocked.has(i % AREA);
    const centers = [3, 4, 5].flatMap(z => [3, 4, 5].map(x => atLevel(tileAt(x, z), y)));
    const hub = opening && layer === 0 ? atLevel(openingBridge[0], y) :
      pick(centers, rng, canUse) ?? atLevel(tileAt(1, 1), y);
    room(hub).form = 'court';
    if (layer === 0) spawn = hub;

    function connect(from) {
      if (paths.has(from)) return;
      const queue = [from], fromDir = new Map([[from, -1]]);
      for (const i of queue) {
        if (paths.has(i)) {
          for (let j = i; j !== from; ) {
            const d = fromDir.get(j), prev = adjacent(j, opposite(d));
            link(prev, j, d);
            j = prev;
          }
          return;
        }
        const first = Math.floor(rng() * 4);
        for (let n = 0; n < 4; n++) {
          const d = (first + n) & 3, j = adjacent(i, d);
          if (!canUse(j) || fromDir.has(j)) continue;
          fromDir.set(j, d); queue.push(j);
        }
      }
      throw new Error('Castle: unable to connect a deck');
    }

    if (opening && layer === 0) for (let n = 1; n < openingBridge.length; n++) {
      const j = atLevel(openingBridge[n], y);
      link(atLevel(openingBridge[n - 1], y), j, 0);
      room(j).form = n === openingBridge.length - 1 ? 'gatehouse' : 'bridge';
    }
    const door = atLevel(entry, y);
    connect(door);
    room(door).ports |= bit(opposite(shaft.dir));
    room(door).form ??= 'stair-gate';
    for (const d of SIDES) {
      const gate = gateIndex(gates[d][layer].lane, y, d), next = adjacent(gate, opposite(d));
      connect(next);
      link(gate, next, opposite(d));
      Object.assign(room(gate), { ports: bit(d) | bit(opposite(d)), form: 'bridge' });
    }
    function stairDoor(tile, d) {
      const landing = atLevel(tile, y);
      connect(landing);
      room(landing).ports |= bit(d);
      room(landing).form ??= 'stair-porch';
    }
    if (stairs[layer]) stairDoor(stairs[layer].start, stairs[layer].dir);
    if (stairs[layer - 1]) stairDoor(stairs[layer - 1].end, opposite(stairs[layer - 1].endDir));

    if (layer === drop.launch || (layer === 0 && drop.catches)) {
      const approach = atLevel(drop.approach, y);
      connect(approach);
      if (layer === drop.launch) {
        room(approach).drop = { dir: drop.dir, style: drop.style };
      } else {
        // The receiving platform has a normal route back to the district.
        const target = atLevel(drop.target, y);
        link(approach, target, drop.dir);
        room(target).form = 'catch-court';
      }
    }

    const roots = () => [...paths.keys()].filter(i => coordinates[i].y === y && canUse(i));
    function detour() {
      let best, score = 0;
      for (const from of roots()) {
        const queue = [from], distances = new Map([[from, 0]]);
        for (const i of queue) for (const d of SIDES) {
          const j = adjacent(i, d);
          if (!(room(i).ports & bit(d)) || !paths.has(j) || distances.has(j)) continue;
          queue.push(j); distances.set(j, distances.get(i) + 1);
        }
        function tryLink(next, d, end, turn) {
          const length = end === undefined ? 1 : 2;
          const old = distances.get(end ?? next) ?? 0;
          if (old < length + 2) return;
          const value = Math.min(12, old) - length * .5 + rng();
          if (value > score) { score = value; best = { from, next, d, end, turn }; }
        }
        for (const d of SIDES) {
          const j = adjacent(from, d);
          if (!canUse(j)) continue;
          if (paths.has(j)) tryLink(j, d);
          else for (const turn of SIDES) tryLink(j, d, adjacent(j, turn), turn);
        }
      }
      if (!best) return false;
      const { from, next, d, end, turn } = best;
      link(from, next, d);
      if (end !== undefined) {
        link(next, end, turn);
        room(next).form = 'bridge';
      }
      return true;
    }

    // Close at least one circuit even when the seeded network has no short cut.
    if (!detour()) {
      let i = index(1, y, 1);
      connect(i);
      for (const d of [1, 2, 3, 0]) for (let n = 0; n < SIZE - 3; n++) {
        const j = adjacent(i, d);
        link(i, j, d);
        room(j).form ??= 'bridge';
        i = j;
      }
    }
    detour();

    // Optional side galleries can retract, but never take a connection with them.
    const branches = roots();
    for (let n = 0; n < 4 && branches.length; n++) {
      let i = branches.splice(Math.floor(rng() * branches.length), 1)[0];
      for (let len = 1 + Math.floor(rng() * 2); len > 0; len--) {
        const d = pick(SIDES, rng, d => {
          const j = adjacent(i, d);
          return canUse(j) && !paths.has(j);
        });
        if (d === undefined) break;
        const j = adjacent(i, d);
        link(i, j, d, true);
        room(j).optional = true;
        i = j;
      }
    }
  }

  for (const [layer, s] of stairs.entries()) {
    const y = levels[layer];
    flight(s.first, y, s.dir);
    flight(s.second, y + 1, s.endDir);
    if (s.middle >= 0) Object.assign(room(atLevel(s.middle, y + 1)), {
      ports: bit(opposite(s.dir)) | bit(s.endDir), form: 'stair-porch',
    });
  }
  return { paths, flights, blocked, spawn };
}
