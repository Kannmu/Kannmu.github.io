import { SIZE, MIN_Y, MAX_Y, VOLUME, K, adjacent, bit, coordinates, edgeSockets, hashAt,
  index, isWalkable, opposite } from './world-grid.js';
import { ARCH, CANOPIES, DECKS, VAULTS } from './world-grammar.js';
import { foldRoutes, interior, offerCrosslinks } from './world-folds.js';

const LAST = SIZE - 1;
export const CORE_DIR = 1;
const CORE = bit(CORE_DIR);
const oppositeCore = bit(opposite(CORE_DIR));
const air = (weight = 1) => ({ kind: K.air, ports: 0, dir: 0, weight });

// Each signed 2x2 group has one core. The first core is always beside the origin.
export function coreAt(seed, cx, cz) {
  const mx = Math.floor(cx / 2), mz = Math.floor(cz / 2);
  const choice = mx === 0 && mz === 0 ? 0 : hashAt(seed, mx, mz, 0x7ffc9709) & 3;
  return cx === 2 * mx + (choice & 1) && cz === 2 * mz + (choice >>> 1);
}

// Every district in the same stratum crosses at the same elevation. Keep the
// routes clear of both vertical faces, and leave one level for a canopy.
export const stratumLevel = (seed, cy) => cy === 0 ? 0 : hashAt(seed, cy, 0, 0x77290cab) % 3;

// Face coordinates are in world axis order, not clockwise tile order. An up
// face and its neighbor's down face thus name the same core footprint.
export function stratumSockets(seed, cx, cz, cy, dir) {
  if (dir >= 4) return coreAt(seed, cx, cz) ? [{ x: 0, z: 0, kind: K.core, dir: CORE_DIR }] : [];
  if (cy === 0) return edgeSockets(seed, cx, cz, dir).map(({ lane, y }) => ({ lane, y,
    kind: y === 0 ? K.street : y < 0 ? K.gallery : K.terrace }));
  const axisX = (dir & 1) !== 0;
  const plane = axisX ? cx + Number(dir === 1) : cz + Number(dir === 2);
  const band = hashAt(seed, cy, 0, 0x5dba9131);
  const word = hashAt(band, plane, axisX ? cz : cx, axisX ? 0x339af801 : 0x78623b95);
  const lane = 2 + word % (SIZE - 4);
  const lanes = [lane];
  if (((word >>> 12) & 3) === 0) {
    const other = [];
    for (let i = 1; i < LAST; i++) if (Math.abs(lane - i) >= 3) other.push(i);
    lanes.push(other[(word >>> 18) % other.length]);
  }
  return lanes.sort((a, b) => a - b).map(lane => ({ lane, y: stratumLevel(seed, cy), kind: cy < 0 ? K.gallery : K.deck,
    ...(cy < 0 ? { profile: ARCH } : {}) }));
}

const gateIndex = (lane, y, d) => index(d === 1 ? LAST : d === 3 ? 0 : lane, y,
  d === 0 ? 0 : d === 2 ? LAST : lane);

export function stratumBoundary(seed, cx, cz, cy) {
  const sockets = new Map();
  for (let d = 0; d < 6; d++) for (const socket of stratumSockets(seed, cx, cz, cy, d)) {
    const i = d < 4 ? gateIndex(socket.lane, socket.y, d) : index(socket.x, d === 4 ? MAX_Y : MIN_Y, socket.z);
    sockets.set(i * 6 + d, socket);
  }
  return (i, d) => sockets.get(i * 6 + d);
}

function coreModule(door = false) {
  return { kind: K.core, ports: door ? CORE : 0, dir: CORE_DIR, weight: 1,
    ...(door ? { typed: CORE, frontage: ARCH } : {}) };
}

export function upperCornerOccupied(slots) {
  for (let y = MIN_Y; y <= MAX_Y; y++) if (y !== 0) {
    const { kind, ports } = slots[index(0, y, 0)];
    if (kind !== K.air || ports) return true;
  }
  return false;
}

// Preserve the grade solve, including its RNG order. The core is a fixed
// assembly: move a corner turn around the 2x2 block and leave one east door.
export function gradeCore(modules) {
  const corner = index(0, 0, 0), east = index(1, 0, 0), south = index(0, 0, 1), inner = index(1, 0, 1);
  const old = modules[corner], connectedSouth = old.ports & bit(2), connectedEast = old.ports & CORE;
  if (!isWalkable(modules[east].kind) || !isWalkable(modules[south].kind) || !isWalkable(modules[inner].kind)) {
    throw new Error('Strata plan: grade core has no clear approach');
  }
  if (connectedSouth) modules[south] = { ...modules[south], ports: modules[south].ports & ~bit(0) };
  if (connectedSouth && connectedEast) {
    modules[south] = { ...modules[south], ports: modules[south].ports | CORE };
    modules[east] = { ...modules[east], ports: modules[east].ports | bit(2) };
    modules[inner] = { ...modules[inner], ports: modules[inner].ports | oppositeCore | bit(0) };
  }
  modules[east] = { ...modules[east], ports: modules[east].ports | oppositeCore,
    typed: (modules[east].typed ?? 0) | oppositeCore, frontage: ARCH };
  for (let y = MIN_Y; y <= MAX_Y; y++) modules[index(0, y, 0)] = coreModule(y === 0);
  return modules;
}

export function planStratum(seed, cx, cz, cy, random) {
  const y = stratumLevel(seed, cy), core = coreAt(seed, cx, cz);
  const kind = cy < 0 ? K.gallery : K.deck;
  const cells = new Map(), gateCells = [], goals = [];
  const sample = n => Math.floor(random() * n);
  const center = index(3 + sample(3), y, 3 + sample(3));
  function tile(i) {
    if (!cells.has(i)) cells.set(i, { kind, dir: 0, ports: 0, extra: 0, optional: false, gate: false, fold: false });
    return cells.get(i);
  }
  function connect(i, j, d, optional = false) {
    const from = tile(i), to = tile(j);
    from[optional ? 'extra' : 'ports'] |= bit(d);
    to.ports |= bit(opposite(d));
  }
  function route(from) {
    const goal = coordinates[center];
    while (from !== center) {
      const { x, z } = coordinates[from];
      const dx = Math.sign(goal.x - x), dz = Math.sign(goal.z - z);
      const d = dx && (!dz || sample(2) === 0) ? (dx > 0 ? 1 : 3) : (dz > 0 ? 2 : 0);
      const next = adjacent(from, d);
      connect(from, next, d);
      from = next;
    }
  }
  tile(center);
  for (let d = 0; d < 4; d++) for (const { lane } of stratumSockets(seed, cx, cz, cy, d)) {
    const gate = gateIndex(lane, y, d), next = adjacent(gate, opposite(d));
    tile(gate).ports |= bit(d);
    tile(gate).gate = true;
    connect(gate, next, opposite(d));
    goals.push(next);
  }
  if (core) {
    const entrance = index(1, y, 0);
    tile(entrance).ports |= oppositeCore;
    const next = adjacent(entrance, 2);
    connect(entrance, next, 2);
    goals.push(next);
  }
  for (const goal of goals) route(goal);

  const roots = [...cells.keys()].filter(interior);
  const reserved = foldRoutes(cells, tile, random);
  offerCrosslinks(roots, cells, random);
  // Rooted arms may grow or retract without orphaning walkable positions.
  for (let branch = 0; roots.length && branch < 4; branch++) {
    let next = roots.splice(sample(roots.length), 1)[0];
    for (let length = 2 + sample(3); length--; ) {
      const start = sample(4);
      let placed = false;
      for (let n = 0; n < 4; n++) {
        const d = (start + n) & 3, child = adjacent(next, d);
        if (!interior(child) || cells.has(child) || reserved.has(child)) continue;
        connect(next, child, d, true);
        tile(child).optional = true;
        next = child;
        placed = true;
        break;
      }
      if (!placed) break;
    }
  }

  const options = Array.from({ length: VOLUME }, () => [air()]);
  const entry = core ? index(1, y, 0) : -1;
  for (const [i, { kind: model, dir, ports, extra, optional, gate, fold }] of cells) {
    const forms = model === K.deck ? DECKS : model === K.gallery ? VAULTS :
      [[model === K.stair ? 'flight' : undefined, 2.8]];
    const domain = optional ? [air(fold ? .72 : 1.55)] : [];
    for (let flags = 0; ; flags = (flags - extra) & extra) {
      const mask = ports | flags;
      for (const [form, weight] of forms) {
        const type = model === K.gallery && form === 'chamber' && !gate ? K.room : model;
        const module = { kind: type, ports: mask, dir, weight };
        if (form) module.form = form;
        // All underground sockets share the same aperture, including stairs.
        const typed = cy < 0 ? mask : i === entry ? oppositeCore : 0;
        if (typed) { module.typed = typed; module.frontage = ARCH; }
        domain.push(module);
      }
      if (flags === extra) break;
    }
    options[i] = domain;
    if (model === K.deck && !gate && !cells.has(adjacent(i, 4)) && (i === center || sample(5) === 0)) {
      options[adjacent(i, 4)] = [air(i === center ? .14 : .89),
        ...CANOPIES.map(([form, weight]) => ({ kind: K.canopy, ports: 0, dir: 0, form, weight }))];
    }
  }
  if (core) for (let h = MIN_Y; h <= MAX_Y; h++) options[index(0, h, 0)] = [coreModule(h === y)];
  return { options, spawn: center, center, focus: center, landmark: -1, landmarkId: null,
    gateCells, skeleton: cy < 0 ? 'undercroft' : 'skyways', relief: 0 };
}
