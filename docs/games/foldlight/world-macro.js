import { SIZE, hashAt, randomFrom, fieldAt } from './world-grid.js';
import { solveWaveSteps } from './world-wfc.js';

const DISTRICT_MACRO_SIZE = 3;
const PATCH_DISTRICTS = 2;
const PATCH = DISTRICT_MACRO_SIZE * PATCH_DISTRICTS;
const OPPOSITE = [2, 3, 0, 1];
const neighbors = Int16Array.from(Array.from({ length: PATCH ** 2 }, (_, i) => {
  const x = i % PATCH, z = (i / PATCH) | 0;
  return [z ? i - PATCH : -1, x < PATCH - 1 ? i + 1 : -1,
    z < PATCH - 1 ? i + PATCH : -1, x ? i - 1 : -1];
}).flat());

const fields = ['density', 'height', 'green', 'wet', 'masonry', 'suspended'];
// Archetypes describe the neighborhood's material and massing, never a plot or route.
export const MACRO_PROTOTYPES = [
  ['garden',    [0, 0, 0, 0], [.35, .29, .95, .38, .32, .36]],
  ['waterfront',[0, 1, 0, 1], [.42, .37, .71, .91, .35, .52]],
  ['quayside',  [1, 0, 1, 0], [.51, .42, .42, .84, .52, .47]],
  ['arcades',   [1, 1, 1, 1], [.64, .48, .53, .43, .69, .60]],
  ['terraced',  [1, 2, 1, 2], [.70, .69, .45, .34, .57, .81]],
  ['ridge',     [2, 1, 2, 1], [.57, .82, .46, .22, .76, .68]],
  ['old-town',  [2, 2, 2, 2], [.81, .78, .33, .29, .87, .43]],
  ['cloisters', [0, 1, 1, 0], [.54, .58, .77, .36, .65, .35]],
  ['escarpment',[2, 2, 1, 1], [.65, .91, .29, .28, .82, .80]],
  ['promenade', [1, 0, 0, 1], [.46, .42, .67, .57, .39, .66]],
].map(([name, sockets, values]) => ({ name, sockets, values }));
// Only this mild transition profile is required across patch boundaries. Both
// sides solve independently and remain compatible wherever the world is sampled.
const slots = Array.from({ length: PATCH ** 2 }, (_, i) => {
  const outside = OPPOSITE.flatMap((_, d) => neighbors[i * 4 + d] < 0 ? [d] : []);
  return outside.length ? MACRO_PROTOTYPES.filter(state => outside.every(d => state.sockets[d] === 1)) : MACRO_PROTOTYPES;
});
const cache = new Map();
const signature = (s, d) => s.sockets[d];
const fits = (a, b) => Math.abs(a - b) <= 1;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);

function* macroPatch(word, px, pz) {
  const key = `${word},${px},${pz}`;
  const known = cache.get(key);
  if (known) return known;
  const region = hashAt(word, px, pz, 0x78b78d43);
  const climate = fields.map((_, n) => fieldAt(word, px, pz, 3, 0x567fc19e ^ Math.imul(n, 13415963)));
  const { modules, stats } = yield* solveWaveSteps({ slots, neighbors, oppositeFaces: OPPOSITE,
    signature, fits, random: randomFrom(region),
    weight: state => 1.15 - state.values.reduce((sum, v, n) => sum + Math.abs(v - climate[n]), 0) * .16,
  });
  const value = { modules, stats };
  if (cache.size >= 48) cache.delete(cache.keys().next().value);
  cache.set(key, value);
  return value;
}

export function* macroBiasSteps(word, cx, cz, cy) {
  const px = Math.floor(cx / PATCH_DISTRICTS), pz = Math.floor(cz / PATCH_DISTRICTS);
  const ox = (cx - px * PATCH_DISTRICTS) * DISTRICT_MACRO_SIZE, oz = (cz - pz * PATCH_DISTRICTS) * DISTRICT_MACRO_SIZE;
  const patches = new Map(), haloWidth = DISTRICT_MACRO_SIZE + 2, sample = [];
  for (let z = -1; z <= DISTRICT_MACRO_SIZE; z++) for (let x = -1; x <= DISTRICT_MACRO_SIZE; x++) {
    const tx = ox + x, tz = oz + z;
    const dx = Math.floor(tx / PATCH), dz = Math.floor(tz / PATCH), key = `${dx},${dz}`;
    if (!patches.has(key)) patches.set(key, yield* macroPatch(word, px + dx, pz + dz));
    sample.push(patches.get(key).modules[(tz - dz * PATCH) * PATCH + tx - dx * PATCH]);
  }
  const get = (x, z) => sample[(z + 1) * haloWidth + x + 1];
  const tiles = Array.from({ length: DISTRICT_MACRO_SIZE ** 2 }, (_, i) =>
    get(i % DISTRICT_MACRO_SIZE, (i / DISTRICT_MACRO_SIZE) | 0).name);
  const scale = SIZE / DISTRICT_MACRO_SIZE;
  const depth = key => cy < 0 && (key === 'green' || key === 'wet') ? .14 : 0;
  function interpolate(x, z) {
    const gx = (x + .5) / scale - .5, gz = (z + .5) / scale - .5;
    const i = Math.floor(gx), j = Math.floor(gz), u = smooth(gx - i), v = smooth(gz - j);
    const a = get(i, j).values, b = get(i + 1, j).values, c = get(i, j + 1).values, d = get(i + 1, j + 1).values;
    const bias = {};
    for (let n = 0; n < fields.length; n++) {
      const climate = fieldAt(word, cx + (x + .5) / SIZE, cz + (z + .5) / SIZE, 8, 0xc98e453f ^ Math.imul(n, 0x665faf6b));
      const regional = mix(mix(a[n], b[n], u), mix(c[n], d[n], u), v);
      const key = fields[n];
      bias[key] = climate * .32 + regional * .68 - depth(key);
    }
    return bias;
  }
  const cells = Array.from({ length: SIZE ** 2 }, (_, i) => interpolate(i % SIZE, (i / SIZE) | 0));
  const center = (SIZE - 1) / 2;
  const at = (x, z) => Number.isInteger(x) && Number.isInteger(z) ? cells[z * SIZE + x] : interpolate(x, z);
  return { biases: at(center, center), at, name: get(1, 1).name, tiles, stats: patches.get('0,0').stats };
}

const LANDMARK_RADIUS = 3;
const ROLES = ['fountain', 'basin', 'vault', 'belfry'];

// A world-aligned Poisson-like point field. Overlapping requests agree both on
// the owning district and on influences throughout its cross-district radius.
export function landmarkRegion(word, cx, cz, cy) {
  if (cy < 0 && (hashAt(word, cy, 0, 0x740ea739) & 7) !== 0) return null;
  const field = hashAt(word, cy, 0, 0x54f8801e);
  const rank = (x, z) => hashAt(field, x, z, 0x58997061);
  const range = LANDMARK_RADIUS;
  let nearest = null;
  for (let dz = -range; dz <= range; dz++) for (let dx = -range; dx <= range; dx++) {
    const dist = dx * dx + dz * dz;
    if (dist > range * range) continue;
    const x = cx + dx, z = cz + dz, score = rank(x, z);
    if (score >= 0x16000000 || nearest && dist >= nearest.dist) continue;
    let peak = true;
    for (let v = -range; peak && v <= range; v++) for (let u = -range; u <= range; u++) {
      if ((!u && !v) || u * u + v * v > range * range) continue;
      const other = rank(x + u, z + v);
      if (other < score || other === score && (v < 0 || !v && u < 0)) { peak = false; break; }
    }
    if (peak) nearest = { x, z, dist, score };
  }
  if (!nearest) return null;
  const role = cy < 0 ? 'vault' : ROLES[(nearest.score >>> 16) & 3];
  return { cx: nearest.x, cz: nearest.z, cy, role,
    radius: range, owner: nearest.dist === 0, strength: 1 - Math.sqrt(nearest.dist) / (range + 1) };
}
