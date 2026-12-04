// Asset ids are stable in declaration order. Positive quarter turns map N to E.
// A port opens at the horizontal face midpoint; walk decks lie at y = .25 m.
const list = [];
const masks = [1, 3, 5, 7, 15];
function put(role, ports, style, support, up = 'bearing', down = 'load', water = 0, form) {
  const id = list.length;
  // Bit x+4*z samples the centre of each 1 m bearing patch on a horizontal face.
  const contactTop=up!=='bearing'?0:['mass','room','support'].includes(role)?0xffff:
    ['terrace','court'].includes(role)?0x9009:0xf99f;
  const loadFoot=down!=='load'?0:role==='mass'||role==='water'||role==='support'&&style===0?0xffff:
    role==='room'?0xf99f:0x9009;
  list.push(Object.freeze({ id, name: form ?? `${role}-${ports}-${style}${water ? `-w${water}` : ''}`, ...(form && {form}),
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
// New interior sections inherit existing face states; a detail observation selects
// the form without adding another structural state or moving a released tile ID.
put('hall', 5, 0, 'arch', 'bearing', 'load', 0, 'barrel-vault');
put('hall', 15, 0, 'arch', 'bearing', 'load', 0, 'groin-vault');
export const KIT_MODULES = Object.freeze(list);
export const KIT_CATALOG = KIT_MODULES;
export const KIT_DECK = .25;
export const KIT_CELL = 4;

export function hasWindow(a, d) {
  return d >= 0 && d < 4 && !(a.ports & (1 << d)) &&
    (a.role === 'room' && a.ports === 0 ||
     a.lookout && d === 2 && ['hall', 'room', 'gallery', 'arcade'].includes(a.role));
}

// The solver and the SDF compiler use the same unrotated face. WIDE is a
// receiver, not a third arch: it must clear the entire broad arch profile.
export const SOCKET = Object.freeze({ WALL:0, VOID:1, ARCH:2, WIDE:3, RAIL:4, CLOSED_FLIGHT:5, OPEN_FLIGHT:6, CANAL:7, CORNICE:8, WINDOW:9, COURT:10, BANK:11, BROAD_ARCH:12, HALF_LEFT:13, HALF_RIGHT:14, WADE:15 });
export const ARCH_RADIUS=1.18, BROAD_RADIUS=1.40, ARCH_SPRING=2.02, WINDOW_SILL=1.38, FLIGHT_GUARD=.91;
export function sideSocket(a, d) {
  const s=SOCKET, port=a.ports & (1<<d);
  switch(a.role){
    case 'air': return s.VOID;
    case 'water': return a.water & (1<<d) ? a.style===2?s.WADE:s.CANAL : s.BANK;
    case 'roof': case 'vault-crown': return s.CORNICE;
    case 'vault-bay': return d===0||d===3?s.ARCH:s.WIDE;
    case 'flight-low': return d===0?s.HALF_LEFT:d===2?s.OPEN_FLIGHT:s.RAIL;
    case 'flight-mid': return d===2?s.HALF_RIGHT:d===1?s.HALF_LEFT:s.RAIL;
    case 'flight-high': return d===2?s.HALF_RIGHT:s.RAIL;
    case 'flight-cap': return d===0?s.OPEN_FLIGHT:s.RAIL;
    case 'stair': case 'landing': return a.style&1 ? port?s.OPEN_FLIGHT:s.RAIL : port?s.CLOSED_FLIGHT:s.WALL;
    case 'bridge': return port?s.WIDE:s.RAIL;
    case 'terrace': case 'court': return port?s.WIDE:s.COURT;
    default: return port ? a.role==='gallery'||a.role==='arcade'?s.WIDE:a.style===2?s.BROAD_ARCH:s.ARCH : hasWindow(a,d)?s.WINDOW:s.WALL;
  }
}
export const archRadius = socket => socket===SOCKET.BROAD_ARCH ? BROAD_RADIUS :
  socket===SOCKET.ARCH||socket===SOCKET.CLOSED_FLIGHT||socket===SOCKET.WINDOW ? ARCH_RADIUS : 0;

export const KIT_WATER = .29, KIT_WATER_BED = KIT_WATER - .25, KIT_WATER_BANK = .30, KIT_WATER_HALF = 1.04;
export const waterHalfFor = asset => asset.style === 2 ? 1.48 : KIT_WATER_HALF;
