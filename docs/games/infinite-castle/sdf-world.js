import {
  FACE, SIDE, CLOSED, OPEN_WALK, COVERED_WALK, HALL, TIMBER, ATRIUM, FLOOR_JOIN, SHAFT,
  horizontal, states, labels, stateOf, hash, fieldAt, isWalkPort, socketKind,
} from './sdf-lattice.js';
import { collapse } from './sdf-collapse.js';

const SIDE2 = SIDE * SIDE, COUNT = SIDE2 * SIDE, UINT32 = 0x100000000;
const bits = label => 1 << label;
const horizMask = bits(CLOSED) | bits(OPEN_WALK) | bits(COVERED_WALK) | bits(HALL);
const coords = i => [i % SIDE, Math.floor(i / SIDE) % SIDE, Math.floor(i / SIDE2)];
const stride = [1, SIDE, SIDE2];
const cells = Array.from({ length: COUNT }, (_, i) => coords(i));
const pageLinks = cells.map((p, i) => FACE.flatMap((d, f) => {
  const axis = f >> 1, step = d[axis], next = p[axis] + step;
  return next >= 0 && next < SIDE ? [[f, i + step * stride[axis], f ^ 1]] : [];
}));
const borderFaces = pageLinks.map(row => FACE.flatMap((_, f) => row.some(e => e[0] === f) ? [] : [f]));
const approaches = states.filter(s => s.family === 'stair-foot').map(s => [s.ports[2], s.ports.indexOf(OPEN_WALK)]);
const degreeWeights = [.88, .092, 1.75, 4.1, 6.7];
const degrees = labels.map(ports => degreeWeights[ports.filter(isWalkPort).length]);
const verticalDomains = new Map(), domainsByMask = new Map();
const domainLimit = 1024;

function domainFor(masks) {
  const key = masks.join(',');
  let domain = domainsByMask.get(key);
  if (domain) return domain;
  const verticalKey = (masks[2] << 11) | masks[3];
  let pool = verticalDomains.get(verticalKey);
  if (!pool) {
    pool = labels.flatMap((row, i) => (masks[2] & bits(row[2])) && (masks[3] & bits(row[3])) ? [i] : []);
    verticalDomains.set(verticalKey, pool);
  }
  domain = pool.filter(i => horizontal.every(f => masks[f] & bits(labels[i][f])));
  if (domainsByMask.size >= domainLimit) domainsByMask.delete(domainsByMask.keys().next().value);
  domainsByMask.set(key, domain);
  return domain;
}

function smooth(low, high, value) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function replay(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / UINT32;
}

function fieldCache(w, [ox, oy, oz]) {
  const side = SIDE + 2, samples = new Array(side ** 3);
  return (x, y, z) => {
    const i = x - ox + 1 + side * (y - oy + 1 + side * (z - oz + 1));
    return samples[i] ??= fieldAt(w, x, y, z);
  };
}

const verticalTypes = [CLOSED, TIMBER, ATRIUM, FLOOR_JOIN, ...approaches.map(([label]) => label)];
const vertMask = verticalTypes.reduce((mask, label) => mask | bits(label), 0);
const priority = { [SHAFT]: 900, [ATRIUM]: 46, [FLOOR_JOIN]: 6, [TIMBER]: 2.8 };

function horizontalSocket(seed, field, p, f) {
  const [dx, , dz] = FACE[f];
  const [x, y, z] = p, qx = x + dx, qz = z + dz;
  const across = (f < 2 ? z : x) & (SIDE - 1);
  if (across === 0 || across === SIDE - 1) return CLOSED;
  const a = field(x, y, z), b = field(qx, y, qz), mass = Math.min(a.density, b.density);
  const lo = [Math.min(x, qx), y, Math.min(z, qz)], salt = f < 2 ? 0x5418ae51 : 0x7b9335e7;
  if (hash(...lo, seed ^ salt) / UINT32 >= .73 * smooth(-.06, .40, mass)) return CLOSED;
  const draw = hash(...lo, seed ^ salt ^ 0x1042eab3) / UINT32;
  if (draw < .45 * smooth(.09, .55, mass)) return HALL;
  const style = (a.style + b.style) * .5;
  return draw > .72 - .15 * style ? COVERED_WALK : OPEN_WALK;
}

function verticalFace(seed, field, bx, bz, edgeY) {
  const boundary = (edgeY & (SIDE - 1)) === 0;
  const masks = new Uint16Array(SIDE2).fill(boundary ? bits(CLOSED) : vertMask);
  const favored = new Int8Array(SIDE2);
  const masses = new Float64Array(SIDE2);
  const at = (x, z) => x + z * SIDE;
  const inside = (x, z) => x > 0 && x < SIDE - 1 && z > 0 && z < SIDE - 1;
  const baseX = bx * SIDE, baseZ = bz * SIDE;
  const candidates = [];
  for (let z = 0; z < SIDE; z++) for (let x = 0; x < SIDE; x++) {
    masses[at(x, z)] = Math.min(field(baseX + x, edgeY - 1, baseZ + z).density, field(baseX + x, edgeY, baseZ + z).density);
  }
  for (let z = 1; z < SIDE - 1; z++) for (let x = 1; x < SIDE - 1; x++) {
    const i = at(x, z), wx = baseX + x, wz = baseZ + z;
    function add(label, footprint, low, high, chance, salt, slowY = edgeY) {
      const mass = Math.min(...footprint.map(j => masses[j]));
      const draw = hash(wx, slowY, wz, seed ^ salt) / UINT32;
      if (draw < chance * smooth(low, high, mass)) {
        const rank = hash(wx, edgeY, wz, seed ^ salt ^ 0x4ca80217) / UINT32;
        candidates.push({ i, label, footprint, score: rank + .25 * mass });
      }
    }
    const hallY = Math.floor(edgeY / 3);
    for (const f of [0, 4]) {
      const [dx, , dz] = FACE[f];
      if (!inside(x + dx, z + dz) || !inside(x - dx, z - dz)) continue;
      const footprint = [i, at(x + dx, z + dz), at(x - dx, z - dz)];
      add(ATRIUM, footprint, .04, .36, .14, 0x7d596a3b ^ f, hallY);
      add(FLOOR_JOIN, footprint, .10, .45, .19, 0x2a88f491 ^ f, hallY);
    }
    for (const [label, f] of approaches) {
      const [dx, , dz] = FACE[f];
      if (inside(x + dx, z + dz)) add(label, [i, at(x + dx, z + dz)],
        .015, .40, .095, Math.imul(f + 1, 0x049c455d));
    }
    add(TIMBER, [i], -.22, .45, .16, 0x311a5fa3, Math.floor(edgeY / 4));
  }
  // Pin only interfaces shared by chunks. Disjoint footprints prove the
  // selected ports have simultaneous witnesses: stairs get their approach,
  // wide wells get two hall shoulders, and columns can simply terminate.
  const occupied = new Uint8Array(SIDE2);
  candidates.sort((a, b) => b.score - a.score);
  for (const { i, label, footprint } of candidates) {
    if (favored[i] || (boundary && footprint.some(j => occupied[j]))) continue;
    favored[i] = label;
    if (!boundary) continue;
    masks[i] = bits(label);
    for (const j of footprint) occupied[j] = 1;
  }
  return { masks, favored };
}

function cellWeights(field, [x, y, z]) {
  const { density, style, court } = field(x, y, z);
  const kind = court?.kind ?? 0, axis = court?.axis ?? 0, across = court?.across ?? 99, along = court?.along ?? 99;
  const open = [], halls = [], cover = [];
  for (const f of horizontal) {
    const [dx, , dz] = FACE[f], edge = Math.min(density, field(x + dx, y, z + dz).density);
    open[f] = .07 + 2.85 * smooth(-.11, .33, edge);
    halls[f] = .12 + 1.65 * smooth(.08, .55, edge);
    cover[f] = .45 + .62 * smooth(-.35, .50, style);
    if (kind === 1) { open[f] *= .035; halls[f] *= .04; }
    if (kind === 2 && f === (axis ? 0 : 4)) { open[f] *= 5; halls[f] *= 4; }
    if (kind === 3 && f === (axis ? 4 : 0)) { cover[f] *= 4; }
    if (kind === 4) {
      const alongFace = axis ? [0, 2].includes(f) : [4, 2].includes(f);
      if (alongFace) open[f] *= 3;
      else open[f] *= .22;
    }
  }
  return {
    open, halls, cover,
    void: 3.8 * Math.exp(-19 * density),
    bridge: .84 * (kind === 2 && Math.abs(across) <= 1 ? 7 : 1),
    porch: (.44 + .55 * smooth(-.08, .31, density)) * (kind === 3 ? 3.4 : 1),
    gallery: (.53 + .77 * smooth(.03, .5, density)) * (kind === 1 ? 2.6 : 1),
    hall: (.30 + 1.4 * smooth(.16, .55, density)) * (kind === 1 ? .12 : 1),
    'stair-foot': kind === 4 && (court.rise === 0) ? 4.5 : .40,
    'stair-head': kind === 4 && (court.rise === 1) ? 4.5 : .40,
  };
}

function stateWeight(preference, s) {
  if (!s) return preference.void;
  const { family, ports } = states[s];
  const weight = preference[family] ?? 1;
  let value = degrees[s] * weight;
  const up = ports[2], down = ports[3];
  const uWeight = up === SHAFT ? preference.stairs?.[s]?.up ?? 1 : 1;
  const dWeight = down === SHAFT ? preference.stairs?.[s]?.down ?? 1 : 1;
  if (up !== CLOSED) value *= up === preference.up ? priority[socketKind(up)] * uWeight : .014;
  if (down !== CLOSED) value *= down === preference.down ? priority[socketKind(down)] * dWeight : .014;
  for (const f of horizontal) {
    const label = ports[f];
    if (label === CLOSED) continue;
    value *= preference.open[f];
    if (label === HALL) value *= preference.halls[f];
    if (label === COVERED_WALK) value *= preference.cover[f];
  }
  return value;
}

const lampChance = { hall: .54, gallery: .35, porch: .24, bridge: .14 };
function packCell(s, position, field, seed) {
  if (!s) return 0;
  const state = states[s];
  const solid = smooth(-.12, .50, field(...position).density);
  const chance = (lampChance[state.family] ?? 0) * (.58 + .65 * solid);
  const draw = hash(...position, seed ^ 0x61d9e4b7) / UINT32;
  const strength = hash(...position, seed ^ 0x9b4e3c11) / UINT32;
  const light = draw < chance ? 48 + Math.floor(208 * strength * (.55 + .45 * solid)) : 0;
  const variation = hash(...position, seed + 89) & 8191;
  return (state.word | (light << 11) | (variation << 19)) >>> 0;
}

export function createSolveObservation() {
  return {
    wfc: { topology: { solves: 0, decisions: 0, backtracks: 0, contradictions: 0 } },
    borderSockets: null,
    expectedSockets: null,
  };
}

// Resident border words are assertions, never another source of constraints.
export function solveChunk(seed, w, bx, by, bz, borders = [], observation) {
    const origin = [bx * SIDE, by * SIDE, bz * SIDE], field = fieldCache(w, origin);
  const positions = cells.map(p => p.map((v, axis) => v + origin[axis]));
  const vertical = Array.from({ length: SIDE + 1 }, (_, y) => verticalFace(seed, field, bx, bz, origin[1] + y));
  const expected = observation ? new Uint8Array(COUNT * FACE.length).fill(255) : null;
  const masks = cells.map(([x, y, z], i) => {
    const j = x + z * SIDE, row = [horizMask,horizMask,vertical[y + 1].masks[j],vertical[y].masks[j],horizMask,horizMask];
    for (const f of borderFaces[i]) {
      if (f !== 2 && f !== 3) row[f] = bits(horizontalSocket(seed, field, positions[i], f));
      if (expected) expected[i * FACE.length + f] = Math.log2(row[f]);
    }
    return row;
  });
  if (observation) {
    observation.expectedSockets = expected;
    observation.borderSockets = borders.length ? new Uint8Array(borders.length) : null;
  }
  for (let n = 0; n < borders.length; n++) {
    const [i, f, word] = borders[n], socket = stateOf(word)?.ports[f ^ 1];
    if (!borderFaces[i]?.includes(f) || socket === undefined || masks[i][f] !== bits(socket)) {
      throw Error(`Incompatible observed socket at page ${bx},${by},${bz}, cell ${i}, face ${f}`);
    }
    if (observation) observation.borderSockets[n] = socket;
  }
  const preferences = positions.map((p, i) => {
    const [x, y, z] = cells[i], j = x + z * SIDE;
    return { ...cellWeights(field, p), up: vertical[y + 1].favored[j], down: vertical[y].favored[j] };
  });
  const domains = masks.map(domainFor);
  const counts = observation?.wfc.topology;
  if (counts) counts.solves++;
  const picks = collapse({ domains, links: pageLinks, labels, random: replay(hash(bx, by, bz, seed)),
    weight: (i, s) => stateWeight(preferences[i], s) }, counts);
  if (!picks) throw Error(`Incompatible sockets at page ${bx},${by},${bz}`);
  return Uint32Array.from(picks, (s, i) => packCell(s, positions[i], field, seed));
}
