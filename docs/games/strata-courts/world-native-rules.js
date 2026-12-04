import { KIT_MODULES, hasWindow } from './kit-catalog.js';
import { FACE, OPPOSITE, rotateMask } from './world-native-grid.js';

// A socket describes the exposed part of a face, not just its walkable bit.
// A wide arcade has no jamb at the opening: it can receive either arch. Two
// dressed arches must have the same section. Flight sockets include headroom.
export const SOCKET = Object.freeze({ WALL:0, VOID:1, ARCH:2, WIDE:3, RAIL:4, CLOSED_FLIGHT:5, OPEN_FLIGHT:6, CANAL:7, CORNICE:8, WINDOW:9, COURT:10, BANK:11, BROAD_ARCH:12, HALF_LEFT:13, HALF_RIGHT:14, WADE:15 });
const { WALL,VOID,ARCH,WIDE,RAIL,CLOSED_FLIGHT,OPEN_FLIGHT,CANAL,CORNICE,WINDOW,COURT,BANK,BROAD_ARCH } = SOCKET;
const accepts = new Uint16Array(16);
function couple(a,b) { accepts[a] |= 1<<b; accepts[b] |= 1<<a; }
for (const a of [WALL,VOID,RAIL,CORNICE,COURT,BANK]) for (const b of [WALL,VOID,RAIL,CORNICE,COURT,BANK]) couple(a,b);
for (const b of [VOID,COURT,BANK]) couple(WINDOW,b);
couple(CANAL,CANAL);couple(SOCKET.WADE,OPEN_FLIGHT);
couple(SOCKET.HALF_LEFT,SOCKET.HALF_RIGHT);
for (const a of [ARCH,BROAD_ARCH,WIDE,CLOSED_FLIGHT,OPEN_FLIGHT]) {
  couple(a,a); couple(a,WIDE);
}
couple(ARCH,CLOSED_FLIGHT); couple(BROAD_ARCH,OPEN_FLIGHT);
export const socketFits = (a,b) => Boolean(accepts[a] & (1<<b));
const enclosed = new Set(['room','hall','arcade','gallery']);
const exterior = new Set(['air','terrace','court','water']);
const vault = s => s.role==='vault-bay'||s.role==='vault-crown';
function sideSocket(a, local) {
  if (a.role==='air') return VOID;
  if (a.role==='water') return a.water & (1<<local) ? (a.style===2?SOCKET.WADE:CANAL) : BANK;
  if (a.role==='roof') return CORNICE;
  if (a.role==='vault-crown') return CORNICE;
  if (a.role==='vault-bay') return local===0||local===3 ? ARCH : WIDE;
  if(a.role==='flight-low') return local===0?SOCKET.HALF_LEFT:local===2?OPEN_FLIGHT:RAIL;
  if(a.role==='flight-mid') return local===2?SOCKET.HALF_RIGHT:local===1?SOCKET.HALF_LEFT:RAIL;
  if(a.role==='flight-high') return local===2?SOCKET.HALF_RIGHT:RAIL;
  if(a.role==='flight-cap') return local===0?OPEN_FLIGHT:RAIL;
  if (a.ports & (1<<local)) {
    if (a.role==='stair'||a.role==='landing') return a.style&1 ? OPEN_FLIGHT : CLOSED_FLIGHT;
    if (['gallery','arcade','court','terrace','bridge'].includes(a.role)) return WIDE;
    return a.style===2 ? BROAD_ARCH : ARCH;
  }
  if (hasWindow(a, local)) return WINDOW;
  if (a.role==='bridge') return RAIL;
  if (a.role==='court'||a.role==='terrace') return COURT;
  if ((a.role==='stair'||a.role==='landing') && a.style&1) return RAIL;
  return WALL;
}
const compiled = new Map();
const stateOf = new Uint16Array(KIT_MODULES.length*4);
function turnPatch(bits,turn) {
  for(let n=0;n<turn;n++) {let b=0;for(let i=0;i<16;i++) if(bits&(1<<i)) b|=1<<(3-(i>>2)+4*(i&3));bits=b;}
  return bits;
}
for (const asset of KIT_MODULES) for (let turn=0;turn<4;turn++) {
  const {role,up,down,support}=asset,contactTop=turnPatch(asset.contactTop,turn),loadFoot=turnPatch(asset.loadFoot,turn);
  const ports=rotateMask(asset.ports,turn), water=rotateMask(asset.water,turn);
  const faces=Array.from({length:4},(_,d)=>sideSocket(asset,(d-turn)&3));
  const anchor = role==='support' && down==='span' ? turn : -1;
  const scenic=rotateMask((anchor>=0 ? 14 : 0) | (asset.lookout && enclosed.has(role) ? 4 : 0),turn);
  const quarter=vault(asset)?turn:-1,subturn=asset.support==='switchback'?turn:-1;
  const skylight=Boolean(asset.hand)||role==='roof'&&asset.style===5;
  const flight = role==='stair'||role==='landing' ? asset.style : -1;
  const openPier = role==='support' && support==='four-column';
  const key=[role,ports,water,...faces,up,down,anchor,contactTop,loadFoot,flight,openPier,scenic,quarter,subturn,skylight].join('/');
  if (!compiled.has(key)) compiled.set(key,{id:compiled.size,role,ports,water,faces,up,down,anchor,contactTop,loadFoot,flight,openPier,scenic,quarter,subturn,skylight,variants:[]});
  const state=compiled.get(key);
  state.variants.push({id:asset.id,turn,style:asset.style,support});
  stateOf[asset.id*4+turn]=state.id;
}
export const STATES=[...compiled.values()];
export const stateForAsset=(id,turn)=>stateOf[id*4+turn];
export const WORDS=Math.ceil(STATES.length/32);
export const bitset = () => new Uint32Array(WORDS);
const setBit = (bits,i) => {bits[i>>>5] |= 1<<(i&31);};
export const hasBit = (bits,i) => Boolean(bits[i>>>5] & 1<<(i&31));
function describeFaces(s) {
  const {role,ports,up,down,quarter,subturn}=s;
  const exposed=exterior.has(role)||s.openPier;
  const seated=up==='bearing'&&down==='load';
  const singleDoor=enclosed.has(role)&&!(ports&(ports-1));
  const sides=s.faces.map((socket,d)=>{
    const bit=1<<d,local=(d-quarter)&3;
    return {
      socket, exposed, seated, acceptsWade:role==='stair',
      needsView:socket===WINDOW||Boolean(s.scenic&bit),
      pocketDoor:singleDoor&&Boolean(ports&bit),
      needsAbutment:s.anchor===d||role==='bridge'&&Boolean(ports&bit),
      vaultPart:quarter>=0?role:null, quarter,
      mateQuarter:quarter>=0&&(local===1||local===2)?(quarter+(local===1?1:3))&3:-1,
    };
  });
  return [...sides,{
    skylight:s.skylight, vault:role==='vault-bay'?quarter:-1,
    halfFlight:up==='half-flight'?subturn:-1,
    fullFlight:up==='flight'?(s.flight<<4)|rotateMask(ports,2):-1,
    bearing:up==='bearing', contact:s.contactTop,
  },{
    air:role==='air', vault:role==='vault-crown'?quarter:-1,
    halfFlight:down==='half-flight'?subturn:-1,
    fullFlight:down==='flight'?(s.flight<<4)|ports:-1,
    load:down==='load', foot:s.loadFoot,
  }];
}
function sideRequirementsMet(a,b) {
  return (a.mateQuarter<0 || (a.vaultPart===b.vaultPart && a.mateQuarter===b.quarter)) &&
    (a.socket!==SOCKET.WADE || b.acceptsWade) &&
    (!a.needsView || b.exposed) && (!a.needsAbutment || b.seated);
}
function sideFits(a,b) {
  // Do not join two one-port enclosed bays into an isolated pocket.
  return socketFits(a.socket,b.socket) && !(a.pocketDoor&&b.pocketDoor) &&
    sideRequirementsMet(a,b) && sideRequirementsMet(b,a);
}
function stackFits(top,bottom) {
  if (top.skylight) return bottom.air;
  if (top.vault>=0||bottom.vault>=0) return top.vault===bottom.vault;
  if (top.halfFlight>=0||bottom.halfFlight>=0) return top.halfFlight===bottom.halfFlight;
  if (top.fullFlight>=0||bottom.fullFlight>=0) return top.fullFlight===bottom.fullFlight;
  return !bottom.load || (top.bearing && (top.contact&bottom.foot)===bottom.foot);
}
const faceDescriptors=STATES.map(describeFaces);
const matchFace=[sideFits,sideFits,sideFits,sideFits,stackFits,(a,b)=>stackFits(b,a)];
export const COMPAT = faceDescriptors.map(faces=>OPPOSITE.map((back,d)=>{
  const bits=bitset();
  for (let b=0;b<faceDescriptors.length;b++) {
    if (matchFace[d](faces[d],faceDescriptors[b][back])) setBit(bits,b);
  }
  return bits;
}));
export const fits=(a,b,d)=>hasBit(COMPAT[a][d],b);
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
for (const s of STATES) if(s.quarter<0 && s.subturn<0) setBit(ALL,s.id);
export const CERTIFICATE=STATES.find(s=>s.openPier).id;

// Clockwise quarters NW, NE, SE, SW. Private pins distinguish even identical
// meshes (the well is four air cells wide); they cannot mate with a different
// corner, level or rotated observation. Only certified whole stamps enter the
// seven-colour macro domain. Their perimeter still uses the ordinary sockets.
export const MOTIFS=['vault','switchback','lightwell','cistern'];
const waterCorner=KIT_MODULES.find(a=>a.role==='water'&&a.water===3).id;
export const COMPOUNDS=MOTIFS.map((_,kind)=>FACE.slice(0,4).map((_,turn)=>{
  const slots=Array.from({length:8},(_,i)=>{
    const q=i&3,upper=i>=4,local=(q-turn)&3;
    let state=0;
    if(kind===0) state=stateForAsset(upper?114:113,q);
    if(kind===1) {
      if(!upper) state=stateForAsset([116,116,117,115][local],(turn+[0,1,2,0][local])&3);
      else if(local===2) state=stateForAsset(118,(turn+2)&3);
    }
    if(kind===3) state=upper?stateForAsset(waterCorner,(q+1)&3):CERTIFICATE;
    return {state,privateFaces:new Uint16Array(6)};
  });
  let connector=2+(kind*4+turn)*32;
  for(let i=0;i<8;i++) for(const d of [1,2,4]) {
    const q=i&3,step=FACE[d],x=Number(q===1||q===2)+step[0],y=(i>>2)+step[1],z=Number(q>=2)+step[2];
    if(x>=2||y>=2||z>=2) continue;
    const j=(y<<2)+(z?3-x:x);
    if(!fits(slots[i].state,slots[j].state,d)) throw Error(`Invalid ${MOTIFS[kind]} join ${i}:${d}`);
    slots[i].privateFaces[d]=connector; slots[j].privateFaces[OPPOSITE[d]]=connector+1;connector+=2;
  }
  return slots;
}));
