import { K, KIND_NAMES, bit, isEnclosed, isWalkable, opposite } from './world-grid.js';

// Regional weights, not district layouts. The same oriented assemblies are
// available to every district; relief and the wave decide which ones fit.
export const DISTRICT_FAMILIES = [
  { name: 'garden', landmark: 'fountain', plaza: 11, span: 2, green: .63 },
  { name: 'watercourt', landmark: 'basin', plaza: 8, span: 3, green: .68, water: true },
  { name: 'lightwell', landmark: 'vault', plaza: 9, span: 3, green: .68, well: true },
  { name: 'ridge', landmark: 'belfry', plaza: 7, span: 2, green: .74, crown: true },
];

// A socket on an optional annex edge is a continuation of its architecture,
// not just a door. Long apertures stay with open loggias; arches continue
// through enclosed rooms. The transition into the fixed circulation is neutral.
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
