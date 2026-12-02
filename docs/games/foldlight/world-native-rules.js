import { KIT_MODULES } from './kit-catalog.js';
import { OPPOSITE, rotateMask } from './world-native-grid.js';

// Symmetry-equivalent orientations and detail meshes share a structural state.
// A different load/contact patch is a different state, even in the same family.
const compiled = new Map();
for (const asset of KIT_MODULES) for (let turn=0;turn<4;turn++) {
  const {role,up,down,support,contactTop,loadFoot} = asset;
  if (!Number.isInteger(contactTop) || !Number.isInteger(loadFoot)) throw new Error(`Missing load patches for ${asset.name}`);
  const ports=rotateMask(asset.ports,turn), water=rotateMask(asset.water,turn);
  const lookout = Boolean(asset.lookout);
  if (ports && !(ports & (ports-1)) && !lookout && !['terrace','stair','landing'].includes(role)) continue;
  const anchor = role==='support' && down==='span' ? turn : -1;
  const scenic = lookout ? rotateMask(ports,2) : 0;
  const openPier=role==='support' && support==='four-column';
  const key=[role,ports,water,up,down,anchor,contactTop,loadFoot,scenic,openPier].join('/');
  if (!compiled.has(key)) compiled.set(key,{id:compiled.size,role,ports,water,up,down,anchor,contactTop,loadFoot,scenic,openPier,variants:[]});
  compiled.get(key).variants.push({id:asset.id,turn,style:asset.style,support});
}
export const STATES=[...compiled.values()];
const WORDS=Math.ceil(STATES.length/32);
export const bitset = () => new Uint32Array(WORDS);
const setBit = (bits,i) => {bits[i>>>5] |= 1<<(i&31);};
export const hasBit = (bits,i) => Boolean(bits[i>>>5] & 1<<(i&31));
function pair(a,b,d) {
  if (d===5) return pair(b,a,4);
  if (d===4) {
    if (a.up==='flight' || b.down==='flight') return a.up==='flight' && b.down==='flight' && rotateMask(a.ports,2)===b.ports;
    return b.down!=='load' || (a.up==='bearing' && (a.contactTop & b.loadFoot)===b.loadFoot);
  }
  const back=OPPOSITE[d], side=1<<d, other=1<<back;
  if (Boolean(a.ports & side)!==Boolean(b.ports & other) || Boolean(a.water & side)!==Boolean(b.water & other)) return false;
  const viewOpen=s=>s.openPier || ['air','bridge','water','roof','terrace','court'].includes(s.role);
  if ((a.scenic & side) && !viewOpen(b) || (b.scenic & other) && !viewOpen(a)) return false;
  const needsAbut = (s,dir) => s.anchor===dir || (s.role==='bridge' && Boolean(s.ports & (1<<dir)));
  // Brackets can't support each other in a horizontal cycle; their seat has
  // to carry load through its actual feet. A bridge must have two such seats.
  const seated=s=>s.up==='bearing' && s.down==='load';
  return !(needsAbut(a,d) && !seated(b) || needsAbut(b,back) && !seated(a));
}
export const COMPAT = STATES.map(a=>OPPOSITE.map((_,d)=>{
  const bits=bitset();
  for (const b of STATES) if (pair(a,b,d)) setBit(bits,b.id);
  return bits;
}));
export const fits=(a,b,d)=>hasBit(COMPAT[a][d],b);
// Byte lookup for projecting a whole domain across one face. A 256-entry
// union table per group of eight states avoids string keys or recompilation.
export const BYTE_ROWS=OPPOSITE.map((_,d)=>Array.from({length:Math.ceil(STATES.length/8)},(_,g)=>{
  const table=new Uint32Array(256*WORDS);
  for(let subset=1;subset<256;subset++) {
    const low=subset & -subset, previous=(subset^low)*WORDS;
    const row=COMPAT[g*8+31-Math.clz32(low)]?.[d];
    for(let w=0;w<WORDS;w++) table[subset*WORDS+w]=table[previous+w] | (row?.[w]??0);
  }
  return table;
}));
export const ALL=bitset();
for (const s of STATES) setBit(ALL,s.id);
// An ordinary four-column plinth is a constructive extension certificate,
// not an elevated prior or a permanent site in the generated world.
export const CERTIFICATE=STATES.find(s=>s.variants.some(v=>v.support==='four-column') && s.role==='support').id;
