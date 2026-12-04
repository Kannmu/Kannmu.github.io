import {at} from './world-native-hash.js';
import {integerCache} from './world-native-cache.js';
export const MACRO_NAMES=['court','arcade','cistern','terrace'];
// Continuous, three-dimensional value noise. No threshold selects a domain.
export function macroField(seed){
  const cache=integerCache(11,Uint32Array), sample=cache.memo((x,y,z)=>at(seed,x,y,z,42919));
  return {cache,get(x,y,z){
    const scale=3.5,fx=x/scale,fy=y/scale,fz=z/scale,ix=Math.floor(fx),iy=Math.floor(fy),iz=Math.floor(fz);
    const smooth=a=>a*a*(3-2*a),u=smooth(fx-ix),v=smooth(fy-iy),w=smooth(fz-iz),out=[0,0,0,0];
    for(let i=0;i<8;i++){const dx=i&1,dz=i>>1&1,dy=i>>2,n=sample(ix+dx,iy+dy,iz+dz),f=(dx?u:1-u)*(dy?v:1-v)*(dz?w:1-w);
      for(let j=0;j<4;j++)out[j]+=((n>>>(8*j))&255)/255*f;}
    return out;
  }};
}
