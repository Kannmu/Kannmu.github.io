import { FACE, SIDE, WALK, HALL, TIMBER, ATRIUM, horizontal, states, labels, byWord, hash, fieldAt } from './sdf-lattice.js';
import { collapse } from './sdf-collapse.js';
import { planWalkable, stairPairs } from './sdf-world-routes.js';

const offset = (p, d) => p.map((v, axis) => v + d[axis]);
const uint32Range = 0x100000000;
const anySocket = -1;

function grid(height) {
  const size = [SIDE, height, SIDE];
  const steps = [1, SIDE, SIDE * height];
  const cells = [];
  for (let z = 0; z < SIDE; z++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < SIDE; x++) cells.push([x, y, z]);
    }
  }
  const edges = cells.map(p => FACE.map((d, f) => {
    const axis = f >> 1;
    const next = p[axis] + d[axis];
    return next >= 0 && next < size[axis];
  }));
  const links = edges.map((row, i) => row.flatMap((inside, f) => {
    const axis = f >> 1;
    return inside ? [[f, i + FACE[f][axis] * steps[axis], f ^ 1]] : [];
  }));
  return { cells, edges, links };
}

const chunk = grid(SIDE);
const footprint = grid(1);
const chunkStairs = [...stairPairs(chunk)];
const columnIndex = ([x, , z]) => x + SIDE * z;
const interfaceWells = chunkStairs.flatMap(({ lower, lowLanding, f, foot }) =>
  chunk.cells[lower][1] === 0 && horizontal.every(g => chunk.edges[lower][g]) ?
    [[columnIndex(chunk.cells[lower]), columnIndex(chunk.cells[lowLanding]), f, labels[foot][2]]] : []);
const allStates = states.map((_, i) => i);
const pillar = states.findIndex(state => state.family === 'pillar');
const pillarDomain = allStates.filter(i => labels[i][2] === TIMBER);
const floorDomain = allStates.filter(i => labels[i][2] !== TIMBER);
const pillarHasWalk = pillarDomain.some(i => horizontal.some(f => labels[i][f] === WALK));
const columnDomain = allStates.filter(i => i === 0 || i === pillar || states[i].family === 'bridge');
const degrees = labels.map(ports => ports.filter(Boolean).length);
const domainCache = new Map();

function domainFor(sockets, pool = allStates) {
  const kind = pool === allStates ? 'all' : pool === pillarDomain ? 'pillar' : 'floor';
  const key = `${kind}:${sockets.join(',')}`;
  let domain = domainCache.get(key);
  if (!domain) {
    domain = pool.filter(s => sockets.every((v, f) => v === anySocket || v === labels[s][f]));
    domainCache.set(key, domain);
  }
  return domain;
}

function replay(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / uint32Range;
  };
}

function smooth(low, high, value) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

const worldCaches = new WeakMap();
function worldCache(w, seed) {
  let cache = worldCaches.get(w);
  if (cache?.seed !== seed) {
    cache = { seed, columns: new Map(), seams: new Map() };
    worldCaches.set(w, cache);
  }
  return cache;
}

function memoizePage(cache, key, solve) {
  if (cache.has(key)) return cache.get(key);
  const result = solve();
  if (cache.size >= 128) cache.delete(cache.keys().next().value);
  cache.set(key, result);
  return result;
}

function columnFootprint(field, seed, cache, bx, bz, counts) {
  // The catalogue has no TIMBER caps, so a pillar must extend through every
  // page above and below it. Resolve these shared sockets on a horizontal WFC
  // graph. Bridge masks give the graph real WALK constraints between columns.
  return memoizePage(cache, `${bx},${bz}`, () => {
    const densities = footprint.cells.map(([x, , z]) => field([bx * SIDE + x, 0, bz * SIDE + z]).density);
    return observedCollapse({
      domains: densities.map(() => columnDomain), links: footprint.links, labels,
      random: replay(hash(bx, 0, bz, seed ^ 0x3e87b24b)),
      weight(i, s) {
        if (s === pillar) return .037 + .26 * smooth(-.15, .45, densities[i]);
        if (!s) return .85;
        return [0, .27, .24, .16, .09][degrees[s]];
      },
    }, counts);
  });
}

function cellWeights(field, position) {
  const { density } = field(position);
  const open = [], hall = [], bracket = [];
  for (const f of horizontal) {
    const edge = Math.min(density, field(offset(position, FACE[f])).density);
    open[f] = .28 + 2.65 * smooth(-.12, .26, edge);
    hall[f] = .16 + 1.45 * smooth(.17, .58, edge);
    bracket[f] = .025 + .50 * smooth(.04, .48, edge);
  }
  const stair = f => {
    const edge = Math.min(density, field(offset(position, FACE[f])).density);
    return .03 + 4.8 * smooth(-.10, .24, edge);
  };
  return {
    open, hall, bracket,
    void: 7 * Math.exp(-24 * density),
    bridge: 1.4 - .75 * smooth(.02, .49, density),
    gallery: .50 + 1.25 * smooth(.03, .51, density),
    hallWeight: .45 + 1.10 * smooth(.21, .55, density),
    generic: .55 + 1.1 * smooth(.02, .51, density),
    foot: stair(2), head: stair(3),
  };
}

function stateWeight(preference, s) {
  const { family, ports } = states[s];
  if (!s) return preference.void;
  if (s === pillar) return 1;
  if (ports[2] === TIMBER) {
    let value = 1;
    for (const f of horizontal) if (ports[f]) {
      value *= preference.bracket[f];
      if (ports[f] === HALL) value *= preference.hall[f];
    }
    return value;
  }
  const familyWeight = ports[2] === ATRIUM || ports[3] === ATRIUM ? preference.hallWeight * .48 : {
    bridge: preference.bridge,
    gallery: preference.gallery,
    hall: preference.hallWeight,
    'stair-foot': preference.foot,
    'stair-head': preference.head,
  }[family] ?? preference.generic;
  let value = (.23 + .48 * degrees[s]) * familyWeight;
  for (const f of horizontal) {
    if (ports[f]) value *= preference.open[f];
    if (ports[f] === HALL) value *= preference.hall[f];
  }
  return value;
}

function pageProblem(layout, origin, field, horizontalSocket, verticalSocket, columns) {
  const positions = layout.cells.map(p => offset(p, origin));
  const preferences = positions.map(p => cellWeights(field, p));
  // TIMBER has no cap, so the column footprint fixes its occupancy on all
  // levels. Its horizontal openings still participate in the page WFC.
  const domains = positions.map((p, i) => domainFor(layout.edges[i].map((inside, f) => {
    if (inside) return anySocket;
    return f === 2 || f === 3 ? verticalSocket(p, f) : horizontalSocket(p, f);
  }), columns[columnIndex(layout.cells[i])] === pillar ? pillarDomain : floorDomain));
  return { positions, domains, links: layout.links, labels, weight: (i, s) => stateWeight(preferences[i], s) };
}

const lampChance = {
  hall: .54,
  gallery: .25,
  bridge: .14,
};

function packCell(s, position, field, seed) {
  if (!s) return 0;
  const state = states[s];
  const solid = smooth(-.12, .50, field(position).density);
  const chance = (lampChance[state.family] ?? 0) * (.58 + .65 * solid);
  const draw = hash(...position, seed ^ 0x61d9e4b7) / uint32Range;
  const strength = hash(...position, seed ^ 0x9b4e3c11) / uint32Range;
  const light = draw < chance ? 48 + Math.floor(208 * strength * (.55 + .45 * solid)) : 0;
  const variation = hash(...position, seed + 89) & 8191;
  return (state.word | (light << 11) | (variation << 19)) >>> 0;
}

function packPage(picks, positions, field, seed) {
  return Uint32Array.from(picks, (s, i) => packCell(s, positions[i], field, seed));
}

const passCounts = () => ({ solves: 0, decisions: 0, backtracks: 0, contradictions: 0 });

export function createSolveObservation() {
  return {
    wfc: { columns: passCounts(), initial: passCounts(), routed: passCounts() },
    borderSockets: null,
    route: { editedCells: 0, editedSockets: 0 },
    routeEdits: null,
  };
}

function observedCollapse(problem, counts) {
  if (counts) counts.solves++;
  return collapse(problem, counts);
}

// Supply fresh observation storage to collect diagnostics without changing the chunk.
export function solveChunk(seed, w, bx, by, bz, borders = [], observation) {
  const origin = [bx * SIDE, by * SIDE, bz * SIDE];
  const cache = worldCache(w, seed);
  const samples = new Map();
  function field(position) {
    const key = position.join(',');
    let sample = samples.get(key);
    if (!sample) {
      sample = fieldAt(w, ...position);
      samples.set(key, sample);
    }
    return sample;
  }

  const columnCounts = observation?.wfc.columns;
  const columns = columnFootprint(field, seed, cache.columns, bx, bz, columnCounts);
  function hasPillar([x, , z]) {
    const cx = Math.floor(x / SIDE), cz = Math.floor(z / SIDE);
    const footprint = cx === bx && cz === bz ? columns : columnFootprint(field, seed, cache.columns, cx, cz, columnCounts);
    return footprint[x - cx * SIDE + SIDE * (z - cz * SIDE)] === pillar;
  }

  function horizontalSocket(p, f) {
    const other = offset(p, FACE[f]);
    const density = Math.min(field(p).density, field(other).density);
    // Either side uses the lower endpoint and the same axis-specific salt.
    const start = f & 1 ? other : p;
    const salt = f < 2 ? 0x5418ae51 : 0x7b9335e7;
    const draw = hash(...start, seed ^ salt) / uint32Range;
    if (hasPillar(p) || hasPillar(other)) {
      return pillarHasWalk && draw < .27 * smooth(.12, .48, density) ? WALK : 0;
    }
    if (draw >= smooth(.015, .29, density)) return 0;
    const hallDraw = hash(...start, seed ^ salt ^ 0x4c33907b) / uint32Range;
    return hallDraw < .56 * smooth(.18, .51, density) ? HALL : WALK;
  }

  function verticalInterface(pageY) {
    return memoizePage(cache.seams, `${bx},${pageY},${bz}`, () => {
      const sockets = Uint8Array.from(columns, s => s === pillar ? TIMBER : 0);
      const y = pageY * SIDE - 1;
      const density = footprint.cells.map(([x, , z]) => {
        const cellX = origin[0] + x, cellZ = origin[2] + z;
        return Math.min(field([cellX, y, cellZ]).density, field([cellX, y + 1, cellZ]).density);
      });
      // Each side reconstructs the stair orientation from one shared label.
      // The well is inside the page, and its landing cannot overlap TIMBER.
      let best = -1, socket = 0, highest = -Infinity;
      for (const [well, landing, f, label] of interfaceWells) {
        if (sockets[well] || sockets[landing]) continue;
        const mass = Math.min(density[well], density[landing]);
        if (mass < .04) continue;
        const [x, , z] = footprint.cells[well];
        const draw = hash(origin[0] + x, y, origin[2] + z, seed ^ Math.imul(f + 1, 0x31a50be7)) / uint32Range;
        const score = mass + .22 * draw;
        if (score > highest) { highest = score; best = well; socket = label; }
      }
      if (best >= 0) sockets[best] = socket;
      return sockets;
    });
  }

  const bottom = verticalInterface(by), top = verticalInterface(by + 1);
  const problem = pageProblem(chunk, origin, field, horizontalSocket, ([x, , z], f) =>
    (f === 2 ? top : bottom)[x - origin[0] + SIDE * (z - origin[2])], columns);
  const locks = new Uint8Array(problem.domains.length);
  // Record exactly the labels the solver consumes, in dispatch order. Zero is
  // a closed socket, so absence is represented by no input row, not label 0.
  const inputSockets = observation && borders.length ? new Uint8Array(borders.length) : null;
  if (observation) observation.borderSockets = inputSockets;
  let borderIndex = 0;
  for (const [i, face, oppositeWord] of borders) {
    const socket = byWord.get(oppositeWord & 255).ports[face ^ 1];
    if (inputSockets) inputSockets[borderIndex++] = socket;
    problem.domains[i] = problem.domains[i].filter(s => labels[s][face] === socket);
    locks[i] |= 1 << face;
  }

  const picks = observedCollapse({ ...problem, random: replay(hash(bx, by, bz, seed)) }, observation?.wfc.initial);
  if (!picks) throw Error(`Incompatible sockets at page ${bx},${by},${bz}`);
  const density = problem.positions.map(p => field(p).density);
  const ports = planWalkable(chunk, chunkStairs, picks, density, locks);
  if (ports.every((row, i) => row === labels[picks[i]])) return packPage(picks, problem.positions, field, seed);

  // Re-run the socket solver with the proposed routes as constraints. Untouched
  // cells keep their picks, while edited cells draw from their original domain.
  const edits = observation ? [] : null;
  const domains = ports.map((row, i) => {
    const before = labels[picks[i]];
    if (row === before) return [picks[i]];
    if (edits) {
      let changed = 0;
      for (let f = 0; f < 6; f++) if (row[f] !== before[f]) changed++;
      if (changed) {
        observation.route.editedSockets += changed;
        edits.push(i, packCell(picks[i], problem.positions[i], field, seed));
      }
    }
    return domainFor(row).filter(s => problem.domains[i].includes(s));
  });
  if (edits?.length) {
    observation.route.editedCells = edits.length / 2;
    observation.routeEdits = Uint32Array.from(edits);
  }
  const routed = observedCollapse({ ...problem, domains, random: replay(hash(bx, by, bz, seed ^ 0xc98d78a1)) },
    observation?.wfc.routed);
  if (!routed) throw Error(`Incompatible route sockets at page ${bx},${by},${bz}`);
  return packPage(routed, problem.positions, field, seed);
}
