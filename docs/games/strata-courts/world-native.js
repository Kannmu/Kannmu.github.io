import {SIZE,FACE,cellIndex,packTile,tileId,tileTurn,tileMirror} from './world-native-grid.js';
import {at,seedWord} from './world-native-hash.js';
import {STATES,stateForAsset,RULE_STATS} from './world-native-rules.js';
import {regionCache} from './world-native-cache.js';
import {macroField,MACRO_NAMES} from './world-native-macro.js';
import {structuralWave,prior} from './world-native-support.js';
import {selectSpawn} from './world-native-spawn.js';
import {summarizeDistrict} from './world-native-summary.js';
export {decodeTile} from './world-native-codec.js';
export const stateForTile=w=>stateForAsset(tileId(w),tileTurn(w),tileMirror(w));
export const COMPUTE_SIZE=8;
const K=COMPUTE_SIZE, dim=m=>(m&1)+(m>>1&1)+(m>>2), axisBits=[1,4,2];
let active;
function world(word){
  if(active?.word===word)return active;
  const macro=macroField(word),cache=regionCache(1024);
  // Each axis alternates a separator and an open interval. An open interval
  // requests its two endpoints; recursion strictly decreases dimension. One
  // dual separator contains both primal samples of a length-three support law.
  function* region(bx,by,bz,mask,stats){
    const key=`${bx}/${by}/${bz}/${mask}`,hit=cache.get(key);
    if(hit){if(mask!==7)stats.boundaryHits++;return hit;}
    const blocks=[bx,by,bz],o=blocks.map((b,a)=>b*K+Number(!!(mask&axisBits[a]))),lengths=axisBits.map(bit=>mask&bit?K-1:1);
    const sides=new Array(6);
    for(let d=0;d<6;d++){
      const a=d===1||d===3?0:d>=4?1:2,bit=axisBits[a];if(!(mask&bit))continue;
      const b=blocks.slice();if(FACE[d][a]>0)b[a]++;
      sides[d]=yield*region(b[0],b[1],b[2],mask^bit,stats);
    }
    const locked=(x,y,z,d)=>{
      const side=sides[d];if(!side)return -1;const f=FACE[d];return side.values[o[0]+x+f[0]-side.o[0]+side.n[0]*(o[2]+z+f[2]-side.o[2]+side.n[2]*(o[1]+y+f[1]-side.o[1]))];
    };
    const m=macro.get((o[0]+lengths[0]/2)/K,(o[1]+lengths[1]/2)/K,(o[2]+lengths[2]/2)/K);
    const values=yield*structuralWave({lengths,locked,seed:word,origin:o,weights:prior(m),stats,boundary:mask!==7});
    const result={o,n:lengths,values};cache.put(key,result);
    stats.stages[dim(mask)]++;yield;return result;
  }
  return active={word,region,macro};
}
export function* generateDistrictSteps(seed,cx,cz,cy=0,{home=true,debug=false}={}){
  for(const n of [cx,cy,cz])if(!Number.isSafeInteger(n)||Math.abs(n)>Math.floor((Number.MAX_SAFE_INTEGER-1024)/32))throw RangeError('District exceeds exact world coordinates');
  const start=performance.now(),w=world(seedWord(seed)),tiles=new Uint16Array(SIZE**3),states=home?new Array(tiles.length):null;
  const stats={states:STATES.length,observations:0,propagations:0,backtracks:0,restarts:0,boundaryHits:0,macroObservations:0,stages:[0,0,0,0]},misses=w.macro.cache.misses;
  const setup=debug?performance.now()-start:0;let tileMs=0;
  const ox=cx*SIZE,oy=cy*SIZE,oz=cz*SIZE;
  for(let by=Math.floor(oy/K);by<=Math.floor((oy+SIZE-1)/K);by++)for(let bz=Math.floor(oz/K);bz<=Math.floor((oz+SIZE-1)/K);bz++)for(let bx=Math.floor(ox/K);bx<=Math.floor((ox+SIZE-1)/K);bx++)for(const mask of [0,1,2,4,3,5,6,7]){
    const gen=w.region(bx,by,bz,mask,stats);let now=debug?performance.now():0,r;
    while(!(r=gen.next()).done){if(debug)tileMs+=performance.now()-now;yield;now=debug?performance.now():0;}
    const {o,n,values}=r.value;
    for(let y=0;y<n[1];y++)for(let z=0;z<n[2];z++)for(let x=0;x<n[0];x++){
      const ax=o[0]+x,ay=o[1]+y,az=o[2]+z,i=ax-ox,j=ay-oy,k=az-oz;if(i<0||i>=SIZE||j<0||j>=SIZE||k<0||k>=SIZE)continue;
      const s=STATES[values[x+n[0]*(z+n[2]*y)]],idx=cellIndex(i,j,k);if(states)states[idx]=s;
      const h=at(w.word,ax,ay,az,37289),v=s.variants[h%s.variants.length];tiles[idx]=packTile(v.id,v.turn,h>>>27,v.mirror);
    }
    if(debug)tileMs+=performance.now()-now;
  }
  let t=debug?performance.now():0;const spawn=home?selectSpawn(states):null,spawnMs=debug&&home?performance.now()-t:null;
  t=debug?performance.now():0;const fields=w.macro.get(cx,cy,cz),macro=MACRO_NAMES[fields.indexOf(Math.max(...fields))],themeLookup=debug?performance.now()-t:0;
  stats.macroObservations=w.macro.cache.misses-misses;t=debug?performance.now():0;
  const p={cx,cy,cz,tiles,spawn,macro,macroField:fields,solve:stats,...summarizeDistrict(tiles)};
  if(debug){const summary=performance.now()-t;p.generationTimings={setup,tiles:tileMs,spawn:spawnMs,themeLookup,summary,total:setup+tileMs+(spawnMs??0)+themeLookup+summary};}
  return p;
}
export function generateDistrict(...args){const g=generateDistrictSteps(...args);let r;do{r=g.next();}while(!r.done);return r.value;}
export {generateDistrict as generateNativeDistrict,generateDistrictSteps as generateNativeDistrictSteps,RULE_STATS};
