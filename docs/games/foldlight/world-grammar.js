import { K, KIND_NAMES, bit, isEnclosed, isWalkable, opposite } from './world-grid.js';
import { atriumParts, stairParts, turns } from './world-folds.js';
import { WALK } from './world-connect.js';

// Shared portal profiles also used by the legacy diagnostic helpers.
export const ARCH = 1;
export const LOGGIA = 2;
export const LINTEL = 3;

// Typed profiles are resolved by WFC; untyped streets use a neutral arch.
// A single owner draws both halves of an interior partition.
export const PORTALS = {
  [ARCH]: { radius: 1.48, spring: 1.99, rise: 1.41 },
  [LOGGIA]: { radius: 1.83, spring: 2.12, rise: 1.38 },
  [LINTEL]: { radius: 1.57, spring: 2.61, rise: 0 },
};

// A roof profile changes the silhouette, not the structural socket below it.
export const ROOFS = [
  ['parapet', .51], ['hip', .55], ['copper-hip', .31], ['gable', .33],
  ['monitor', .23], ['cupola', .17], ['crenellation', .10],
];

// Above-grade bands share a deck profile. Forms vary only within its footprint.
export const DECKS = [['stone', 1], ['truss', .85], ['arcade', .55]];
export const CANOPIES = [['gable', .40], ['monitor', .30], ['parapet', .26]];
export const VAULTS = [['ashlar', .95], ['ribbed', .78], ['chamber', .63]];

// Closed and impassable faces are distinct: a bad open port must not match a wall.
export const CLOSED = 0;
export const OPEN = 1;
export const aperture = (profile) => profile === undefined ? OPEN :
  Number.isInteger(profile) && PORTALS[profile] ? profile + OPEN : -1;

export function horizontalSocket(module, face) {
  const mask = bit(face);
  if (!(module.ports & mask)) return CLOSED;
  const { kind, dir } = module;
  if (kind === K.stair && face !== opposite(dir) ||
      (kind === K.core || kind === K.landing) && face !== dir ||
      kind !== undefined && !isWalkable(kind) && kind !== K.landing) return -1;
  if (!(module.typed & mask)) return OPEN;
  return module.frontage === undefined ? -1 : aperture(module.frontage);
}

// Vertical signatures use kind, orientation, and three structural flags only.
// Appearance (including the independent corner mask) is never a socket.
export function stackProfile({ kind, dir, form, cap, lintel }) {
  const oriented = kind === K.stair || kind === K.landing || kind === K.core;
  return kind | ((oriented ? dir : 0) << 4) | ((kind === K.stair && form === 'flight') << 6) |
    (Boolean(cap) << 7) | (Boolean(lintel) << 8);
}

export const stackBand = y => y < 0 ? 0 : y === 0 ? 1 : 2;

export function stackFits(lower, upper, band) {
  const below = lower & 15, above = upper & 15;
  if (below === K.core || above === K.core) {
    return below === K.core && above === K.core && !(lower & 128) && !((lower ^ upper) & 48);
  }
  if (above === K.canopy) return below === K.deck;
  if (above === K.deck || (upper & 64)) return below === K.air;
  if (below === K.deck || below === K.canopy) return above === K.air;
  if (below === K.stair) return above === K.landing && !((lower ^ upper) & 48);
  if (above === K.landing) return false;
  if (above === K.air) return true;
  if (below === K.bridge) return false;
  if (band === 0) return true;
  if (above === K.bridge) return below === K.air || below === K.court || below === K.canal;
  if ((upper & 256) && band === 1 && (below === K.street || below === K.court)) return true;
  return isEnclosed(below) || below === K.solid;
}

export function validModule({ kind, dir, ports, cap, typed, frontage, lintel }) {
  if (!Number.isInteger(kind) || !KIND_NAMES[kind] || lintel && kind !== K.solid) return false;
  if (ports !== undefined && (!Number.isInteger(ports) || ports < 0 || ports > 15)) return false;
  if ((typed & ports) && (frontage === undefined || aperture(frontage) < 0)) return false;
  if (cap && kind !== K.core) return false;
  if (kind === K.bridge) return Number.isInteger(dir) && dir >= 0 && dir < 4 &&
    ports === (bit(dir) | bit(opposite(dir)));
  if (ports && !isWalkable(kind) && kind !== K.landing) return false;
  if (kind === K.stair || kind === K.landing || kind === K.core) {
    if (!Number.isInteger(dir) || dir < 0 || dir > 3) return false;
    if (kind === K.stair) return ports === bit(opposite(dir));
    if (kind === K.landing) return ports === bit(dir);
    return ports === 0 || ports === bit(dir);
  }
  return true;
}

// NW, NE, SE, SW in world order. These inboard ornament choices do not
// change floor outlines, walls, rails, portal profiles or collision.
export function ornamentCorners(kind, word) {
  if (!isEnclosed(kind) && kind !== K.roof && kind !== K.deck && kind !== K.canopy) return undefined;
  return word & 15;
}

// Horizontal signature: exact compound link, walk profile, directed span role,
// or hydrology. Closed faces deliberately distinguish facade from open air.
export const H = Object.freeze({ AIR: 0, WALL: 1, STREET: 2, ARCH: 3, LOGGIA: 4, JAMB: 5,
  WATER_IN: 6, WATER_OUT: 7, BANK: 8, ABUT: 16, SPAN_IN: 20, SPAN_OUT: 24, ATRIUM: 32, ALLEY: 72 });
export const Z = Object.freeze({ AIR: 0, MASON: 1, LEDGE: 2, GROUND: 3, LOAD: 4,
  FREE: 5, SPAN: 6, HEAD: 7, CORE: 8, CAP: 9, CAVERN: 13,
  STAIR: 16, ATRIUM: 24, WATER: 40 });
export const MODE = Object.freeze({ ROCK: 0, STACK: 1, GRADE: 2 });
const entry = state => isWalkable(state.kind) || state.kind === K.landing;
const openKind = kind => !isEnclosed(kind) && kind !== K.solid && kind !== K.core;
const plugs = (state, set = H.ARCH) => Object.assign(state, { typed: set === H.STREET ? 0 : state.ports,
  frontage: set === H.LOGGIA ? LOGGIA : set === H.JAMB ? LINTEL : ARCH });

export function microState(source) {
  const state = { ports: 0, dir: 0, weight: 1, ...source };
  const { kind, ports, dir, form, part } = state;
  const footing = kind === K.air ? Z.AIR : kind === K.core ? Z.CORE :
    kind === K.bridge || kind === K.deck && state.span !== undefined ? Z.SPAN : Z.LOAD;
  const walk = entry(state) ? WALK | ports : 0;
  state.flags = walk | (kind === K.stair || kind === K.core && !state.cap ? bit(4) : 0) |
    (kind === K.landing || kind === K.core ? bit(5) : 0);
  state.h = [0, 1, 2, 3].map(d => {
    if (source.h?.[d]) return source.h[d];
    if (!(ports & bit(d))) return kind === K.canal ? H.BANK : openKind(kind) ? H.AIR : H.WALL;
    if (source.span !== undefined) return d === dir ? H.SPAN_OUT + source.span : H.SPAN_IN + source.span;
    const profile = state.typed & bit(d) ? state.frontage === LOGGIA ? H.LOGGIA :
      state.frontage === LINTEL ? H.JAMB : H.ARCH : H.STREET;
    return source.abut ? H.ABUT + profile - H.STREET : profile;
  });
  const stair = Z.STAIR + (form === 'spiral' ? 4 : 0) + dir;
  const atrium = part ? Z.ATRIUM + part[2] * 2 + part[0] : 0;
  state.up = source.up ?? (kind === K.core ? state.cap ? Z.CAP : Z.CORE : kind === K.stair ? stair :
    part ? part[1] ? Z.CAVERN : atrium : isEnclosed(kind) || kind === K.solid || kind === K.deck && state.span === undefined ? Z.MASON :
      kind === K.roof || kind === K.canopy ? Z.CAP : kind === K.air ? Z.AIR : Z.LEDGE);
  state.down = source.down ?? (kind === K.landing ? stair : part?.[1] ? atrium : footing);
  return state;
}

export const microSignature = (state, d) => d < 4 ? state.h[d] : d === 4 ? state.up : state.down;
const spanEndpoint = a => a >= H.ABUT && a < H.SPAN_IN;
const spanIn = a => a >= H.SPAN_IN && a < H.SPAN_OUT;
const spanOut = a => a >= H.SPAN_OUT && a < H.ATRIUM;

function horizontalFits(a, b, d) {
  if (a >= H.ALLEY || b >= H.ALLEY) {
    if (a < H.ALLEY || b < H.ALLEY) return false;
    const code = a - H.ALLEY;
    return d === (code & 4 ? opposite(code & 3) : code & 3) && b === H.ALLEY + (code ^ 4);
  }
  if (a >= H.ATRIUM || b >= H.ATRIUM) {
    if (a < H.ATRIUM || b < H.ATRIUM) return false;
    const part = (a - H.ATRIUM) >>> 2;
    return ((a - H.ATRIUM) & 3) === d &&
      b === H.ATRIUM + (part ^ (d & 1 ? 1 : 2)) * 4 + opposite(d);
  }
  if (a === H.WATER_IN || a === H.WATER_OUT || b === H.WATER_IN || b === H.WATER_OUT)
    return a === H.WATER_IN && b === H.WATER_OUT || a === H.WATER_OUT && b === H.WATER_IN;
  if (spanEndpoint(a) || spanEndpoint(b)) {
    const end = spanEndpoint(a) ? a : b, other = spanEndpoint(a) ? b : a;
    return other === H.SPAN_IN || spanOut(other) || other === H.STREET + end - H.ABUT ||
      other === end || other === H.STREET || end === H.ABUT && (other === H.ARCH || other === H.LOGGIA);
  }
  if (a >= H.SPAN_IN || b >= H.SPAN_IN) return spanIn(a) && spanOut(b) && a - H.SPAN_IN === b - H.SPAN_OUT + 1 ||
    spanOut(a) && spanIn(b) && b - H.SPAN_IN === a - H.SPAN_OUT + 1;
  if (a >= H.STREET && a <= H.JAMB || b >= H.STREET && b <= H.JAMB)
    return a === b || a === H.STREET && b >= H.ARCH && b <= H.JAMB || b === H.STREET && a >= H.ARCH && a <= H.JAMB;
  return true;
}

export function bears(lower, upper, mode) {
  if (lower >= Z.WATER || upper >= Z.WATER) return lower === upper;
  if (lower >= Z.ATRIUM || upper >= Z.ATRIUM) return lower === upper;
  if (lower >= Z.STAIR || upper >= Z.STAIR) return lower === upper;
  if (upper === Z.CORE || lower === Z.CORE) return upper === Z.CORE && lower === Z.CORE;
  if (lower === Z.CAP) return upper === Z.AIR;
  if (upper === Z.AIR) return true;
  if (upper === Z.HEAD) return lower === Z.AIR || lower === Z.LEDGE;
  if (upper === Z.SPAN) return lower === Z.AIR || lower === Z.LEDGE || lower === Z.MASON;
  if (upper === Z.FREE) return lower !== Z.CAP;
  if (upper === Z.GROUND) return lower === Z.MASON || mode === MODE.GRADE && lower === Z.AIR;
  return lower === Z.MASON || mode === MODE.ROCK && lower === Z.LEDGE ||
    mode === MODE.GRADE && (lower === Z.AIR || lower === Z.LEDGE);
}

export function microFits(a, b, d, mode) {
  if (d < 4) return horizontalFits(a, b, d);
  const lower = d === 4 ? a : b, upper = d === 4 ? b : a;
  return bears(lower, upper, mode);
}

export function flatStates(kind, style, form, weight = 1, extras = {}) {
  return [[1, 'F'], [5, 'I'], [3, 'L'], [7, 'T'], [15, 'X']].flatMap(([base, shape]) =>
    turns(base, (src, rotate, mask) => microState(plugs({ kind, ports: mask(src), shape, form,
      weight: weight * (shape === 'F' ? .61 : shape === 'T' ? 1.05 : shape === 'X' ? .67 : 1), ...extras }, style))));
}

export const AIR = microState({ kind: K.air, weight: 3.2 });
export const EARTH = microState({ kind: K.solid, form: 'bedrock', hidden: true, up: Z.MASON,
  down: Z.FREE, weight: 4.2 });
export const MASONRY = microState({ kind: K.solid, weight: .85 });
export const STAIRS = stairParts(microState);
export const ATRIA = atriumParts(microState, H.ATRIUM);
export const SPANS = [K.bridge, K.deck].flatMap(kind => [0, 1, 2].flatMap(span => [0, 1, 2, 3].map(dir =>
  microState({ kind, dir, span, ports: bit(dir) | bit(opposite(dir)), form: kind === K.deck ? 'truss' : 'stone',
    weight: span ? .10 : .31, up: Z.LEDGE, down: Z.SPAN }))));
export const OFFSETS = [false, true].flatMap(end => turns(10, (src, rotate, mask, hand) => {
  const dir = rotate(1), h = [0, 0, 0, 0];
  h[end ? opposite(dir) : dir] = H.ALLEY + (hand << 3) + (Number(end) << 2) + dir;
  return microState({ kind: K.deck, dir, ports: mask(src), shape: 'I', h,
    form: Boolean(hand) === end ? 'offset-left' : 'offset-right', weight: .69 });
}, true));

export const WATER = [0, 1, 2, 3].flatMap(dir => {
  const pass = (d, signal) => [0, 1, 2, 3].map(face => face === d ? signal : 0);
  const column = Z.WATER + dir;
  return [
    microState({ kind: K.canal, dir, form: 'waterfall', h: pass(opposite(dir), H.WATER_IN),
      down: column, waterDown: true, weight: .22 }),
    microState({ kind: K.canal, dir, form: 'waterfall', h: pass(dir, H.WATER_OUT),
      up: column, waterUp: true, weight: .25 }),
    microState({ kind: K.canal, dir, form: 'waterfall', up: column, down: column,
      waterDown: true, waterUp: true, weight: .20 }),
    microState({ kind: K.canal, dir, form: 'spring', h: pass(dir, H.WATER_OUT), weight: .38 }),
    microState({ kind: K.canal, dir, form: 'pool', h: pass(opposite(dir), H.WATER_IN), weight: .44 }),
  ];
});

export function socketLabel(state, d) {
  const n = microSignature(state, d);
  if (d < 4) {
    if (n >= H.ALLEY) return 'alley-joint';
    if (n >= H.ATRIUM) return 'atrium-link';
    if (n >= H.ABUT) return 'span-socket';
    return ['open', 'wall', 'street', 'arch', 'loggia', 'jamb', 'water-in', 'water-out', 'bank'][n];
  }
  if (n >= Z.WATER) return d === 5 ? 'water-down' : 'water-up';
  if (n >= Z.ATRIUM) return 'atrium-link';
  if (n >= Z.STAIR) return d === 4 ? 'stair-up' : 'stair-down';
  if (n === Z.CAVERN) return 'headroom';
  return ['air', 'bearing', 'headroom', 'bearing', 'load', 'air', 'headroom', 'headroom', 'core', 'ceiling'][n];
}
