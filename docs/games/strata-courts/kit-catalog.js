// Asset ids are stable in declaration order. Positive quarter turns map N to E.
// A port opens at the horizontal face midpoint; walk decks lie at y = .25 m.
const list = [];
const masks = [1, 3, 5, 7, 15];
function put(role, ports, style, support, up = 'bearing', down = 'load', water = 0) {
  const id = list.length;
  // Bit x+4*z samples the centre of each 1 m bearing patch on a horizontal face.
  const contactTop=up!=='bearing'?0:['mass','room','support'].includes(role)?0xffff:
    ['terrace','court'].includes(role)?0x9009:0xf99f;
  const loadFoot=down!=='load'?0:role==='mass'||role==='water'||role==='support'&&style===0?0xffff:
    role==='room'?0xf99f:0x9009;
  list.push(Object.freeze({ id, name: `${role}-${ports}-${style}${water ? `-w${water}` : ''}`,
    role, ports, style, support, up, down, water, contactTop, loadFoot,
    hand:role==='hall'&&style>=3?(style===3?'left':'right'):null,
    lookout:ports===1 && ['hall','room','gallery','arcade','terrace'].includes(role) }));
}
put('air', 0, 0, 'air', 'free', 'free');
for (const [role, support] of [['hall', 'arch'], ['room', 'solid'], ['gallery', 'four-column'],
  ['arcade', 'arch'], ['terrace', 'four-column']]) {
  for (const ports of masks) for (let style = 0; style < 3; style++) put(role, ports, style, support);
}
for (let style = 0; style < 3; style++) put('court', 15, style, 'four-column');
for (let style = 0; style < 4; style++) {
  put('bridge', 5, style, 'cantilever', 'free', 'span');
  put('stair', 4, style, 'arch', 'flight');
  put('landing', 1, style, 'cantilever', 'free', 'flight');
  put('support', 0, style, ['solid','four-column','arch','cantilever'][style], 'bearing', style === 3 ? 'span' : 'load');
}
// The unfenestrated foundation has no inaccessible hollow chambers.
put('mass', 0, 0, 'solid');
for (let style = 0; style < 5; style++) put('roof', 0, style, 'solid', 'free');
for (const water of masks) for (let style = 0; style < 2; style++) put('water', 0, style, 'solid', 'free', 'load', water);
// Appended so that existing district codes do not move. These handed clerestories
// have identical N-S ports; chirality is represented by the analytic roof opening.
put('hall', 5, 3, 'arch');
put('hall', 5, 4, 'arch');
// One rotated NW bay and one quarter-shell make an 8 m hall. The old 113
// ids retain their packed representation; only the outer corner carries load.
for (const [role, ports, up] of [['vault-bay', 15, 'bearing'], ['vault-crown', 0, 'free']]) {
  list.push(Object.freeze({ id:list.length, name:role, role, ports, up, down:'load', style:0,
    support:'vault-pier', water:0, contactTop:ports ? 1 : 0, loadFoot:1, hand:null, lookout:false }));
}
for (const [role, ports] of [['flight-low', 5], ['flight-mid', 6], ['flight-high', 4], ['flight-cap', 1]]) {
  list.push(Object.freeze({ id:list.length, name:role, role, ports, up:role==='flight-high'?'half-flight':'free',
    down:role==='flight-cap'?'half-flight':'load', style:0, support:'switchback', water:0,
    contactTop:0, loadFoot:role==='flight-cap'?0:0x9009, hand:null, lookout:false }));
}
// A blind room still admits daylight and sound through its arched windows.
put('room', 0, 2, 'solid');
put('water', 1, 2, 'solid', 'free', 'load', 1);
put('roof', 0, 5, 'solid', 'free');
export const KIT_MODULES = Object.freeze(list);
export const KIT_CATALOG = KIT_MODULES;
export const KIT_DECK = .25;
export const KIT_CELL = 4;

export function hasWindow(a, d) {
  return d >= 0 && d < 4 && !(a.ports & (1 << d)) &&
    (a.role === 'room' && a.ports === 0 ||
     a.lookout && d === 2 && ['hall', 'room', 'gallery', 'arcade'].includes(a.role));
}

export const KIT_WATER = .29, KIT_WATER_BED = KIT_WATER - .25, KIT_WATER_BANK = .30, KIT_WATER_HALF = 1.04;
export const waterHalfFor = asset => asset.style === 2 ? 1.48 : KIT_WATER_HALF;
