import {KIT_MODULES,orient,flipH,flipV,isCoupled,V_VOID,V_MASS,V_BUILT,V_CISTERN,V_UNDERCROFT,ARCADE_VOID,WALL,OPEN_HALL,AIR_VOID,F_SOLID,ARCH_NARROW,WATER_OPEN,V_SLAB,BRIDGE_END,BRIDGE_PORTAL,NAVE_COFFER,CISTERN_VAULT,COURT_OPEN,VOID_OPEN,WATER_BANK,NAVE_PORTAL,GALLERY_GUARD,HIGH_OPEN,FACADE_BLIND,FACADE_TERRACE,FACADE_TALL_LO,FACADE_TALL_HI} from './kit-catalog.js';
import {OPPOSITE,FACE,packTile} from './world-native-grid.js';
import {raycastTile} from './spatial-native.js';
// One common physical channel height in every course. Use all D4 variants of
// each collapsed state, not just its declared sockets: guards, ramps, banks,
// arches and ceilings can occlude a ray through an otherwise compatible face.
export const LIGHT_CHANNEL=2.14;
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
// Both ends of a keyed stair seam use the same height. A ramp changes its
// open volume with elevation; forcing its light rays to run horizontally into
// a tread is not a valid test of whether the two rooms communicate.
export const lightPivot=s=>s.flight===1?2.75:s.flight===2?3.90:s.section==='dome'||s.section==='dome_oculus'?.85:LIGHT_CHANNEL;
export const lightMouth=f=>f===10||f===11?3.35:f>=164&&f<168?2.75:f>=168&&f<172?3.90:LIGHT_CHANNEL;
const throughLight=Uint8Array.from(STATES,s=>{let mask=15;for(const a of s.variants){const word=packTile(a.id,a.turn,0,a.mirror),y=lightPivot(s);
  for(let d=0;d<4;d++)if(mask&1<<d){const [x,,z]=FACE[d],dy=lightMouth(s.faces[d])-y,len=Math.hypot(2,dy);
    if(raycastTile(word,2,y,2,2*x/len,dy/len,2*z/len,len+.00001))mask&=~(1<<d);}}return mask;});
// Floorless terminal crowns at a forest leaf carry no through traffic. Their
// lit chamber is the physically coupled open bay underneath, not the solid
// of the dome at the eye plane. A terminal flight uses its physical ramp to
// its keyed platforms. Neither platform is exempt: other branches may not
// depend on leaf states, and a platform's certified edge cannot enter one.
export const terminalHead=s=>!!s.flight||!s.floorMask&&['dome','dome_oculus','atrium_hi','nave_hi','cistern_oculus','cistern_vault'].includes(s.section);
export const LIT_FACADES=Array.from({length:32},(_,mask)=>{const bits=ALL.slice();for(const s of STATES)if((mask&15)&~throughLight[s.id]&&(!(mask&16)||!terminalHead(s)))bits[s.id>>>5]&=~(1<<(s.id&31));return bits;});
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
  return a>=164&&a<180?a===b:a>=10&&a<=15||a===18||a===19?a===flipH(b):!!base[a]?.has(b);
}
export function roofSeat(a,d){return a.volume===V_MASS||!a.roofSpan&&(a.capped&&a.bearingPads!==0||!!(a.sideSeats&1<<d));}
const wingJoint=f=>f===10||f===11||f===18||f===19||f>=32&&f<48;
export const exteriorVolume=v=>v===V_VOID||v===V_UNDERCROFT;
export function accepts(a,b,d){
  const f=a.faces[d],g=b.faces[OPPOSITE[d]];
  if(!faceFits(f,g,d)||wingJoint(f)&&a.wideSide!==b.wideSide)return false;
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
  // Vault necks and crowns may sit above a wet floor, but have no water plane.
  const coarse=s.surface?(s.volume===3?V_BUILT:V_CISTERN):s.volume===V_CISTERN&&!s.wetMask?V_BUILT:s.volume,key=16*coarse+([V_BUILT,V_CISTERN].includes(coarse)?s.airMask:0);
  const mask=f=>s.faces.slice(0,4).reduce((bits,k,d)=>bits|(Number(f(k))<<d),0);
  if(!candidates.has(key))candidates.set(key,[]);
  candidates.get(key).push([s.id,mask(f=>f===WALL),mask(f=>f===WATER_OPEN||f===CISTERN_VAULT),mask(f=>f===BRIDGE_END),s.requiresSky||s.skyDomain||s.surface]);
}
const materials=[V_VOID,V_MASS,V_BUILT,V_CISTERN,V_UNDERCROFT];
for(const v of materials)for(let air=0;air<16;air++)for(let solid=0;solid<16;solid++)if(!(air&solid))for(let wet=0;wet<16;wet++)if(!(wet&(solid|air)))for(let sky=0;sky<2;sky++){
  if(wet&&v!==V_CISTERN)continue;const bits=bitset(),room=v===V_BUILT||v===V_CISTERN;
  for(const [id,walls,pool,bridge,needsSky] of candidates.get(16*v+(room?air:0))){
    if(needsSky&&!sky||room&&(solid&~walls)||v===V_CISTERN&&pool!==wet||v===V_VOID&&(bridge&solid))continue;
    bits[id>>>5]|=1<<(id&31);
  }domains.set(domainKey(v,air,solid,sky,wet),bits);
}
candidates.clear();
// Each macro neighbourhood has a bearing witness for every combination of
// independent open/closed horizontal requests. Air and mass take no requests.
const contexts=new Uint8Array(16**3),extensions=new Int16Array((V_UNDERCROFT+1)*256*16);
for(let context=0;context<256;context++){
  const masks=[0,0,0,0];
  for(let d=0;d<4;d++)masks[(context>>2*d)&3]|=1<<d;
  const [air,solid,,wet]=masks;
  contexts[air|solid<<4|wet<<8]=context;
}
export const extensionFor=(v,air,solid,wet,open)=>extensions[(v*256+contexts[air|solid<<4|wet<<8])*16+open];
function certify(){
  let cases=0;
  for(const s of STATES)if(hasBit(SAFE_SKELETON,s.id))for(let d=0;d<6;d++)if(!ARC_ROWS[s.id][d].some((w,i)=>w&SAFE_SKELETON[i]))throw Error(`Unsafe skeleton ${s.name}:${d}`);
  const witnesses=new Map();
  for(const s of STATES){
    const air=s.volume===V_VOID,vertical=air?VOID_OPEN:V_SLAB,load=air?0:15;
    if(hasBit(SAFE_SKELETON,s.id)&&!s.requiresSky&&(!air||s.section==='air')&&s.up===vertical&&s.down===vertical&&s.loadFoot===load&&s.contactTop===load)
      witnesses.set(s.volume+':'+s.faces.slice(0,4).join(','),s.id);
  }
  // Collect the actual witness states used by each directed request. A fixed
  // neighbour must accept ALL witnesses for at least one request in that class.
  const classes=directions.map(()=>materials.map(()=>materials.map(()=>[new Set(),new Set()])));
  const materialIndex=v=>v===V_UNDERCROFT?4:v===V_CISTERN?3:v;
  const groups=(d,v,neighbor)=>classes[d][materialIndex(v)][materialIndex(neighbor)];
  for(let context=0;context<256;context++){
    const around=[0,1,2,3].map(d=>materials[(context>>2*d)&3]);
    let air=0,solid=0,wet=0;
    for(let d=0;d<4;d++){
      if(around[d]===V_VOID)air|=1<<d;
      if(around[d]===V_MASS)solid|=1<<d;
      if(around[d]===V_CISTERN)wet|=1<<d;
    }
    for(const v of materials)for(let open=0;open<16;open++){
      const h=around.map((neighbor,d)=>{
        if(exteriorVolume(v))return AIR_VOID;
        if(v===V_MASS)return F_SOLID;
        if(neighbor===V_VOID)return ARCADE_VOID;
        if(v===V_CISTERN&&neighbor===V_CISTERN)return WATER_OPEN;
        if(neighbor===V_MASS||!(open&1<<d))return WALL;
        return v===V_BUILT?OPEN_HALL:neighbor===V_CISTERN?WATER_OPEN:WATER_BANK;
      });
      // An all-open dry bay needs jambs to carry its own roof. A wet one
      // uses the catalog's seated pool arcade for the same purpose.
      if(v===V_BUILT&&h.every(f=>f===OPEN_HALL))h[0]=ARCH_NARROW;
      const id=witnesses.get(v+':'+h.join(','));
      if(id===undefined||!hasBit(domainFor(v,air,solid,false,wet),id)||!hasBit(LIT_FACADES[v===V_MASS?0:exteriorVolume(v)?15:air|(open&~solid)|(v===V_CISTERN?wet:0)],id))throw Error(`No six-sided safe extension: ${v}/${context}/${open}`);
      extensions[(v*256+context)*16+open]=id;cases++;
      for(let d=0;d<4;d++){
         groups(d,v,around[d])[open>>d&1].add(id);
         if(around[d]===V_VOID)groups(d,v,V_UNDERCROFT)[open>>d&1].add(id);
       }
    }
  }
  // True air may not carry any occupied storey. Re-entering voids instead
  // have a separate, certified four-pad undercroft, including at a seam.
  // Every legal wet↔dry and undercroft vertical pair contributes two rows.
  let verticalCases=0;
  for(const v of materials){
    const id=extensionFor(v,0,0,0,0);
    for(const neighbor of materials)for(const d of [4,5]){
      if((d===4?v:neighbor)===V_VOID&&(d===4?neighbor:v)!==V_VOID)continue;
      verticalCases++;for(const group of groups(d,v,neighbor))group.add(id);
    }
  }
  function commonRow(states,d){
    if(!states.size)return bitset();
    const bits=ALL.slice();
    const rows=new Set(Array.from(states,s=>ARC_ROWS[s][d]));
    for(const row of rows)for(let w=0;w<WORDS;w++)bits[w]&=row[w];
    return bits;
  }
  const requests=[],outward=[];
  for(const d of directions){
    requests[d]=[];outward[d]=[];
    for(const v of materials){
      requests[d][v]=[];outward[d][v]=[];
      for(const neighbor of materials){
        const rows=groups(d,v,neighbor).map(states=>commonRow(states,d));
        const back=OPPOSITE[d];
        for(let open=0;open<2;open++)for(const id of groups(back,neighbor,v)[open]){
          if(!hasBit(rows[open],id))throw Error(`Incompatible witnesses: ${v}/${neighbor}/${d}/${open}`);
        }
        requests[d][v][neighbor]=rows[1];
        const reverse=groups(back,neighbor,v).map(states=>commonRow(states,back));
        outward[d][v][neighbor]=SAFE_OUTWARD_MASK[d].map((w,i)=>w&(reverse[0][i]|reverse[1][i]));
      }
    }
  }
  return {cases,verticalCases,requests,outward};
}
const compiled=[bitset()],rowKey=new Map(),seen=new Map(),ids=STATES.map(()=>new Uint16Array(6));
function rowId(bits){const key=bits.join(',');let id=rowKey.get(key);if(id===undefined){id=compiled.length;rowKey.set(key,id);compiled.push(bits);}return id;}
export const ARC_ROWS=STATES.map((s,i)=>directions.map(d=>{
  const key=d+':'+s.faces[d]+':'+(wingJoint(s.faces[d])?s.wideSide:-1)+':'+Number(!!(s.roofSpan&1<<d))+':'+Number(d<4&&roofSeat(s,d))+':'+Number(s.outdoor)+':'+Number(!!(s.ports&1<<d))+(d===4?':'+s.contactTop+':'+s.requiresSky:d===5?':'+s.loadFoot+':'+(s.section==='air'):[NAVE_COFFER,NAVE_PORTAL,CISTERN_VAULT].includes(s.faces[d])?':'+s.section+':'+!!s.uncapped:'');let id=seen.get(key);
  if(id===undefined){const bits=bitset();for(const b of STATES)if(accepts(s,b,d))bits[b.id>>>5]|=1<<(b.id&31);id=rowId(bits);seen.set(key,id);}
  ids[i][d]=id;return compiled[id];
}));
export const COMPAT=ARC_ROWS,fits=(a,b,d)=>hasBit(COMPAT[a][d],b);
export const BYTE_ROWS=directions.map(d=>Array.from({length:Math.ceil(STATES.length/8)},(_,g)=>{
  const row=Uint16Array.from({length:8},(_,k)=>ids[g*8+k]?.[d]??0),rep=Array.from(row,(v,k)=>1<<row.indexOf(v));
  const lut=new Uint8Array(256);for(let n=1;n<256;n++){const l=n&-n;lut[n]=lut[n^l]|rep[31-Math.clz32(l)];}return {row,lut};
}));
export const SPARSE_ROWS=compiled.map(a=>{const out=[];for(let i=0;i<WORDS;i++)if(a[i])out.push(i,a[i]);return Uint32Array.from(out);});
const extension=certify();
export const EXTENSION_OPEN=extension.requests,EXTENSION_OUTWARD=extension.outward;
export const RULE_STATS={states:STATES.length,words:WORDS,safeExtensions:extension.cases,verticalMaterialPairs:extension.verticalCases,profiles:seen.size,unionRows:compiled.length,byteTableBytes:directions.length*Math.ceil(STATES.length/8)*272+compiled.length*WORDS*4+SPARSE_ROWS.reduce((n,x)=>n+x.byteLength,0)};
seen.clear();rowKey.clear();
