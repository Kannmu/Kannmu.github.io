import { FACE, SIDE, WALK, HALL, TIMBER, horizontal, states, labels, byWord, hash, fieldAt } from './sdf-lattice.js';
import { collapse } from './sdf-collapse.js';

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
const seam = grid(2);
const footprint = grid(1);
const allStates = states.map((_, i) => i);
const pillar = states.findIndex(state => state.family === 'pillar');
const columnDomain = allStates.filter(i => i === 0 || i === pillar || states[i].family === 'bridge');
const degrees = labels.map(ports => ports.filter(Boolean).length);
const domainCache = new Map();

function domainFor(sockets) {
  const key = sockets.join(',');
  let domain = domainCache.get(key);
  if (!domain) {
    domain = allStates.filter(s => sockets.every((v, f) => v === anySocket || v === labels[s][f]));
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

function columnFootprint(field, seed, cache, bx, bz) {
  // The catalogue has no TIMBER caps, so a pillar must extend through every
  // page above and below it. Resolve these shared sockets on a horizontal WFC
  // graph. Bridge masks give the graph real WALK constraints between columns.
  return memoizePage(cache, `${bx},${bz}`, () => {
    const densities = footprint.cells.map(([x, , z]) => field([bx * SIDE + x, 0, bz * SIDE + z]).density);
    return collapse({
      domains: densities.map(() => columnDomain), links: footprint.links, labels,
      random: replay(hash(bx, 0, bz, seed ^ 0x3e87b24b)),
      weight(i, s) {
        if (s === pillar) return .037 + .26 * smooth(-.15, .45, densities[i]);
        if (!s) return .85;
        return [0, .27, .24, .16, .09][degrees[s]];
      },
    });
  });
}

function cellWeights(field, position) {
  const { density } = field(position);
  const open = [], hall = [];
  for (const f of horizontal) {
    const edge = Math.min(density, field(offset(position, FACE[f])).density);
    open[f] = .28 + 2.65 * smooth(-.12, .26, edge);
    hall[f] = .16 + 1.45 * smooth(.17, .58, edge);
  }
  const stair = f => {
    const edge = Math.min(density, field(offset(position, FACE[f])).density);
    return .03 + 4.8 * smooth(-.10, .24, edge);
  };
  return {
    open, hall,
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
  const familyWeight = {
    bridge: preference.bridge,
    gallery: preference.gallery,
    hall: preference.hallWeight,
    'stair-foot': preference.foot,
    'stair-head': preference.head,
    'atrium-floor': preference.hallWeight * .48,
    'atrium-ring': preference.hallWeight * .48,
  }[family] ?? preference.generic;
  let value = (.23 + .48 * degrees[s]) * familyWeight;
  for (const f of horizontal) {
    if (ports[f]) value *= preference.open[f];
    if (ports[f] === HALL) value *= preference.hall[f];
  }
  return value;
}

function pageProblem(layout, origin, field, horizontalSocket, verticalSocket) {
  const positions = layout.cells.map(p => offset(p, origin));
  const preferences = positions.map(p => cellWeights(field, p));
  const domains = positions.map((p, i) => domainFor(layout.edges[i].map((inside, f) => {
    if (inside) return anySocket;
    return f === 2 || f === 3 ? verticalSocket(p, f) : horizontalSocket(p, f);
  })));
  return { positions, domains, links: layout.links, labels, weight: (i, s) => stateWeight(preferences[i], s) };
}

const lampChance = {
  hall: .54,
  gallery: .25,
  bridge: .14,
  'stair-foot': 0,
  'stair-head': 0,
  pillar: 0,
  'atrium-floor': 0,
  'atrium-ring': 0,
};

function packPage(picks, positions, field, seed) {
  return Uint32Array.from(picks, (s, i) => {
    if (!s) return 0;
    const position = positions[i];
    const state = states[s];
    const solid = smooth(-.12, .50, field(position).density);
    const chance = (lampChance[state.family] ?? .19) * (.58 + .65 * solid);
    const draw = hash(...position, seed ^ 0x61d9e4b7) / uint32Range;
    const strength = hash(...position, seed ^ 0x9b4e3c11) / uint32Range;
    const light = draw < chance ? 48 + Math.floor(208 * strength * (.55 + .45 * solid)) : 0;
    const variation = hash(...position, seed + 89) & 8191;
    return state.word | (light << 11) | (variation << 19);
  });
}

export function solveChunk(seed, w, bx, by, bz, borders = []) {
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

  function hasPillar([x, , z]) {
    const cx = Math.floor(x / SIDE), cz = Math.floor(z / SIDE);
    const columns = columnFootprint(field, seed, cache.columns, cx, cz);
    return columns[x - cx * SIDE + SIDE * (z - cz * SIDE)] === pillar;
  }

  function horizontalSocket(p, f) {
    const other = offset(p, FACE[f]);
    if (hasPillar(p) || hasPillar(other)) return 0;
    const density = Math.min(field(p).density, field(other).density);
    // Either side uses the lower endpoint and the same axis-specific salt.
    const start = f & 1 ? other : p;
    const salt = f < 2 ? 0x5418ae51 : 0x7b9335e7;
    const draw = hash(...start, seed ^ salt) / uint32Range;
    return draw < smooth(.015, .29, density) ? WALK : 0;
  }

  function verticalInterface(pageY) {
    return memoizePage(cache.seams, `${bx},${pageY},${bz}`, () => {
      const slabOrigin = [origin[0], pageY * SIDE - 1, origin[2]];
      // Jointly solve the two boundary layers so each shared SHAFT has a legal
      // landing on both levels. Pass only these exterior sockets to the pages.
      const problem = pageProblem(seam, slabOrigin, field, horizontalSocket, p => hasPillar(p) ? TIMBER : 0);
      const picks = collapse({ ...problem, random: replay(hash(bx, pageY, bz, seed ^ 0x8b621a2f)) });
      if (!picks) throw Error(`Incompatible sockets at interface ${bx},${pageY},${bz}`);
      return Uint8Array.from(footprint.cells, ([x, , z]) => labels[picks[x + z * SIDE * 2]][2]);
    });
  }

  const bottom = verticalInterface(by), top = verticalInterface(by + 1);
  const problem = pageProblem(chunk, origin, field, horizontalSocket, ([x, , z], f) =>
    (f === 2 ? top : bottom)[x - origin[0] + SIDE * (z - origin[2])]);
  for (const [i, face, oppositeWord] of borders) {
    const socket = byWord.get(oppositeWord & 255).ports[face ^ 1];
    problem.domains[i] = problem.domains[i].filter(s => labels[s][face] === socket);
  }

  const picks = collapse({ ...problem, random: replay(hash(bx, by, bz, seed)) });
  if (!picks) throw Error(`Incompatible sockets at page ${bx},${by},${bz}`);
  return packPage(picks, problem.positions, field, seed);
}
