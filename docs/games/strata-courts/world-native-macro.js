import {at} from './world-native-hash.js';
import {integerCache} from './world-native-cache.js';
import {V_VOID,V_MASS,V_BUILT,V_CISTERN} from './kit-catalog.js';
export const MACRO_NAMES=['enclosure','verticality','hydro','axiality'];
const fade=t=>t*t*t*(t*(t*6-15)+10),clamp=x=>Math.max(0,Math.min(1,x));
// Twelve gradient directions, selected with a full-width signed-coordinate hash.
// This is an infinite lattice, not a shuffled permutation table modulo 256.
const grad=[[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1]];
export function macroField(seed){
  const cache=integerCache(13,Uint32Array),sample=cache.memo((x,y,z)=>at(seed,x,y,z,42919));
  function gradient(x,y,z){
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),fx=x-ix,fy=y-iy,fz=z-iz,u=fade(fx),v=fade(fy),w=fade(fz),f=[0,0,0,0];
    for(let i=0;i<8;i++){
      const a=i&1,b=i>>2,c=i>>1&1,h=sample(ix+a,iy+b,iz+c),weight=(a?u:1-u)*(b?v:1-v)*(c?w:1-w),dx=fx-a,dy=fy-b,dz=fz-c;
      for(let k=0;k<4;k++){const g=grad[((h>>>(8*k))&255)%12];f[k]+=weight*(g[0]*dx+g[1]*dy+g[2]*dz);}
    }return f;
  }
  const phase=Array.from({length:3},(_,k)=>.19+11.7*(at(seed,0,k,0,35729)/2**32));
  // 4 m lattice; wavelengths 28, 56, 112 metres. A common low-frequency
  // displacement bends the strata in XYZ. No floor indices or parcel repeats.
  function latent(x,y,z){
    const low=gradient(x/28+phase[0],y/28+phase[1],z/28+phase[2]);
    const X=x+4.4*low[1],Y=y+3.1*low[2],Z=z+4.4*low[0];
    const mid=gradient(X/14+17.3,Y/14-4.1,Z/14+11.7),high=gradient(X/7-8.3,Y/7+14.2,Z/7-21.1);
    const f=low.map((a,k)=>clamp(.5+.41*a+.50*mid[k]+.28*high[k]));
    return f;
  }
  function styleField(x,y,z){const f=latent(x,y,z);f[2]=clamp(f[2]-.16*Math.tanh(y/10));return f;}
  const bands=integerCache(14,Uint8Array),band=f=>f.reduce((n,k)=>4*n+Math.min(3,Math.floor(k*4)),0);
  const styleBand=bands.memo((x,y,z)=>band(styleField(x,y,z)));
  // Every column has a finite roofline. Intersect a slow, rounded watershed
  // with a steeper domain-warped terrace break: broad benches above gardens,
  // intermittent 2-5-storey cuts and, eventually, uninterrupted open sky.
  // Only the material surface is set here, never a courtyard or facade plan.
  const profile=integerCache(12,Uint16Array,true).memo((x,_,z)=>{
    const [e,v,,a]=styleField(x,0,z),ridge=e+.24*(a-.5);
    const pocket=.25*(1+Math.tanh((.48-e)*16))*(1+Math.tanh((v-.49)*15));
    return 32+Math.round(1.2+6.6*(v-.5)+3.6*(a-.5)+4.2*Math.tanh((ridge-.50)*10.5)-4.5*pocket);
  });
  const volumeAt=integerCache(15,Uint8Array).memo((x,y,z)=>{
    const p=profile(x,0,z),g=p-32;if(y>g)return V_VOID;
    const fields=styleField(x,y,z),[e,v,h,a]=fields;bands.put(x,y,z,band(fields));
    if(y===g)return h>.49?V_CISTERN:V_BUILT;
    if(e+.12*(a-.5)>.695&&v<.62)return V_MASS;
    if(h>.66+.10*(a-.5))return V_CISTERN;
    return V_BUILT;
  });
  return {cache,volumeAt,styleField,styleBand,get:(x,y,z)=>styleField(8*x,8*y,8*z)};
}
