import {KIT_MODULES,orient,flipH,flipV,isCoupled,V_VOID,V_MASS,V_BUILT,V_CISTERN,ARCADE_VOID,WALL,OPEN_HALL,AIR_VOID,F_SOLID,ARCH_NARROW,WATER_OPEN,V_SLAB,BRIDGE_END,BRIDGE_PORTAL,NAVE_COFFER,CISTERN_VAULT,COURT_OPEN,VOID_OPEN,WATER_BANK,NAVE_PORTAL,GALLERY_GUARD,HIGH_OPEN,FACADE_BLIND,FACADE_TERRACE,FACADE_TALL_LO,FACADE_TALL_HI} from './kit-catalog.js';
import {OPPOSITE} from './world-native-grid.js';
export const STATES=[];
const lookup=new Uint16Array(KIT_MODULES.length*8),intern=new Map();
for(const a of KIT_MODULES)for(let mirror=0;mirror<2;mirror++)for(let turn=0;turn<4;turn++){
  const s=orient(a,turn,mirror),key=[s.name,...s.faces,s.floorMask,s.wetMask,s.walkPorts,s.loadFoot,s.contactTop,s.sideSeats,s.roofSpan].join(':');let id=intern.get(key);
  if(id===undefined){id=STATES.length;intern.set(key,id);STATES.push({...s,id,variants:[]});}
  STATES[id].variants.push({id:a.id,turn,mirror});lookup[8*a.id+turn+4*mirror]=id;
}
export const stateForAsset=(id,turn=0,mirror=0)=>lookup[8*id+turn+4*(+mirror)];
export const WORDS=Math.ceil(STATES.length/32),bitset=()=>new Uint32Array(WORDS);
export const hasBit=(bits,i)=>Boolean(bits[i>>>5]&(1<<(i&31)));
export const ALL=bitset().fill(0xffffffff);if(STATES.length%32)ALL[WORDS-1]=(2**(STATES.length%32)-1)>>>0;
const directions=[0,1,2,3,4,5];
export const SAFE_SKELETON=bitset();for(const s of STATES)if(!s.roofSpan&&!s.faces.some(isCoupled))SAFE_SKELETON[s.id>>>5]|=1<<(s.id&31);
export const SAFE_OUTWARD_MASK=directions.map(d=>{const bits=ALL.slice();for(const s of STATES)if(isCoupled(s.faces[d])||s.roofSpan&1<<d)bits[s.id>>>5]&=~(1<<(s.id&31));return bits;});
// A full-width opening may receive a narrower aperture: the latter owns its
// jambs. A paired coffer and pool vault may not silently change into one another.
const dryOpen=[OPEN_HALL,ARCH_NARROW,COURT_OPEN];
const base=Array.from({length:164},()=>new Set());
for(const a of dryOpen)for(const b of [...dryOpen,WATER_BANK]){base[a].add(b);base[b].add(a);}
for(const a of [WATER_OPEN,CISTERN_VAULT])for(const b of [WATER_OPEN,CISTERN_VAULT])base[a].add(b);
for(const a of [...dryOpen,WATER_OPEN,WATER_BANK,CISTERN_VAULT]){base[a].add(GALLERY_GUARD);base[GALLERY_GUARD].add(a);}
for(const [a,b] of [[160,161],[162,161],[162,163],[FACADE_BLIND,AIR_VOID],[FACADE_TERRACE,AIR_VOID],[FACADE_TALL_LO,AIR_VOID],[FACADE_TALL_HI,AIR_VOID],[HIGH_OPEN,HIGH_OPEN],[NAVE_COFFER,NAVE_COFFER],[NAVE_COFFER,NAVE_PORTAL],[ARCADE_VOID,AIR_VOID],[AIR_VOID,AIR_VOID],[AIR_VOID,F_SOLID],[F_SOLID,F_SOLID],[WALL,F_SOLID],[WALL,WALL],[BRIDGE_END,BRIDGE_END],[BRIDGE_END,BRIDGE_PORTAL]]){base[a].add(b);base[b].add(a);}
export function faceFits(a,b,d){
  if(d>=4)return a===flipV(b)||a===V_SLAB&&b===VOID_OPEN||a===VOID_OPEN&&b===V_SLAB;
  return a>=10&&a<=15||a===18||a===19?a===flipH(b):!!base[a]?.has(b);
}
export function roofSeat(a,d){return a.volume===V_MASS||!a.roofSpan&&(a.capped&&a.bearingPads!==0||!!(a.sideSeats&1<<d));}
export function accepts(a,b,d){
  const f=a.faces[d],g=b.faces[OPPOSITE[d]];
  if(!faceFits(f,g,d))return false;
  if((f>=10&&f<=15||f===18||f===19||f>=32&&f<48)&&a.outdoor!==b.outdoor)return false;
  if(d<4){const back=OPPOSITE[d],as=!!(a.roofSpan&1<<d),bs=!!(b.roofSpan&1<<back);
    if(as&&!bs&&!roofSeat(b,back)||bs&&!as&&!roofSeat(a,d))return false;
    const pa=!!(a.ports&1<<d),pb=!!(b.ports&1<<OPPOSITE[d]);
    if(pa!==pb&&!(pa?g===GALLERY_GUARD:f===GALLERY_GUARD))return false;
    if(f===GALLERY_GUARD||g===GALLERY_GUARD)return pa!==pb;
    if(f===NAVE_COFFER||f===NAVE_PORTAL)return a.section===b.section;
    // Two coffer/vault sections can merge only at the same structural course;
    // unlike a neutral portal, a capital cannot terminate against a plinth.
    return f!==g||f!==NAVE_COFFER&&f!==CISTERN_VAULT||a.section===b.section&&!!a.uncapped===!!b.uncapped;
  }const [lower,upper]=d===4?[a,b]:[b,a];
  return !(upper.loadFoot&~lower.contactTop)&&(!lower.requiresSky||upper.section==='air');
}
const domains=new Map(),domainKey=(v,air,solid,sky,wet)=>(((v*16+air)*16+solid)*16+(v===V_CISTERN?wet:0))*2+Number(sky);
export const domainFor=(v,air,solid,sky,wet=0)=>domains.get(domainKey(v,air,solid,sky,wet));
// Group prototypes before compiling site domains. No transient per-candidate
// slices or per-state scans of unrelated materials in the worker cold path.
const candidates=new Map();
for(const s of STATES){
  const coarse=s.surface?(s.volume===3?V_BUILT:V_CISTERN):s.volume,key=16*coarse+(coarse>=2?s.airMask:0);
  const mask=f=>s.faces.slice(0,4).reduce((bits,k,d)=>bits|(Number(f(k))<<d),0);
  if(!candidates.has(key))candidates.set(key,[]);
  candidates.get(key).push([s.id,mask(f=>f===WALL),mask(f=>f===WATER_OPEN||f===CISTERN_VAULT),mask(f=>f===WATER_BANK),mask(f=>f===BRIDGE_END),s.requiresSky||s.skyDomain||s.surface]);
}
for(const v of [V_VOID,V_MASS,V_BUILT,V_CISTERN])for(let air=0;air<16;air++)for(let solid=0;solid<16;solid++)if(!(air&solid))for(let wet=0;wet<16;wet++)if(!(wet&(solid|air)))for(let sky=0;sky<2;sky++){
  if(wet&&v!==V_CISTERN)continue;const bits=bitset();
  for(const [id,walls,pool,bank,bridge,needsSky] of candidates.get(16*v+(v>=2?air:0))){
    if(needsSky&&!sky||v>=2&&(solid&~walls)||v===V_CISTERN&&((bank&wet)||(pool&~wet))||v===V_VOID&&(bridge&solid))continue;
    bits[id>>>5]|=1<<(id&31);
  }domains.set(domainKey(v,air,solid,sky,wet),bits);
}
candidates.clear();
// Compile a constructive extension certificate for each material. On either
// vertical side the neutral witness offers a bearing slab (air takes no load).
// On an independent horizontal side the only mandatory safe requests are
// exterior/closed/open. Pick a side witness and take their Cartesian product.
function certify(){let cases=0;
  // Every safe state has a compatible safe neighbour in *every* direction;
  // the Cartesian proof below additionally checks simultaneous requests.
  for(const s of STATES)if(hasBit(SAFE_SKELETON,s.id))for(let d=0;d<6;d++)if(!ARC_ROWS[s.id][d].some((w,i)=>w&SAFE_SKELETON[i]))throw Error(`Unsafe skeleton ${s.name}:${d}`);
  const witnesses=new Map();for(const s of STATES)if(hasBit(SAFE_SKELETON,s.id)&&s.up===s.down)witnesses.set(s.volume+':'+s.faces.slice(0,4).join(','),s.id);
  for(const v of [V_VOID,V_MASS,V_BUILT,V_CISTERN])for(let air=0;air<16;air++)for(let solid=0;solid<16;solid++)if(!(air&solid))for(let wet=0;wet<16;wet++)if(!(wet&(solid|air)))for(let open=0;open<16;open++){
    const bits=domainFor(v,air,solid,false,wet),h=directions.slice(0,4).map(d=>v===V_VOID?AIR_VOID:v===V_MASS?F_SOLID:air&1<<d?ARCADE_VOID:solid&1<<d||!(open&1<<d)?WALL:v===V_CISTERN?(wet&1<<d?WATER_OPEN:WATER_BANK):OPEN_HALL);
    if(v===V_BUILT&&h.every(f=>f===OPEN_HALL))h[0]=ARCH_NARROW;
    const id=witnesses.get(v+':'+h.join(','));if(id===undefined||!hasBit(bits,id))throw Error(`No six-sided safe extension: ${v}/${air}/${solid}/${open}`);
    cases++;
  }return cases;
}
const compiled=[bitset()],rowKey=new Map(),seen=new Map(),ids=STATES.map(()=>new Uint16Array(6));
function rowId(bits){const key=bits.join(',');let id=rowKey.get(key);if(id===undefined){id=compiled.length;rowKey.set(key,id);compiled.push(bits);}return id;}
export const ARC_ROWS=STATES.map((s,i)=>directions.map(d=>{
  const key=d+':'+s.faces[d]+':'+Number(!!(s.roofSpan&1<<d))+':'+Number(d<4&&roofSeat(s,d))+':'+Number(s.outdoor)+':'+Number(!!(s.ports&1<<d))+(d===4?':'+s.contactTop+':'+s.requiresSky:d===5?':'+s.loadFoot+':'+(s.section==='air'):[NAVE_COFFER,NAVE_PORTAL,CISTERN_VAULT].includes(s.faces[d])?':'+s.section+':'+!!s.uncapped:'');let id=seen.get(key);
  if(id===undefined){const bits=bitset();for(const b of STATES)if(accepts(s,b,d))bits[b.id>>>5]|=1<<(b.id&31);id=rowId(bits);seen.set(key,id);}
  ids[i][d]=id;return compiled[id];
}));
export const COMPAT=ARC_ROWS,fits=(a,b,d)=>hasBit(COMPAT[a][d],b);
export const BYTE_ROWS=directions.map(d=>Array.from({length:Math.ceil(STATES.length/8)},(_,g)=>{
  const row=Uint16Array.from({length:8},(_,k)=>ids[g*8+k]?.[d]??0),rep=Array.from(row,(v,k)=>1<<row.indexOf(v));
  const lut=new Uint8Array(256);for(let n=1;n<256;n++){const l=n&-n;lut[n]=lut[n^l]|rep[31-Math.clz32(l)];}return {row,lut};
}));
export const SPARSE_ROWS=compiled.map(a=>{const out=[];for(let i=0;i<WORDS;i++)if(a[i])out.push(i,a[i]);return Uint32Array.from(out);});
export const RULE_STATS={states:STATES.length,words:WORDS,safeExtensions:certify(),profiles:seen.size,unionRows:compiled.length,byteTableBytes:directions.length*Math.ceil(STATES.length/8)*272+compiled.length*WORDS*4+SPARSE_ROWS.reduce((n,x)=>n+x.byteLength,0)};
seen.clear();rowKey.clear();
