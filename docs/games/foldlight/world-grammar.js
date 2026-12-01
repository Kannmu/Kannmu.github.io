// Spatial scaffolds use a canonical orientation; the planner rotates/reflects
// them before fitting the independently chosen street and skyway sockets.
export const SCAFFOLDS = [
  {
    name: 'garden', center: [4, 4], spawn: [4, 3], landmark: [5, 3], focus: [4, 5],
    plazas: [[3, 5, 2, 6], [1, 7, 3, 3]],
    lower: [[2, 1, 0, 1], [6, 7, 0, -1]],
    galleries: [[[2, 3], [2, 4], [2, 5]], [[2, 5], [6, 5], 'bridge']],
    ascent: [2, 5, 0, 1],
  },
  {
    name: 'watercourt', center: [3, 4], spawn: [3, 3], landmark: [4, 4], focus: [4, 4],
    plazas: [[3, 5, 2, 6], [5, 7, 6, 6]],
    lower: [[2, 2, 0, 1], [6, 6, 0, -1]],
    galleries: [[[2, 4], [2, 5], [2, 6]], [[2, 4], [6, 4], 'bridge']],
    ascent: [2, 6, 1, 0],
  },
  {
    name: 'lightwell', center: [4, 6], spawn: [5, 6], landmark: [6, 4], focus: [4, 4],
    plazas: [[3, 5, 6, 7], [3, 5, 2, 2]],
    lower: [[2, 7, 0, -1], [6, 2, 0, 1]],
    galleries: [[[2, 5], [2, 4]], [[2, 4], [6, 4], 'bridge']],
    ascent: [2, 4, 0, -1],
  },
  {
    name: 'ridge', center: [4, 5], spawn: [3, 5], focus: [5, 4],
    plazas: [[3, 5, 5, 7], [1, 2, 3, 5]],
    lower: [[3, 1, 0, 1], [7, 2, 0, 1]],
    galleries: [[[3, 3], [4, 3], [5, 3], [5, 4], [5, 5]], [[5, 4], [6, 4], [7, 4]]],
    ascent: [5, 5, 1, 0],
  },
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
