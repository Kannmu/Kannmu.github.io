import { KIT_MODULES } from './kit-catalog.js';
import { SIZE, FACE, cellIndex, packTile, tileId, tileTurn } from './world-native-grid.js';
import { at, unit, mod, seedWord } from './world-native-hash.js';
import { STATES, CERTIFICATE } from './world-native-rules.js';
import { macroField, MACRO_NAMES, influence } from './world-native-macro.js';
import { selectSpawn } from './world-native-spawn.js';
import { structuralWave } from './world-native-support.js';
export { decodeTile } from './world-native-codec.js';

const color=(x,y,z)=>mod(mod(x,4)+2*mod(y,4)+3*mod(z,4),4);
const degree=Array.from({length:16},(_,i)=>i.toString(2).replaceAll('0','').length);
const certificateForPorts=Array.from({length:16},(_,ports)=>ports ? STATES.find(s=>s.role==='terrace' && s.ports===ports).id : CERTIFICATE);
const stateOf=KIT_MODULES.map(a=>Array.from({length:4},(_,turn)=>STATES.find(s=>s.variants.some(v=>v.id===a.id && v.turn===turn))?.id));
export const stateForTile=word=>stateOf[word ? tileId(word) : 0][tileTurn(word)];
// Matching trim on adjacent bays: intermediate moldings mate to either end.
// This also gives every multi-style family a common extension (style 1).
const TRIM=Array.from({length:1+Math.max(...KIT_MODULES.map(a=>a.style))},(_,style)=> style===0?~4:style===2?~1:-1);
const trimRoles=new Set(['gallery','hall','room','arcade','terrace','court']);
const roleWeight={air:90, roof:3.5, water:4, stair:72, landing:72, bridge:12, mass:2, support:1.9};
const weights=MACRO_NAMES.map((_,macro)=>Float64Array.from(STATES,s=>{
  const base=roleWeight[s.role]??[1,.12,1.3,1.7,2.1][degree[s.ports]];
  return base*(.82+.18*influence(s.role==='mass'?'solid':s.role,macro));
}));
function context(seed,cx,cy,cz) {
  const word=seedWord(seed), ox=cx*SIZE,oy=cy*SIZE,oz=cz*SIZE;
  // Keys are relative to the request, not 32-bit world positions. The seven
  // structural ranks cost <=12 cells of halo; detail adds <=3 more.
  const memo=fn=>{
    const cache=new Map();
    return (x,y,z)=>{
      const key=x-ox+64 + 128*(z-oz+64+128*(y-oy+64));
      if(!cache.has(key)) cache.set(key,fn(x,y,z));
      return cache.get(key);
    };
  };
  const macro=macroField(word), macroAt=(x,y,z)=>macro.get(Math.floor(x/8),Math.floor(y/8),Math.floor(z/8));
  const stats={observations:0,domainIntersections:0,detailObservations:0,macroObservations:0,states:STATES.length};
  const seats=new Map();
  const key2=(x,z)=>x-ox+64+128*(z-oz+64);
  function seat(x,z) {
    const k=key2(x,z);
    if(!seats.has(k)) {
      const potential=unit(at(word,Math.floor(x/4),0,Math.floor(z/4),48521));
      seats.set(k,.65*potential+.35*unit(at(word,x,0,z,78539))>=.35);
    }
    return seats.get(k);
  }
  // A certificate field is a proof of extension, not a placed room or route.
  // Its vertical loads are compatible by column; both endpoints of a provisional
  // horizontal aperture read the same edge hash. Re-observation may replace it
  // with any viable socket profile, including a flight, span or empty volume.
  const certificate=memo((x,y,z)=>{
    if(!seat(x,z)) return 0;
    let ports=0;
    for(let d=0;d<4;d++) {
      const [dx,,dz]=FACE[d],nx=x+dx,nz=z+dz;
      if(!seat(nx,nz)) continue;
      const edge=at(word,Math.min(x,nx),y,Math.min(z,nz),dx?59813:89521);
      if(unit(edge)<.73) ports|=1<<d;
    }
    return certificateForPorts[ports];
  });
  const solve=structuralWave(memo,(options,x,y,z)=>{
    const w=weights[macroAt(x,y,z)];
    let total=0;
    for(let i=0;i<options.length;i++) for(let b=options[i];b;b&=b-1) total+=w[i*32+31-Math.clz32(b & -b)];
    if(!total) throw new Error(`Unextendible domain at ${x},${y},${z}`);
    let pick=unit(at(word,x,y,z,193971))*total;
    stats.observations++;
    for(let i=0;i<options.length;i++) for(let b=options[i];b;b&=b-1) {
      const s=i*32+31-Math.clz32(b & -b);
      if((pick-=w[s])<=0) return STATES[s];
    }
    throw new Error('Invalid observation weights');
  },stats,certificate);
  const daylight=memo((x,y,z)=>{
    const side=FACE.slice(0,4).map(([dx,,dz])=>{
      const s=solve(x+dx,y,z+dz);
      if(s.role==='air') return 1;
      if(s.openPier || ['bridge','terrace','court','water','roof'].includes(s.role)) return .72;
      return .06+.055*degree[s.ports];
    });
    let sky=0;
    for(let i=1;i<=3 && solve(x,y+i,z).role==='air';i++) sky+=1/(1<<i);
    const exposure=Math.min(1,sky*.62+side.reduce((n,a)=>n+a,0)*.11+.015*influence('air',macroAt(x,y,z)));
    return {side,exposure};
  });
  const detail=memo((x,y,z)=>{
    const s=solve(x,y,z), rank=color(x,y,z);
    if(s.role==='air') return {code:0,style:0};
    let trim=-1;
    if(trimRoles.has(s.role)) for(let d=0;d<4;d++) if(s.ports & 1<<d) {
      const [dx,,dz]=FACE[d],nx=x+dx,nz=z+dz;
      if(color(nx,y,nz)<rank && solve(nx,y,nz).role===s.role) trim &= TRIM[detail(nx,y,nz).style];
    }
    const variants=s.variants.filter(v=>trim & 1<<v.style);
    // Both halves of a flight choose the same physical set of treads/landing.
    const anchorY=s.role==='landing'?y-1:y,light=daylight(x,anchorY,z);
    const salt=at(word,x,anchorY,z,35153831);
    let v=variants[0],ticket=Infinity;
    for(let i=0;i<variants.length;i++) {
      const candidate=variants[i],asset=KIT_MODULES[candidate.id];
      // Open stairs use odd styles. Wider bays collect side light, and the
      // handed clerestories actually face the local bright or shaded facade.
      const target=['stair','landing'].includes(s.role) ? (candidate.style&1) : (candidate.style%3)/2;
      let w=1.6-Math.abs(target-light.exposure);
      if(asset.hand) w*=.7+light.side[(candidate.turn+(asset.hand==='left'?3:1))&3];
      const score=-Math.log((at(salt,i,0,0,982737)+1)/4294967297)/w;
      if(score<ticket) {ticket=score;v=candidate;}
    }
    stats.detailObservations++;
    return {code:packTile(v.id,v.turn,at(word,x,y,z,28873)>>>26),style:v.style};
  });
  return {detail,solve,macro,stats,ox,oy,oz};
}
export function* generateDistrictSteps(seed,cx,cz,cy=0,{home=true}={}) {
  // Beyond this bound a JS Number cannot represent adjacent meters separately.
  for(const n of [cx,cy,cz]) if(!Number.isSafeInteger(n) || Math.abs(n)>Math.floor((Number.MAX_SAFE_INTEGER-1024)/32)) throw new RangeError('District exceeds exact world coordinates');
  const {detail,solve,macro,stats,ox,oy,oz}=context(seed,cx,cy,cz);
  const tiles=new Uint16Array(SIZE**3), states=new Array(tiles.length);
  for(let y=0;y<SIZE;y++) {
    for(let z=0;z<SIZE;z++) for(let x=0;x<SIZE;x++) {
      const a=ox+x,b=oy+y,c=oz+z,i=cellIndex(x,y,z);
      states[i]=solve(a,b,c);
      tiles[i]=detail(a,b,c).code;
    }
    yield;
  }
  const spawn=home ? selectSpawn(states,(x,y,z)=>solve(ox+x,oy+y,oz+z)) : null;
  stats.macroObservations=macro.cache.size;
  return {cx,cz,cy,tiles,spawn,solve:stats,macro:MACRO_NAMES[macro.get(cx,cy,cz)]};
}
export function generateDistrict(...args) {
  const steps=generateDistrictSteps(...args);
  for(let r=steps.next();;r=steps.next()) if(r.done) return r.value;
}
export {generateDistrict as generateNativeDistrict,generateDistrictSteps as generateNativeDistrictSteps};
