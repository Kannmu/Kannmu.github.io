import { FACE, OPPOSITE } from './world-native-grid.js';
import { at, unit, mod } from './world-native-hash.js';

// Colors differ across every face. The transitive dependency cone has radius at
// most three: requesting a macro never depends on which chunks were loaded.
const names = ['skylight','massif','colonnade','ravine','escarpment'];
const adjacency = [0b11101,0b11110,0b11111,0b11111,0b11111];
const full = (1 << names.length)-1;
const color = (x,y,z) => mod(mod(x,4) + 2*mod(y,4) + 3*mod(z,4),4);
export function macroField(seed) {
  const cache = new Map();
  function get(x,y,z) {
    const key = `${x},${y},${z}`;
    if (cache.has(key)) return cache.get(key);
    const rank = color(x,y,z), earlier = [];
    let mask = full;
    for (let d=0; d<6; d++) {
      const [dx,dy,dz] = FACE[d], nx=x+dx, ny=y+dy, nz=z+dz;
      if (color(nx,ny,nz) >= rank) continue;
      const neighbor = get(nx,ny,nz);
      mask &= MACRO_COMPAT[OPPOSITE[d]][neighbor];
      earlier.push(neighbor);
    }
    let best=-1, score=Infinity;
    for (let type=0;type<names.length;type++) if (mask & 1<<type) {
      const affinities = earlier.reduce((n,neighbor)=>n+Number(neighbor===type),0);
      const ticket = -Math.log((at(seed,x,y,z,0x59d1e6f4 ^ type)+1)/4294967297)/(1+affinities*.65);
      if (ticket < score) {score=ticket;best=type;}
    }
    cache.set(key,best);
    return best;
  }
  return { get, name:(x,y,z)=>names[get(x,y,z)], cache };
}
export const MACRO_COMPAT = FACE.map(()=>Uint8Array.from(adjacency));
export const MACRO_NAMES = Object.freeze(names);
// Strictly positive influences. A prototype is never a palette/role whitelist.
const influences = {
  air:[3,.38,1.3,1.9,1.1], solid:[.58,3,.75,.9,1.6], room:[.65,2.4,.7,.8,1.3],
  terrace:[2.5,.55,1.25,1.4,1.8], arcade:[1.15,.85,2.5,1.45,1.25],
  gallery:[1.5,.75,2.4,1.1,1.15], court:[2,.7,1.6,.9,1.1], bridge:[1.4,.8,1.4,2.6,1.1],
  water:[.65,.55,.9,3.8,.85], roof:[1.9,1.4,.7,.9,1.4], stair:[.8,1.1,1.2,.9,2.8],
};
export const influence = (role, macro) => influences[role]?.[macro] ?? 1;
export const chance = (seed,x,y,z,salt,p) => unit(at(seed,x,y,z,salt)) < p;
