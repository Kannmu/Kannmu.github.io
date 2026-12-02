import { BAND_HEIGHT, DIRECTIONS, LEVEL, TILE, WIDTH, bandBase } from '../foldlight/grid.js';
import { hashAt, K, seedHash } from '../foldlight/world-grid.js';
import { castleFieldAt, wellAt } from './castle-field.js';
import { cleanSeed } from './seed.js';

const rootOf = seed => typeof seed === 'number' ? seed >>> 0 : seedHash(seed);
const sides = [0, 1, 2, 3];
const corners = [[7, 1], [7, 7], [1, 7], [1, 1]];
function crossings(cx, cz, cy, approaches, shafts, field, word) {
  if (shafts.length || (word & 7) === 0) return [];
  const choices = [];
  for (const axis of [0, 1]) for (const turn of [-1, 1]) {
    const convert = (u, v) => axis ? [v, u] : [u, v];
    const ay = approaches[axis ? 3 : 0].y, by = approaches[axis ? 1 : 2].y;
    if (Math.abs(ay - by) > 1) continue;
    const a = convert(4 - turn * 2, 2), b = convert(4 + turn * 2, 6);
    const from = [(a[0] + .5) * TILE, ay * LEVEL, (a[1] + .5) * TILE];
    const to = [(b[0] + .5) * TILE, by * LEVEL, (b[1] + .5) * TILE];
    // At right angles to the current, piers on opposite banks can carry one
    // long span. A second road still reaches both banks when the bridge unloads.
    const across = Math.abs((b[0] - a[0]) * field.axis[2] - (b[1] - a[1]) * field.axis[0]);
    const aprons = [convert(4 - turn, 1), convert(4 + turn, 7)];
    const elbows = [convert(4 - turn, 2), convert(4 + turn, 6)];
    choices.push({ score: across - Math.abs(ay - by) * .22 + ((word >>> (axis * 8 + (turn + 1))) & 31) / 140,
      bridge: { id: `span:${cx},${cz},${cy}`, from, to, width: 2.4, platformHalf: 3.24, aprons, elbows } });
  }
  choices.sort((a, b) => b.score - a.score);
  return choices.length ? [choices[0].bridge] : [];
}
const wellFor = (seed, cx, cz, cy) => wellAt(seed, (cx + .5) * WIDTH, cy * BAND_HEIGHT, (cz + .5) * WIDTH);

// A vertical contract belongs to the plane between bands plane-1 and plane.
// Four-plane runs carry long towers. The guaranteed lattice moves on each
// run, so a walk between distant levels also crosses districts horizontally.
export function towerAxes(seed, cx, cz, plane = 0) {
  seed = rootOf(seed);
  if (wellFor(seed, cx, cz, plane - 1).inside || wellFor(seed, cx, cz, plane).inside) return [];
  const run = Math.floor((plane + 1) / 4), word = hashAt(seed, cx, cz, 0x72ec91a1), dir = word & 3;
  const x = (cx + .5) * WIDTH, z = (cz + .5) * WIDTH;
  const field = castleFieldAt(seed, x, run * 4 * BAND_HEIGHT, z);
  const serviceX = (seed & 1) ^ (run & 1), serviceZ = (seed >>> 1 & 1) ^ (run >>> 1 & 1);
  const service = ((cx - serviceX) & 1) === 0 && ((cz - serviceZ) & 1) === 0;
  if (!service && (field.density < .38 || word % 7 === 0)) return [];
  const [dx, dz] = DIRECTIONS[dir];
  // The concrete core stays aligned where consecutive runs overlap, including
  // the palette at the changeover. Placement, not its material, varies in Y.
  const palette = Math.min(2, Math.floor((run === 0 ? field : castleFieldAt(seed, x, 0, z)).mood * 3));
  const make = (x, z, direction) => ({ x, z, dir: direction, kind: K.core, vertical: true,
    axisId: `${cx * 9 + x}:${cz * 9 + z}`, ridgeAxis: direction & 1, palette });
  const axes = [make(4 - dx, 4 - dz, dir)];
  if (field.spine + field.hall > 1.03 || word % 6 === 0) axes.push(make(3, 2, 0));
  return axes;
}

function approach(seed, cx, cz, cy, face) {
  seed = rootOf(seed);
  const eastWest = Boolean(face & 1), plane = eastWest ? cx + Number(face === 1) : cz + Number(face === 2);
  const along = eastWest ? cz : cx, salt = eastWest ? 0xd5148a8d : 0x63ac04c2;
  const word = hashAt(hashAt(seed, cy, 0, salt), plane, along, salt);
  const lane = 3 + word % 3, a = plane * WIDTH, b = along * WIDTH + (lane + .5) * TILE;
  const field = castleFieldAt(seed, eastWest ? a : b, cy * BAND_HEIGHT + LEVEL, eastWest ? b : a);
  const y = Math.min(2, Math.floor((field.density * .62 + (word >>> 8) / 16777216 * .38) * 3));
  const style = field.hall > .48 && field.abyss < .5 ? 'hall' : 'bridge';
  return { lane, y, kind: K.deck, style, open: style === 'bridge', ridgeAxis: eastWest ? 1 : 0,
    palette: Math.min(2, Math.floor(field.mood * 3)), mood: field.mood,
    hallId: style === 'hall' ? `hall:${field.basin}:${cy}` : '' };
}

// App-level query intentionally imports neither architectural catalog nor WFC.
export function overlookAt(seedText) {
  const seed = seedHash(cleanSeed(seedText));
  let best, nearest = Infinity;
  for (let cz = -12; cz <= 12; cz++) for (let cx = -12; cx <= 12; cx++) {
    const distance = cx * cx + cz * cz;
    if (distance >= nearest || wellFor(seed, cx, cz, 0).inside) continue;
    if (!DIRECTIONS.some(([dx, dz]) => wellFor(seed, cx + dx, cz + dz, 0).inside)) continue;
    best = { cx, cz, cy: 0 }; nearest = distance;
  }
  return best;
}
// Remove at most one internal edge of each disjoint, fully solid 2×2 square.
// Its other three edges are a guaranteed detour and cannot belong to another
// square's closure. Inter-square edges and all routes around wells stay open.
function lateralClosure(seed, cx, cz, cy) {
  const ox = cx - ((cx - (seed & 1)) & 1), oz = cz - ((cz - (seed >>> 1 & 1)) & 1);
  for (const z of [oz, oz + 1]) for (const x of [ox, ox + 1]) {
    if (wellFor(seed, x, z, cy).inside) return null;
  }
  let closure = null, minimum = .43;
  const y = cy * BAND_HEIGHT + LEVEL;
  for (const [x, z, d] of [[ox, oz, 1], [ox, oz + 1, 1], [ox, oz, 2], [ox + 1, oz, 2]]) {
    const [dx, dz] = DIRECTIONS[d];
    const field = castleFieldAt(seed, (x + .5 + dx * .5) * WIDTH, y, (z + .5 + dz * .5) * WIDTH);
    const score = field.density + .11 * Math.abs(field.axis[0] * dx + field.axis[2] * dz);
    if (score < minimum) { minimum = score; closure = { x, z, d, dx, dz }; }
  }
  return closure;
}
const closedAt = (edge, cx, cz, d) => edge && (edge.d === d && edge.x === cx && edge.z === cz ||
  ((edge.d + 2) & 3) === d && edge.x + edge.dx === cx && edge.z + edge.dz === cz);

export function sockets(seed, cx, cz, cy, face) {
  if (face >= 4) return towerAxes(seed, cx, cz, cy + Number(face === 4));
  seed = rootOf(seed);
  const [dx, dz] = DIRECTIONS[face];
  if (wellFor(seed, cx, cz, cy).inside || wellFor(seed, cx + dx, cz + dz, cy).inside ||
      closedAt(lateralClosure(seed, cx, cz, cy), cx, cz, face)) return [];
  return [approach(seed, cx, cz, cy, face)];
}

const keepBays = [[0, 1], [8, 1], [1, 8], [7, 8]];

// A rare field-aligned edge bay can carry a complete 400m+ pagoda. The
// whole run is decided from the same spatial coordinates at either end.
function pagodaRun(seed, cx, cz, cy) {
  const epoch = Math.floor(cy / 16), word = hashAt(hashAt(seed, epoch, 0, 0xe7d4138b), cx, cz, 0x2519bfad);
  if (word % 7 !== 0) return null;
  const first = epoch * 16 + 1 + ((word >>> 12) & 1), last = epoch * 16 + 13 + ((word >>> 13) & 1);
  if (cy < first || cy > last) return null;
  for (let band = first; band <= last; band++) if (wellFor(seed, cx, cz, band).inside) return null;
  const [x,z] = keepBays[(word >>> 8) & 3];
  const field = castleFieldAt(seed, cx * WIDTH + (x + .5) * TILE, bandBase((first + last) / 2), cz * WIDTH + (z + .5) * TILE);
  if (field.density < .55 || field.abyss > .4) return null;
  return { x, z, first, last, kind: 'pagoda', id: `pagoda-run:${cx},${cz},${epoch}:${x},${z}`,
    palette: Math.min(2, Math.floor(field.mood * 3)), ridgeAxis: (word >>> 10) & 1 };
}

// Decorative towers share an independent socket. The outer bays are outside
// the route planner's interior and never coincide with a lane-3..5 gate.
export function keepSockets(seed, cx, cz, cy, face) {
  if (face !== 4 && face !== 5) return [];
  seed = rootOf(seed);
  const plane = cy + Number(face === 4);
  const below = pagodaRun(seed, cx, cz, plane - 1), above = pagodaRun(seed, cx, cz, plane);
  if (below || above) return below && above && below.id === above.id ? [above] : [];
  const word = hashAt(hashAt(seed, plane, 0, 0xe7d4138b), cx, cz, 0x3f39b807);
  if (word % 4 !== 0 || wellFor(seed, cx, cz, plane - 1).inside || wellFor(seed, cx, cz, plane).inside) return [];
  const [x, z] = keepBays[(word >>> 8) & 3];
  const field = castleFieldAt(seed, cx * WIDTH + (x + .5) * TILE, bandBase(plane), cz * WIDTH + (z + .5) * TILE);
  if (field.density < .49 || field.abyss > .48) return [];
  return [{ x, z, kind: 'pagoda', id: `pagoda:${cx},${cz},${plane}:${x},${z}`, palette: Math.min(2, Math.floor(field.mood * 3)) }];
}

export function districtTopology(seed, cx, cz, cy) {
  seed = rootOf(seed);
  const well = wellFor(seed, cx, cz, cy), field = castleFieldAt(seed, (cx + .5) * WIDTH, cy * BAND_HEIGHT, (cz + .5) * WIDTH);
  const keeps = { bottom: keepSockets(seed, cx, cz, cy, 5), top: keepSockets(seed, cx, cz, cy, 4), run: pagodaRun(seed, cx, cz, cy) };
  if (well.inside) return { void: true, well, field, gates: [[], [], [], []], bottom: [], top: [], keeps, shafts: [], corners: [], bridges: [] };
  const approaches = sides.map(d => approach(seed, cx, cz, cy, d));
  const gateVoids = DIRECTIONS.map(([dx, dz]) => wellFor(seed, cx + dx, cz + dz, cy).inside);
  const closure = lateralClosure(seed, cx, cz, cy);
  const gates = approaches.map((socket, d) => gateVoids[d] || closedAt(closure, cx, cz, d) ? [] : [socket]);
  const bottom = towerAxes(seed, cx, cz, cy), top = towerAxes(seed, cx, cz, cy + 1);
  const shafts = [...new Map([...bottom, ...top].map(s => [s.axisId, s])).values()]
    .sort((a, b) => Number(a.z === 2) - Number(b.z === 2));
  const word = hashAt(hashAt(seed, cy, 0, 0x599a5107), cx, cz, 0xbcdef377);
  const bends = corners.map(([x, z], d) => {
    const a = approaches[d].y, b = approaches[(d + 1) & 3].y;
    // Two cells from each corner to each gate's flat apron: a flight and its landing.
    const lower = Math.max(a, b) - 1, upper = Math.min(a, b) + 1;
    const y = Math.max(lower, Math.min(upper, Math.round((a + b) / 2) + ((word >>> (4 * d)) % 3 - 1)));
    return { x, z, y, open: true };
  });
  // Remove at most one low-potential link from the four-way circuit, never an exit.
  if (field.density < .67 || field.abyss > .5) {
    const scores = bends.map(({ x, y, z }) => castleFieldAt(seed, (cx * 9 + x + .5) * TILE,
      cy * BAND_HEIGHT + y * LEVEL, (cz * 9 + z + .5) * TILE).density);
    bends[scores.indexOf(Math.min(...scores))].open = false;
  }
  const bridges = crossings(cx, cz, cy, approaches, shafts, field, word);
  return { void: false, well, approaches, gates, gateVoids, bottom, top, keeps, shafts, corners: bends, bridges, field, word };
}
