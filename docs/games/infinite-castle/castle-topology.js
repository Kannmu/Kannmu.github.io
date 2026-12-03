import { BAND_HEIGHT, LEVEL, TILE, WIDTH, bandBase } from '../foldlight/grid.js';
import { K, seedHash } from '../foldlight/world-grid.js';
import { macroAt, macroEntry, macroVolumeParts } from './macro-wfc.js';
import { cleanSeed } from './seed.js';

const walkStock = new Set(['floor','deck','tread','landing','gallery']);
const verticalStock = new Set(['body','column','bearing','spire']);
const axisOf = [2,0,2,0,1,1];
const rootOf = seed => typeof seed === 'number' ? seed : seedHash(cleanSeed(seed));

// Diagnostic view of the same ledger as the renderer. Both callers ask for
// stock intersecting a thin slab at one canonical world plane. No gates or
// stair locations are chosen here; the macro and micro waves are authoritative.
export function sockets(seed,cx,cz,cy,face) {
  const axis=axisOf[face],low=[cx*WIDTH,bandBase(cy),cz*WIDTH],span=[WIDTH,BAND_HEIGHT,WIDTH];
  const plane=low[axis]+([1,2,4].includes(face)?span[axis]:0),a=[...low],b=low.map((v,k)=>v+span[k]);
  a[axis]=plane-.001;b[axis]=plane+.001;
  return macroVolumeParts(rootOf(seed),a,b)
    .filter(p=>p.min[axis]<plane && p.max[axis]>plane && (axis===1?verticalStock:walkStock).has(p.role))
    .sort((a,b)=>a.id.localeCompare(b.id)).map(p=>axis===1 ?
      {x:Math.floor((p.x-cx*WIDTH)/TILE),z:Math.floor((p.z-cz*WIDTH)/TILE),axisId:p.id,kind:K.core} :
      {lane:axis===0?Math.floor((p.z-cz*WIDTH)/TILE):Math.floor((p.x-cx*WIDTH)/TILE),
        y:Math.round((p.y-cy*BAND_HEIGHT)/LEVEL),style:p.role==='deck'?'bridge':'hall',id:p.id,kind:K.deck});
}
export const towerAxes=(seed,cx,cz,plane=0)=>sockets(seed,cx,cz,plane,5);
export const keepSockets=(seed,cx,cz,cy,face)=>face>=4?sockets(seed,cx,cz,cy,face):[];
export const overlookAt=seed=>macroEntry(rootOf(seed),true);
export function districtTopology(seed,cx,cz,cy) {
  const origin=[cx*WIDTH,bandBase(cy),cz*WIDTH];
  const parts=macroVolumeParts(seed,origin,[origin[0]+WIDTH,origin[1]+BAND_HEIGHT,origin[2]+WIDTH]);
  return {void:!parts.length,macro:macroAt(seed,origin[0]+WIDTH/2,origin[1]+BAND_HEIGHT/2,origin[2]+WIDTH/2),
    gates:[0,1,2,3].map(f=>sockets(seed,cx,cz,cy,f))};
}
