import { SIZE, MIN_Y, MAX_Y, K, edgeLanes, hashAt, randomFrom } from './world-grid.js';
import { ARCH } from './world-grammar.js';
import { solveWave } from './world-wfc.js';
import { corePoint } from './world-sky.js';

const LAST = SIZE - 1;
const LAYERS = MAX_Y - MIN_Y + 1;
const RIGHT = 1, UP = 0;
const OPPOSITE = [2, 3, 0, 1];
const slotsCount = SIZE * LAYERS;
const neighbors = Int16Array.from(Array.from({ length: slotsCount }, (_, i) => {
  const lane = i % SIZE, layer = (i / SIZE) | 0;
  return [layer < LAYERS - 1 ? i + SIZE : -1, lane < LAST ? i + 1 : -1,
    layer > 0 ? i - SIZE : -1, lane > 0 ? i - 1 : -1];
}).flat());

const blank = { code: 0, kind: K.air, weight: 5.2 };
const earth = { code: 0, kind: K.air, weight: 4 };
const street = { code: 1, kind: K.street, walk: true, weight: .8 };
const gallery = { code: 2, kind: K.gallery, walk: true, profile: ARCH, weight: .55 };
const left = { ...gallery, code: 3, tangent: 1, weight: .62 };
const right = { ...gallery, code: 4, tangent: -1, weight: .62 };
const wet = [{ code: 5, kind: K.canal, flow: 1, weight: .75 }, { code: 5, kind: K.canal, flow: -1, weight: .75 }];
const pier = { code: 6, kind: K.solid, weight: .4 };
const wall = { code: 6, kind: K.solid, weight: 1.12 };
const roof = { code: 7, kind: K.roof, form: 'parapet', weight: 1.4 };
const options = Object.freeze({ blank: [blank], earth: [earth], street: [street], gallery: [gallery],
  grade: [blank, pier, left, right], gradeWet: [blank, pier, left, right, ...wet],
  buried: [earth, left, right], upper: [blank, wall, roof] });

const vertical = (below, above) => above <= 5 || below >= 2 && below <= 4 || below === 6;
function fits(a, b, d) {
  if (d === UP) return vertical(a, b);
  if (d === 2) return vertical(b, a);
  return d === RIGHT ? (a === 3) === (b === 4) : (b === 3) === (a === 4);
}

const cache = new Map(), empty = [];

// Both sides name an interface by its lattice plane and the increasing world
// coordinate along it. A room pair consumes two consecutive lanes at one
// height; its wall/roof choices participate in the same 2D wave.
export function solveHorizontalStrip(word, cx, cz, cy, face, mainFloor) {
  if (cy > 0) return empty;
  const axis = face & 1, plane = (axis ? cx : cz) + Number(face === 1 || face === 2), along = axis ? cz : cx;
  const key = `${word},${axis},${plane},${along},${cy}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const band = hashAt(word, cy, 0, 0x5657db14);
  const seed = hashAt(band, plane, along, axis ? 0x704265d7 : 0x582277bd);
  // Leave the two end lanes closed for district corner/core wall returns.
  const gates = new Set(edgeLanes(band, cx, cz, face).map(lane => Math.max(2, Math.min(LAST - 2, lane))));
  const waters = [], rooms = [];
  const wetHere = cy === 0 && seed % 9 < 2;
  const slots = Array.from({ length: slotsCount }, (_, i) => {
    const lane = i % SIZE, y = ((i / SIZE) | 0) + MIN_Y;
    if (lane === 0 || lane === LAST || y === MAX_Y || y === MIN_Y) return options.blank;
    if (y === mainFloor) {
      if (gates.has(lane)) return cy === 0 ? options.street : options.gallery;
      if (lane >= 2 && lane <= LAST - 2) {
        rooms.push(i);
        if (wetHere && lane >= 3 && lane <= LAST - 3) { waters.push(i); return options.gradeWet; }
        return cy === 0 ? options.grade : options.buried;
      }
      return options.blank;
    }
    if (cy === 0 && y > 0 && y <= 3) return options.upper;
    return options.blank;
  });
  const globals = [];
  if (waters.length) globals.push({ min: 1, max: 1, candidates: waters, match: state => state.code === 5 });
  if (rooms.length) globals.push({ min: 0, max: 1, candidates: rooms, match: state => state.code === 3 });
  const { modules } = solveWave({ slots, neighbors, oppositeFaces: OPPOSITE, signature: s => s.code,
    fits, random: randomFrom(seed), globals });
  const out = modules.flatMap((state, i) => state.code ? [{ lane: i % SIZE,
    y: ((i / SIZE) | 0) + MIN_Y, kind: state.kind, ...(state.walk ? { walk: true } : {}),
    ...(state.profile ? { profile: state.profile } : {}), ...(state.tangent ? { tangent: state.tangent } : {}),
    ...(state.flow ? { flow: state.flow } : {}), ...(state.form ? { form: state.form } : {}),
  }] : []);
  if (cache.size >= 256) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}

const planeNeighbors = Int16Array.from(Array.from({ length: SIZE ** 2 }, (_, i) => {
  const x = i % SIZE, z = (i / SIZE) | 0;
  return [z ? i - SIZE : -1, x < LAST ? i + 1 : -1, z < LAST ? i + SIZE : -1, x ? i - 1 : -1];
}).flat());
const voidContact = { code: 0, weight: 5.2 };
const footing = { code: 1, weight: .63 };
const doorwayFooting = { code: 2, weight: 1 };
const openPlate = [voidContact], supportPlate = [voidContact, footing], mouthPlate = [doorwayFooting];
const runFeet = [], feet = [];
const plates = Array.from({ length: SIZE ** 2 }, (_, i) => {
  const x = i % SIZE, z = (i / SIZE) | 0;
  if (x === 2 && z === 1) return mouthPlate;
  if (x < 2 || x > 6 || z < 2 || z > 6) return openPlate;
  feet.push(i);
  if (x === 2 && z <= 5) runFeet.push(i);
  return supportPlate;
});
const plateCache = new Map(), plateSignature = state => state.code;
const independentPiers = (a, b) => a !== 1 || b !== 1;

// Name the horizontal contact plane once. Keep the required landing on rock,
// and leave at least one reachable abutment within the legal span of its door.
export function solveSkyPlate(word, cx, cz, orientation) {
  const key = `${word},${cx},${cz},${orientation}`;
  if (plateCache.has(key)) return plateCache.get(key);
  const { modules } = solveWave({ slots: plates, neighbors: planeNeighbors, oppositeFaces: OPPOSITE,
    signature: plateSignature, fits: independentPiers, random: randomFrom(hashAt(word, cx, cz, 0x38f2e763)),
    globals: [{ min: 1, max: 2, candidates: runFeet, match: state => state === footing },
      { min: 3, max: 6, candidates: feet, match: state => state === footing }],
  });
  const supports = new Set(modules.flatMap((state, i) => {
    if (!state.code) return [];
    const [x, z] = corePoint(orientation, i % SIZE, (i / SIZE) | 0);
    return [z * SIZE + x];
  }));
  if (plateCache.size >= 128) plateCache.delete(plateCache.keys().next().value);
  plateCache.set(key, supports);
  return supports;
}
