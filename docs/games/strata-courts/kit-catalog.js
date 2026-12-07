// Authored in a 4 m bay, in N,E,S,W,up,down order. All dimensions in metres.
export const KIT_DECK=.55,KIT_WATER=.42,KIT_WATER_BED=0,ARCH_RADIUS=1.10,BROAD_RADIUS=1.15,ARCH_SHOULDER=.27,ARCH_RING=.26,PARAPET=.96,WALL_THICK=.40,FLIGHT_WIDTH=2.8,FLIGHT_CHEEK=.26;
// Four coarse materials; 3/4 are *solved surface recipes*, not macro labels.
export const V_VOID=0,V_MASS=1,V_BUILT=2,V_COURT_FLOOR=3,V_COURT_WATER=4,V_CISTERN=5,V_UNDERCROFT=6;
export const ARCADE_VOID=0,WALL=1,OPEN_HALL=2,AIR_VOID=3,F_SOLID=4,ARCH_NARROW=5,WATER_OPEN=6,V_SLAB=7,
  BRIDGE_END=8,BRIDGE_PORTAL=9,STAIR_MID_OUT=10,STAIR_MID_IN=11,STAIR_TOP_OUT=12,STAIR_TOP_IN=13,STAIR_FOOT_OUT=14,STAIR_FOOT_IN=15,
  NAVE_COFFER=16,CISTERN_VAULT=17,CROWN_OUT=18,CROWN_IN=19,COURT_OPEN=20,VOID_OPEN=21,WATER_BANK=22,NAVE_PORTAL=23,GALLERY_GUARD=24,HIGH_OPEN=26,FACADE_BLIND=27,FACADE_TERRACE=28,FACADE_TALL_LO=29,FACADE_TALL_HI=30;
export const APPROACH_START=160,APPROACH_IN=161,APPROACH_OUT=162,APPROACH_SEAT=163;
export const exteriorFace=f=>f===ARCADE_VOID||f>=FACADE_BLIND&&f<=FACADE_TALL_HI;
// Each oriented vertical contract occupies eight words: N/E/S/W times two polarities.
export const STAIR_HEADROOM_LO=32,STAIR_HEADROOM_HI=40,DOUBLE_NAVE=48,CISTERN_STACK=56,ATRIUM_STACK=72;
const pierKey=v=>v>=112&&v<144;
export const WIDE_SIDE=164,BRIDGE_ARCH_SEAT=200;
const wideKey=f=>f>=WIDE_SIDE&&f<WIDE_SIDE+16,bridgeKey=f=>f>=200&&f<208;
const directional=v=>v>=32&&v<104||pierKey(v)||v>=144&&v<160||bridgeKey(v);
export const flipV=f=>directional(f)?f^1:f,flipH=f=>f>=10&&f<=15||f===18||f===19?f^1:f;
export const isCoupled=f=>f>=8&&f<=16||f===23||f===26||f===18||f===19||directional(f)||wideKey(f)||f>=160&&f<=163;
export const SOCKET_NAMES=['ARCADE_VOID','WALL','OPEN_HALL','AIR_VOID','F_SOLID','ARCH_NARROW','WATER_OPEN','V_SLAB','BRIDGE_END','BRIDGE_PORTAL','STAIR_MID_OUT','STAIR_MID_IN','STAIR_TOP_OUT','STAIR_TOP_IN','STAIR_FOOT_OUT','STAIR_FOOT_IN','NAVE_COFFER','CISTERN_VAULT','STAIR_CROWN_OUT','STAIR_CROWN_IN','COURT_OPEN','VOID_OPEN','WATER_BANK','NAVE_PORTAL','GALLERY_GUARD',null,'HIGH_OPEN','FACADE_BLIND','FACADE_TERRACE','FACADE_TALL_LO','FACADE_TALL_HI'];
export function socketName(f){if(bridgeKey(f))return `BRIDGE_ARCH_SEAT_${(f>>1)&3}_${f&1?'IN':'OUT'}`;if(wideKey(f))return `WIDE_STAIR_JOIN_${1+((f-164)>>2)}_${f&3}`;if(f>=160)return ['APPROACH_START','APPROACH_IN','APPROACH_OUT','APPROACH_SEAT'][f-160];if(!directional(f))return SOCKET_NAMES[f];if(f>=152)return `TALL_LOGGIA_${(f>>1)&3}_${f&1?'IN':'OUT'}`;if(f>=144)return `NAVE_GATE_${(f>>1)&3}_${f&1?'IN':'OUT'}`;if(pierKey(f))return `CISTERN_PIER_${f>=128?'VAULT':'LO'}_${(f>>1)&7}_${f&1?'IN':'OUT'}`;const family=['STAIR_HEADROOM_LO','STAIR_HEADROOM_HI','DOUBLE_NAVE','CISTERN_LO','CISTERN_VAULT_HI','ATRIUM_1','ATRIUM_2','ATRIUM_3','ATRIUM_4'][(f-32)>>3];return `${family}_${(f>>1)&3}_${f&1?'IN':'OUT'}`;}
export const FACE_CORNERS=[[0,1],[1,3],[2,3],[0,2]],transformDir=(d,r,m=0)=>d<4?((m?-d:d)+r)&3:d;
export function transformPorts(bits,r,m=0){let out=bits&48;for(let i=0;i<4;i++)if(bits&1<<i)out|=1<<transformDir(i,r,m);return out;}
function tr(h,r,m){const a=[];for(let d=0;d<4;d++)a[transformDir(d,r,m)]=h[d];return a;}
const four=f=>[f,f,f,f],mask=(h,f)=>h.reduce((n,k,d)=>n|(Number(k===f)<<d),0),list=[],recipeKeys=new Set();
function add(volume,role,section,h,up=V_SLAB,down=V_SLAB,extra={}){
  const head=['nave_hi','cistern_vault','cistern_oculus','atrium_hi','atrium_mid','dome','dome_oculus'].includes(section),flight=extra.flight&&!extra.outdoor;
  const lips=h.map(f=>(head||flight)&&[OPEN_HALL,ARCH_NARROW,WATER_OPEN,WATER_BANK,CISTERN_VAULT].includes(f));
  // The receiving void owns a masonry spandrel only when its neighbour has
  // a walk surface. Two floorless upper bays instead choose a *mutual* high
  // opening. No floating rail between voids, no unguarded balcony ledge.
  const patterns=new Set();for(const connect of head?[0,1,5,15]:[0]){
    const sides=h.map((f,d)=>lips[d]?(connect&1<<d?HIGH_OPEN:GALLERY_GUARD):f),signature=sides.join(',');
    if(patterns.has(signature))continue;patterns.add(signature);
    const key=[role,section,signature,up,down,JSON.stringify(extra)].join('/');if(recipeKeys.has(key))continue;recipeKeys.add(key);list.push({id:list.length,volume,name:role+'/'+list.length,role,section,flight:0,pier:false,seatFace:null,seats:0,outdoor:false,axis:section.startsWith('nave_')||section.startsWith('cistern_')?0:h[0]===ARCH_NARROW&&h[2]===ARCH_NARROW?0:h[1]===ARCH_NARROW&&h[3]===ARCH_NARROW?1:null,faces:[...sides,up,down],requiresSky:false,airMask:h.reduce((bits,f,d)=>bits|(Number(exteriorFace(f))<<d),0),...extra});}
}
add(V_VOID,'air','air',four(AIR_VOID),VOID_OPEN,VOID_OPEN);add(V_MASS,'solid','mass',four(F_SOLID));
// Independent safe requests on four sides, factored into D4 orbits. This is
// the constructive boundary witness, not a weighted architectural fallback.
function orbits(alphabet,visit){for(let n=0;n<alphabet.length**4;n++){
  const h=four(0).map((_,d)=>alphabet[Math.floor(n/alphabet.length**d)%alphabet.length]),code=h.join(',');
  if(Array.from({length:8},(_,i)=>tr(h,i&3,i>>2).join(',')).every(k=>k>=code))visit(h);
}}
orbits([ARCADE_VOID,WALL,OPEN_HALL,ARCH_NARROW],h=>{
  const arch=h.includes(ARCH_NARROW),exposed=h.includes(ARCADE_VOID);
  add(V_BUILT,exposed?'court_arch':arch?'arch_hall':'corridor',exposed?'arcade':arch?'gallery':'open_hall',h,V_SLAB,V_SLAB,{basis:true});
});
orbits([ARCADE_VOID,WALL,WATER_OPEN,WATER_BANK],h=>{add(V_CISTERN,'water_vault','water',h,V_SLAB,V_SLAB,{basis:true});if(h.every(f=>f===WATER_OPEN||f===WATER_BANK))add(V_CISTERN,'pool_arcade','water',h,V_SLAB,V_SLAB,{seatFace:0});add(V_COURT_WATER,'court_water','court_water',h,VOID_OPEN,V_SLAB,{surface:true});});
orbits([ARCADE_VOID,WALL,COURT_OPEN],h=>{add(V_COURT_FLOOR,'court_floor','court_floor',h,VOID_OPEN,V_SLAB,{surface:true});});
for(const h of [four(OPEN_HALL),[ARCADE_VOID,OPEN_HALL,OPEN_HALL,OPEN_HALL],[WALL,OPEN_HALL,OPEN_HALL,OPEN_HALL]])add(V_BUILT,'skylight_hall','skylight',h,VOID_OPEN,V_SLAB,{requiresSky:true});
add(V_VOID,'bridge_straight','bridge',[BRIDGE_END,AIR_VOID,BRIDGE_END,AIR_VOID],VOID_OPEN,VOID_OPEN);
for(const h of [[9,2,2,2],[9,1,2,1],[9,0,2,2],[9,5,5,5]])add(V_BUILT,'bridge_portal','bridge_portal',h,V_SLAB,V_SLAB,{airMask:1|mask(h,ARCADE_VOID)});
// A real ramp occupies two horizontal bays and both head cells. The crowns
// are constrained horizontally as well, so two colliding flights cannot swap
// their upper exits. A low landing has a reciprocal dry foot socket.
for(const sides of [[1,1],[2,2],[0,1]]){
  const [a,b]=sides;
  add(V_BUILT,'stair_in_lo','flight',[10,a,14,b],32,V_SLAB,{flight:1});
  add(V_BUILT,'stair_in_hi','flight',[1,a,11,b],40,V_SLAB,{flight:2});
  add(V_BUILT,'stair_head_lo','flight',[18,a,1,b],V_SLAB,33,{flight:3});
  add(V_BUILT,'stair_head_hi','flight',[12,a,19,b],V_SLAB,41,{flight:4});
}
// Outdoor flights transmit their load along the cheeks to two anchored dry
// platforms; a headroom reservation is not a floor or a freestanding pillar.
for(const [role,h,up,down,flight] of [
  ['stair_court_lo',[10,3,14,3],32,VOID_OPEN,1],['stair_court_hi',[3,3,11,3],40,VOID_OPEN,2],
  ['stair_court_head_lo',[18,3,3,3],VOID_OPEN,33,3],['stair_court_head_hi',[12,3,19,3],VOID_OPEN,41,4]
])add(V_VOID,role,'flight',h,up,down,{flight,outdoor:true});
// Buildable terrace boundary: a lower ramp may bear on underlying masonry,
// with open sky above its two reserved heads. It is not a painted roof prop.
for(const sides of [[1,1],[27,1],[27,27],[24,1],[24,24]]){
  const [a,b]=sides;add(V_BUILT,'stair_terrace_lo','flight',[10,a,14,b],32,V_SLAB,{flight:1,outdoor:true,skyDomain:true});
  add(V_BUILT,'stair_terrace_hi','flight',[1,a,11,b],40,V_SLAB,{flight:2,outdoor:true,skyDomain:true});
}
for(const h of [[15,2,2,2],[15,1,2,1],[15,27,2,2]])add(V_BUILT,'platform_terrace','platform',h,V_SLAB,V_SLAB,{outdoor:true,seats:8});
// A stair can turn onto or away from a suspended bridge. Each attached span
// must continue monotonically to its OWN masonry abutment: joining two ramps
// or two floating landings cannot support either one. Opposite mouths can
// close through any number of straight pieces, never an authored floor plan.
for(const mouth of [STAIR_FOOT_IN,STAIR_TOP_IN])for(const h of [[mouth,3,160,3],[mouth,160,3,3]])
  add(V_VOID,'bridge_landing','platform',h,VOID_OPEN,VOID_OPEN,{bridgeLanding:true,outdoor:true});
add(V_VOID,'bridge_approach','bridge',[161,3,162,3],VOID_OPEN,VOID_OPEN,{approach:true});
for(const h of [[163,2,2,2],[163,1,2,1],[163,27,2,2],[163,5,5,5]])add(V_BUILT,'bridge_abutment','bridge_portal',h,V_SLAB,V_SLAB,{airMask:1|mask(h,27)});
for(const mouth of [STAIR_FOOT_IN,STAIR_TOP_IN])for(const h of [[mouth,2,2,2],[mouth,1,2,1],[mouth,0,2,2]])add(V_BUILT,'platform_court','platform',h,V_SLAB,V_SLAB,{outdoor:true,airMask:1|mask(h,ARCADE_VOID),seats:8});
for(const mouth of [STAIR_FOOT_IN,STAIR_TOP_IN])for(const h of [[mouth,2,2,2],[mouth,1,2,1],[mouth,0,2,2],[mouth,5,2,5]])add(V_BUILT,'platform_in','platform',h,V_SLAB,V_SLAB,{seats:8});
for(const h of [[15,2,13,2],[15,13,2,2]])add(V_BUILT,'platform_chain_landing','platform',h,V_SLAB,V_SLAB,{sharedLanding:true,seats:10});
// Counter sockets forbid extending an atrium past five levels. The wave can
// stop at ANY admissible level (2..5), not at a macro-authored roof height.
const dryFaces=[[16,5,16,5],[16,5,16,2]],wetFaces=[[17,6,17,6],[17,1,17,1],[0,6,17,6],[17,22,17,22],[17,6,17,22],[0,6,17,22]],courtFaces=[[2,2,2,2],[0,2,2,2],[5,2,5,2]];
for(const h of dryFaces){add(V_BUILT,'tall_arcade_lo','nave_lo',h,DOUBLE_NAVE);add(V_BUILT,'tall_arcade_hi','nave_hi',h,V_SLAB,DOUBLE_NAVE+1);}
for(const h of [[23,5,5,5],[23,2,2,2],[23,5,0,5],[23,0,5,1]]){
  add(V_BUILT,'nave_portal_lo','nave_lo',h,144,V_SLAB,{terminal:true});
  add(V_BUILT,'nave_portal_hi','nave_hi',h,V_SLAB,145,{terminal:true});
}
for(const h of [[5,0,5,1],[5,0,5,2],[5,1,5,1]])add(V_BUILT,'cloister',h[1]===0?'arcade':'gallery',h,V_SLAB,V_SLAB,{axis:0});
for(const h of wetFaces){
  add(V_CISTERN,'cistern_tall_lo','cistern_lo',h,CISTERN_STACK);
  add(V_CISTERN,'cistern_tall_hi','cistern_vault',h,V_SLAB,CISTERN_STACK+1);
  add(V_CISTERN,'cistern_vault_neck','cistern_vault',h,CISTERN_STACK+8,CISTERN_STACK+1,{uncapped:true});
  add(V_CISTERN,'cistern_lantern','cistern_oculus',h,VOID_OPEN,CISTERN_STACK+9,{requiresSky:true});
}
// A keyed pier belongs to ONE local corner in a sparse bay. The complete D4
// frame, not just the vault axis, must agree for its plinth, shaft and capital.
for(const h of [[17,6,17,6],[17,22,17,6]]){
  add(V_CISTERN,'cistern_pier_base','cistern_lo',h,112,V_SLAB,{pier:true});
  add(V_CISTERN,'cistern_pier_cap','cistern_vault',h,V_SLAB,113,{pier:true});
  add(V_CISTERN,'cistern_pier_neck','cistern_vault',h,128,113,{pier:true,uncapped:true});
  add(V_CISTERN,'cistern_pier_oculus','cistern_oculus',h,VOID_OPEN,129,{pier:true,requiresSky:true});
}
for(const h of courtFaces){
  add(V_BUILT,'atrium_floor','atrium_lo',h,ATRIUM_STACK);
  for(let n=0;n<4;n++){const incoming=ATRIUM_STACK+8*n+1;
    add(V_BUILT,'atrium_crown','atrium_hi',h,V_SLAB,incoming);
    if(n<3)add(V_BUILT,'atrium_void','atrium_mid',h,incoming+7,incoming);
  }
}
// Different faces must be different solutions: this distinction survives
// the word codec, D4 action, collision, diagnostics and the GPU recipe.
// A single owner on the exterior side, never two half-walls stacked together.
for(const a of list.slice())if(a.faces.slice(0,4).includes(ARCADE_VOID)){
  const h=a.faces.slice(0,4),both=a.section!=='flight'&&a.volume>=V_BUILT;
  for(const skin of both?[FACADE_BLIND,FACADE_TERRACE]:[FACADE_BLIND]){
    const faces=[...h.map(f=>f===ARCADE_VOID?skin:f),a.faces[4],a.faces[5]],id=list.length;
    list.push({...a,id,name:a.role+'/'+id,faces,skin,basis:false});
  }
}
for(const h of [[29,5,2,5],[29,2,2,2],[29,1,2,5]]){
  add(V_BUILT,'loggia_lo','atrium_lo',h,152,V_SLAB);
  add(V_BUILT,'loggia_hi','atrium_hi',h.map(f=>f===29?30:f),V_SLAB,153);
}
// Both stair wings choose the same uphill direction and phase at their open side.
// D4 reflection supplies the opposite wing; it is not a second mirrored mesh.
for(const [n,h,up,down] of [[1,[10,164,14,1],32,V_SLAB],[2,[1,168,11,1],40,V_SLAB],[3,[18,172,1,1],V_SLAB,33],[4,[12,176,19,1],V_SLAB,41]])
  add(V_BUILT,'wide_stair_'+n,'flight',h,up,down,{flight:n,wide:true});
for(const s of ['dome','dome_oculus'])for(const h of [[5,2,5,2],[5,1,5,1],[0,2,5,2],[2,2,2,2]])
  add(V_BUILT,s,s,h,VOID_OPEN,ATRIUM_STACK+1,{requiresSky:true});
add(V_UNDERCROFT,'undercroft','undercroft',four(AIR_VOID));
add(V_UNDERCROFT,'bridge_arch','bridge_arch',four(AIR_VOID),BRIDGE_ARCH_SEAT,V_SLAB);
add(V_VOID,'arch_bridge_deck','bridge',[BRIDGE_END,AIR_VOID,BRIDGE_END,AIR_VOID],VOID_OPEN,BRIDGE_ARCH_SEAT+1,{archDeck:true});
export const KIT_RECIPES=list;
const walkFace=f=>[OPEN_HALL,ARCH_NARROW,WATER_OPEN,WATER_BANK,COURT_OPEN,NAVE_COFFER,NAVE_PORTAL,CISTERN_VAULT,BRIDGE_END,BRIDGE_PORTAL,160,161,162,163,STAIR_FOOT_IN,STAIR_TOP_IN].includes(f);
export function orient(a,r=0,m=0){
  const dir=transformDir(0,r,m),faces=tr(a.faces,r,m),airMask=transformPorts(a.airMask,r,m),{volume:v,section,flight}=a;
  for(const d of [4,5]){const k=a.faces[d];faces[d]=pierKey(k)?(k&~15)+r*4+m*2+(k&1):directional(k)?(k&~7)+dir*2+(k&1):k;}
  const cap=section==='dome'||section==='dome_oculus'||section==='nave_hi'||section==='atrium_mid'||section==='atrium_hi'||section==='cistern_vault'||section==='cistern_oculus';
  const wideSide=a.wide?transformDir(1,r,m):-1;
  if(a.wide)faces[wideSide]=WIDE_SIDE+4*(flight-1)+dir;
  const floorMask=section==='air'||section==='mass'||v===V_UNDERCROFT||cap||flight===3?0:15,wetMask=v===V_COURT_WATER||v===V_CISTERN?floorMask:0;
  let ports=0;for(let d=0;d<4;d++)if(floorMask&&walkFace(faces[d]))ports|=1<<d;
  if(flight)ports=transformPorts([0,5,4,0,1][flight],r,m)|(a.wide&&flight<3?1<<wideSide:0);
  const walkPorts=ports|(flight===2?16:flight===4?32:0),lanes=faces.slice(0,4).map((_,d)=>ports&1<<d?3:0),up=faces[4],down=faces[5];
  // A floor or roof plate is a continuous contact surface; an uncapped
  // shaft is not. At a hollow joint only authored masonry returns / piers
  // can carry the next storey. A columnless roof plate needs two side seats.
  const sideSeats=transformPorts(a.seats,r,m)|faces.slice(0,4).reduce((bits,f,d)=>bits|([ARCADE_VOID,FACADE_BLIND,FACADE_TALL_LO,FACADE_TALL_HI,WALL,ARCH_NARROW,BRIDGE_PORTAL,APPROACH_SEAT,NAVE_PORTAL,GALLERY_GUARD].includes(f)||a.seatFace!==null&&transformDir(a.seatFace,r,m)===d?1<<d:0),0);
  let bearingPads=v===V_MASS||v===V_UNDERCROFT||section==='dome'||section==='dome_oculus'?15:0;for(let d=0;d<4;d++)if(sideSeats&1<<d)for(const q of FACE_CORNERS[d])bearingPads|=1<<q;
  if(a.pier){const corner=[[0,1],[1,3],[3,2],[2,0]][r][m];bearingPads|=1<<corner;}
  // Stair side returns support the indoor top plate. The ramp itself is not
  // a solid column through its reserved upper air; outdoor flights are spans.
  const capped=v!==V_VOID&&!a.surface&&(up===V_SLAB||a.requiresSky),roofSpan=capped&&!bearingPads?transformPorts(5,r,m):0;
  // At the low mouth the paired wings join into a continuous .60 m lintel;
  // the upper foot spandrel bears on it without closing the walking seam.
  const footLintel=a.wide&&flight===1?FACE_CORNERS[transformDir(2,r,m)].reduce((bits,q)=>bits|1<<q,0):0;
  const loadFoot=a.archDeck?15:v===V_VOID?0:down===V_SLAB?15:a.pier?1<<[[0,1],[1,3],[3,2],[2,0]][r][m]:bearingPads,contactTop=v===V_VOID||a.surface||a.requiresSky?0:capped?15:bearingPads|footLintel;
  return {...a,faces,dir,wideSide,airMask,floorMask,floorComponents:floorMask?[floorMask]:[],wetMask,ports,walkPorts,lanes,up,down,
    loadFoot,contactTop,bearingPads,sideSeats,capped,roofSpan,anchorMask:section==='bridge'?a.approach?transformPorts(4,r,m):ports:a.bridgeLanding?mask(faces,160):0,
    support:v===V_VOID?(section==='bridge'||flight?'span':'none'):'bearing',style:section,form:section};
}
export const KIT_MODULES=/* @__PURE__ */Object.freeze(list.map(a=>Object.freeze(orient(a)))),KIT_CATALOG=KIT_MODULES;
