// Local geometry sockets. A form owns its dimensions; finishes and dressing are
// separate WFC variables so they need not multiply the structural catalog.
const deck = (name, weight, half, frame = 'open', roof = 'none', extra = {}) =>
  ({ name, weight, half, frame, roof, ...extra });

export const DECKS = [
  deck('bridge', 4.2, 1.52, 'truss'),
  deck('open-bridge', 2, 1.52, 'unrailed'),
  deck('stone-walk', 1.7, 1.76, 'stone'),
  deck('terrace', 3.2, 2.45),
  deck('court', 2.5, 3.24, 'court'),
  deck('engawa', 3.5, 3.09, 'engawa', 'lean'),
  deck('shoji-gallery', 3.7, 3.09, 'shoji', 'hip'),
  deck('shoji-cross', 2.7, 3.26, 'shoji', 'pyramid', { cross: true }),
  deck('arcade', 3.4, 3.32, 'arcade', 'long', { straight: true }),
  deck('gatehouse', 2.9, 3.17, 'gate', 'twin', { crown: true }),
  deck('stair-porch', 2.9, 2.63, 'open'),
  deck('stair-hall', 2.3, 3.14, 'engawa', 'hip'),
  deck('stair-gate', 3.5, 3.09, 'gate', 'long'),
  deck('stair-pavilion', 3.1, 3.21, 'gate', 'twin', { crown: true }),
  deck('drop-chute', 3.6, 2.77, 'launch', 'none', { launch: 'chute', span: 1.32 }),
  deck('drop-lookout', 3.6, 3.24, 'launch', 'none', { launch: 'balcony', span: 2.06, portal: true }),
  deck('drop-torii', 2.7, 3.24, 'launch', 'none', { launch: 'balcony', span: 2.06, portal: true, lintel: true }),
  deck('catch-court', 3, 3.76, 'court'),
  deck('catch-terrace', 3, 3.76, 'stone'),
  { name: 'paper-shaft', weight: 3.2, frame: 'shoji' },
  { name: 'lattice-shaft', weight: 2.3, frame: 'lattice' },
  { name: 'lacquer-shaft', weight: 2.3, frame: 'court' },
  { name: 'lacquer-flight', weight: 3.1, frame: 'open' },
  { name: 'timber-flight', weight: 2.4, frame: 'timber' },
  { name: 'braced-flight', weight: 2.1, frame: 'truss' },
  deck('lantern-loggia', 2.6, 3.29, 'gate', 'lean'),
  deck('screen-bridge', 1.9, 2.49, 'shoji', 'long', { straight: true }),
  deck('open-teahouse', 2.3, 2.84, 'engawa', 'pyramid'),
];

const keep = (name, weight, lower, upper, hx, hz, height, pitch, extra = {}) =>
  ({ name, weight, lower, upper, hx, hz, height, pitch, ...extra });

export const KEEPS = [
  keep('air', 67, 0, 0, 0, 0, 0, 0),
  keep('kura', 1.82, 0, 0, 2.62, 2.47, 2.68, .68, { hip: .70 }),
  keep('watch-keep', 1.58, 0, 0, 3.42, 3.13, 2.72, .89, { hip: .45, big: true }),
  keep('shrine', 1.42, 0, 0, 2.65, 2.15, 2.42, .94, { hip: .72, turn: true }),
  keep('pagoda-base', 2.04, 0, 1, 3.37, 3.34, 2.52, .66, { hip: .36, big: true }),
  keep('pagoda-stage', .62, 1, 1, 2.90, 2.88, 2.48, .71, { hip: .31 }),
  keep('pagoda-cap', 5.3, 1, 0, 2.57, 2.53, 2.54, .88, { hip: .30, finial: true }),
  keep('hanging-head', 4.25, 2, 0, 2.72, 2.70, 2.51, .70, { hip: .69, turn: true }),
  keep('hanging-tail', 1.32, 0, 2, 2.62, 2.50, 2.38, .80, { hip: .45, flip: true }),
  keep('inverted-shrine', 1.97, 0, 0, 2.74, 2.41, 2.19, .87, { hip: .72, flip: true }),
  keep('bell-pavilion', 1.40, 0, 0, 2.38, 2.36, 2.71, .61, { hip: .38, open: true }),
  keep('lantern-temple', 1.48, 0, 0, 3.07, 2.47, 2.66, .90, { hip: .62, open: true, turn: true }),
];

export const FINISHES = [
  { weight: 2.1, shade: 3, paper: 'dim' },
  { weight: 4.7, shade: 5, paper: 'warm' },
  { weight: 2.9, shade: 6, paper: 'bright' },
];

export const SOFFITS = [
  { name: 'coffer', weight: 2.1 },
  { name: 'mirror', weight: 4.8, mirror: true },
];

const oriented = (type, weight, group = '', count = 4) => Array.from({ length: count }, (_, dir) =>
  ({ type, weight, dir, group, exits: count === 2 ? (5 << dir) : 1 << dir }));
export const DRESSING = [
  { type: 'none', weight: .93, dir: 0, group: '', exits: 0 },
  ...oriented('lantern', 1.02, 'light'),
  ...oriented('pair', 1.88, 'light', 2),
  ...oriented('bell', .37, 'sound'),
  ...oriented('brazier', .43, 'fire'),
  ...oriented('tatami', .52),
  ...oriented('store', .46),
  ...oriented('standard', .59, 'light'),
  ...oriented('eaves', 1.36, 'light', 2),
];

export const DECK_BY_NAME = Object.fromEntries(DECKS.map(module => [module.name, module]));
export const KEEP_BY_NAME = Object.fromEntries(KEEPS.map(module => [module.name, module]));
