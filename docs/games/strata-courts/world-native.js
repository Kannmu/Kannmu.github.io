import { KIT_MODULES } from './kit-catalog.js';
import { SIZE, FACE, cellIndex, packTile, tileId, tileTurn } from './world-native-grid.js';
import { at, unit, seedWord } from './world-native-hash.js';
import { STATES, stateForAsset } from './world-native-rules.js';
import { macroField, MACRO_NAMES, influence } from './world-native-macro.js';
import { integerCache } from './world-native-cache.js';
import { scaffold } from './world-native-scaffold.js';
import { structuralWave } from './world-native-support.js';
import { selectSpawn } from './world-native-spawn.js';
import { summarizeDistrict } from './world-native-summary.js';
export { decodeTile } from './world-native-codec.js';
export const stateForTile=word=>stateForAsset(word?tileId(word):0,tileTurn(word));
const degree=Uint8Array.of(0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4);
const sideLight=Uint8Array.from(STATES,s=>s.role==='air'?10:s.openPier||['bridge','terrace','court','water','roof'].includes(s.role)?7:1);
const roleWeight={air:90,roof:3.5,water:4,stair:28,landing:24,bridge:18,hall:5.8,arcade:5.4,gallery:5.2,terrace:3.5,court:3.2,mass:1.5,support:1.9};
const connectedRoles=new Set(['hall','arcade','gallery','stair','bridge','landing','court','terrace']);
const weights=MACRO_NAMES.map((_,macro)=>Float64Array.from(STATES,s=>{
  const base=roleWeight[s.role]??[1,.12,1.3,1.7,2.1][degree[s.ports]];
  const ports=degree[s.ports],vertical=s.up==='flight'||s.down==='flight';
  const connectivity=ports===1&&!vertical?.22:ports>=3?1.32:1;
  const route=connectedRoles.has(s.role)?1.16:1;
  return base*connectivity*route*(.82+.18*influence(s.role==='mass'?'solid':s.role,macro));
}));
// One fixed-size world cache per worker. Holding an interleaved iterator from
// a previous seed is harmless: its closure retains its own context until done.
let active;
function world(word) {
  if(active?.word===word) return active;
  const macro=macroField(word), model=scaffold(word,macro);
  const cells=integerCache(16), codes=integerCache(15), sky=integerCache(14,Uint8Array);
  const stats={observations:0,domainIntersections:0,detailObservations:0};
  const macroAt=(x,y,z)=>macro.get(Math.floor(x/8),Math.floor(y/8),Math.floor(z/8));
  const solveId=structuralWave(cells,(options,x,y,z)=>{
    const w=weights[macroAt(x,y,z)];let total=0;
    for(let i=0;i<options.length;i++) for(let b=options[i];b;b&=b-1) total+=w[i*32+31-Math.clz32(b & -b)];
    if(!total) throw new Error(`Unextendible domain at ${x},${y},${z}`);
    let pick=unit(at(word,x,y,z,193971))*total;stats.observations++;
    for(let i=0;i<options.length;i++) for(let b=options[i];b;b&=b-1) {
      const s=i*32+31-Math.clz32(b & -b);if((pick-=w[s])<=0) return s;
    }
    throw new Error('Invalid observation weights');
  },stats,model);
  const solve=(x,y,z)=>STATES[solveId(x,y,z)];
  const exposure=sky.memo((x,y,z)=>{
    let score=0;
    for(let d=0;d<4;d++) {
      const step=FACE[d]; score+=sideLight[solveId(x+step[0],y,z+step[2])];
    }
    for(let i=1;i<=3 && solve(x,y+i,z).role==='air';i++) score+=16>>i;
    return score;
  });
  const detail=codes.memo((x,y,z)=>{
    const s=solve(x,y,z); if(s.role==='air') return 0;
    let v=s.variants.length===1?s.variants[0]:null;
    if(!v) {
      // All socket decoration has already propagated. Only interchangeable
      // meshes remain; lighting cannot change an aperture or a load patch.
      const light=exposure(x,y,z)/54, salt=at(word,x,y,z,35153831);
      let best=Infinity;
      for(let i=0;i<s.variants.length;i++) {
        const candidate=s.variants[i],asset=KIT_MODULES[candidate.id];
        let w=1.6-Math.abs((candidate.style%3)/2-light);
        if(asset.hand) {const step=FACE[(candidate.turn+(asset.hand==='left'?3:1))&3];w*=.7+exposure(x+step[0],y,z+step[2])/54;}
        const score=-Math.log((at(salt,i,0,0,982737)+1)/4294967297)/w;
        if(score<best){best=score;v=candidate;}
      }
    }
    // A vertex belongs to the lattice, not to the tile or its rotation.
    let corners=0;
    if(v.support==='four-column' || s.role==='flight-mid') for(let j=0;j<4;j++) {
      let dx=j&1,dz=j>>1;
      for(let r=0;r<v.turn;r++) [dx,dz]=[1-dz,dx];
      corners|=(at(word,x+dx,y,z+dz,73249)>>>31)<<j;
    }
    stats.detailObservations++; return packTile(v.id,v.turn,corners|(at(word,x,y,z,28873)>>>30)<<4);
  });
  active={word,solve,detail,cells,macro,stats};return active;
}
export function* generateDistrictSteps(seed,cx,cz,cy=0,{home=true,debug=false}={}) {
  for(const n of [cx,cy,cz]) if(!Number.isSafeInteger(n) || Math.abs(n)>Math.floor((Number.MAX_SAFE_INTEGER-1024)/32)) throw new RangeError('District exceeds exact world coordinates');
  let baseline=debug?performance.now():0;
  const {solve,detail,stats,cells,macro}=world(seedWord(seed));
  const start={...stats},hits=cells.hits,misses=macro.cache.misses,ox=cx*SIZE,oy=cy*SIZE,oz=cz*SIZE;
  const tiles=new Uint16Array(SIZE**3),states=home?new Array(tiles.length):null;
  const setup=debug?performance.now()-baseline:0;
  let tileMs=0;
  for(let y=0;y<SIZE;y++) {
    if(debug) baseline=performance.now();
    for(let z=0;z<SIZE;z++) for(let x=0;x<SIZE;x++) {
      const a=ox+x,b=oy+y,c=oz+z,i=cellIndex(x,y,z);if(home) states[i]=solve(a,b,c);tiles[i]=detail(a,b,c);
    }
    if(debug) tileMs+=performance.now()-baseline;
    yield;
  }
  if(debug) baseline=performance.now();
  const spawn=home ? selectSpawn(states,(x,y,z)=>solve(ox+x,oy+y,oz+z)) : null;
  const afterSpawn=debug?performance.now():0;
  const name=MACRO_NAMES[macro.get(cx,cy,cz)];
  const afterTheme=debug?performance.now():0;
  const result={cx,cz,cy,tiles,spawn,macro:name,...summarizeDistrict(tiles),solve:{states:STATES.length,
    observations:stats.observations-start.observations,detailObservations:stats.detailObservations-start.detailObservations,
    domainIntersections:stats.domainIntersections-start.domainIntersections,macroObservations:macro.cache.misses-misses,boundaryHits:cells.hits-hits}};
  if(debug) {
    // Time only active phases, excluding any suspension at an iterator yield.
    // The final theme lookup is separate from macro work triggered by tiles.
    const spawnMs=home?afterSpawn-baseline:null,themeLookup=afterTheme-afterSpawn,summary=performance.now()-afterTheme;
    result.generationTimings={setup,tiles:tileMs,spawn:spawnMs,themeLookup,summary,total:setup+tileMs+(spawnMs??0)+themeLookup+summary};
  }
  return result;
}
export function generateDistrict(...args) {
  const steps=generateDistrictSteps(...args);
  for(let r=steps.next();;r=steps.next()) if(r.done) return r.value;
}
export {generateDistrict as generateNativeDistrict,generateDistrictSteps as generateNativeDistrictSteps};
