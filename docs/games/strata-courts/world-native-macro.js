import {at} from './world-native-hash.js';
import {integerCache} from './world-native-cache.js';
export const MACRO_NAMES=['court','arcade','cistern','terrace'];
// Coarse edge sockets own four-bay tracts. Two adjacent tracts can continue
// a facade or step either jamb back one bay. Collapse the smallest domain
// first; the resulting two perpendicular edge waves constrain primal letters,
// never tile IDs. Interior wings remain free to choose stone or habitation.
const profiles=Array.from({length:9},(_,i)=>[i%3,Math.floor(i/3)]);
const adjacent=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))<=1;
function edgeWave(seed,bx,bz,salt){
  const live=Array.from({length:4},()=>profiles.slice());
  for(let turn=0;turn<4;turn++){
    const h=at(seed,bx,turn,bz,salt);let best=-1;
    for(let j=0;j<4;j++){const i=(j+(h&3))&3;if(live[i].length>1&&(best<0||live[i].length<live[best].length))best=i;}
    if(best<0)break;
    const options=live[best],p=options[(h>>>2)%options.length];live[best]=[p];
    for(const dir of [-1,1])for(let i=best+dir;i>=0&&i<4;i+=dir){
      const before=live[i],after=before.filter(a=>live[i-dir].some(b=>adjacent(a,b)));
      if(before.length===after.length)break;live[i]=after;
    }
  }return live.map(d=>d[0]);
}
let lastSeed,plans;
export function materialField(seed){
  if(seed!==lastSeed){plans=new Map();lastSeed=seed;}
  const cache=plans,offset=at(seed,0,0,0,7793);
  return (X,Y,Z)=>{
    const x=X+(offset&15),z=Z+(offset>>>4&15),bx=Math.floor(x/16),bz=Math.floor(z/16),key=bx+','+bz;
    let plan=cache.get(key);if(!plan){
      const rows=edgeWave(seed,bx,bz,137),cols=edgeWave(seed,bx,bz,983),h=at(seed,bx,0,bz,137);
      const court=(u,v)=>{if((u|v)>>>4)return false;const [l,r]=rows[v>>2],[n,s]=cols[u>>2];return u>=3+l&&u<=11+r&&v>=2+n&&v<=9+s-(rows[0][0]&1);};
      const footprint=new Int8Array(256);for(let v=0;v<16;v++)for(let u=0;u<16;u++){
        let rim=2;if(court(u,v))rim=0;else for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)if(court(u+dx,v+dz))rim=1;
        footprint[u+16*v]=rim;
      }
      plan={footprint,grade:(h>>>4&7)-5,basin:!!(h&256)};
      if(cache.size>=128)cache.delete(cache.keys().next().value);cache.set(key,plan);
    }
    const u=x-bx*16,v=z-bz*16,rim=plan.footprint[u+16*v];
    if(!rim){
      const {grade,basin}=plan;
      if(Y>grade)return 1;
      if(Y===grade)return basin?8:4;
      if(Y===grade-1&&basin)return 2;
      return 6;
    }
    if(rim===1)return 2;
    if(u<=1)return (Y&1)?10:2;
    if(u===2||u===15||v<=1)return 2;
    return 6;
  };
}
// Continuous three-dimensional weights for the fine wave.
export function macroField(seed){
  const cache=integerCache(11,Uint32Array), sample=cache.memo((x,y,z)=>at(seed,x,y,z,42919));
  return {cache,get(x,y,z){
    const scale=1.8,fx=x/scale,fy=y/scale,fz=z/scale,ix=Math.floor(fx),iy=Math.floor(fy),iz=Math.floor(fz);
    const smooth=a=>a*a*(3-2*a),u=smooth(fx-ix),v=smooth(fy-iy),w=smooth(fz-iz),out=[0,0,0,0];
    for(let i=0;i<8;i++){const dx=i&1,dz=i>>1&1,dy=i>>2,n=sample(ix+dx,iy+dy,iz+dz),f=(dx?u:1-u)*(dy?v:1-v)*(dz?w:1-w);
      for(let j=0;j<4;j++)out[j]+=((n>>>(8*j))&255)/255*f;}
    return out;
  }};
}
