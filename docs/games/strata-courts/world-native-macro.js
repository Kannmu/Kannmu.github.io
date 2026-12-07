import {at} from './world-native-hash.js';
import {integerCache} from './world-native-cache.js';
export const MACRO_NAMES=['mass','court','cistern','gallery'];
const smooth=u=>u*u*(3-2*u);
export function macroField(seed){
  const cache=integerCache(12,Uint32Array),sample=cache.memo((x,y,z)=>at(seed,x,y,z,42919));
  function noise(x,y,z){
    const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),u=smooth(x-ix),v=smooth(y-iy),w=smooth(z-iz),f=[0,0,0,0];
    for(let i=0;i<8;i++){const dx=i&1,dy=i>>2,dz=i>>1&1,h=sample(ix+dx,iy+dy,iz+dz),a=(dx?u:1-u)*(dy?v:1-v)*(dz?w:1-w);
      for(let k=0;k<4;k++)f[k]+=a*((h>>>(8*k))&255)/255;
    }return f;
  }
  // One stable grade per exterior parcel, never a vertically sampled roof.
  const parcel=integerCache(9,Uint32Array,true).memo((u,_,v)=>at(seed,u,0,v,9981));
  // Offset each whole parcel row independently. Seven remains coprime to
  // the eight-cell separator period; successive rows no longer repeat the
  // same longitudinal phase. Both the court and its bearing wing use it.
  const rowPhase=integerCache(8,Uint8Array,true).memo((_,y,z)=>at(seed,0,0,z,19931)%7);
  const column=integerCache(11,Uint8Array,true).memo((x,_,z)=>{
    const v=Math.floor(z/7),X=x+rowPhase(0,0,v),u=Math.floor(X/7),h=parcel(u,0,v),w=2+h%3,l=5+((h>>>5)&1);
    const i=X-7*u-1-(h>>>8)%(6-w),j=z-7*v-1-((h>>>13)%(7-l));
    if(i<0||i>=w||j<0||j>=l)return 0;
    const low=noise(u/3,0,v/3)[0],step=(h>>>16)%4;
    const grade=Math.max(-16,Math.min(8,3*Math.round(3*low)-18+2*step+2*Math.floor(j/3)));
    const t=at(seed,Math.floor(x/2),0,Math.floor(z/2),12771)%100;
    return 4*(grade+17)+(t<40?0:t<53?1:t<78?2:3);
  });
  const grade=c=>(c>>2)-17;
  const volumeAt=integerCache(14,Uint8Array).memo((x,y,z)=>{
    const c=column(x,0,z);if(c){const g=grade(c),kind=c&3;if(y>g)return 0;
      if(y===g)return [3,4,2,5][kind];if(kind===3&&y===g-1)return 5;}
    const f=noise(x/4.5,y/2.75,z/4.5);
    // Bulk mass is continuous in XYZ. Retain the interfaces of nearby
    // wings as habitable galleries rather than fragmenting the floor.
    const v=Math.floor(z/7),X=x+rowPhase(0,0,v),u=Math.floor(X/7),h=parcel(u,0,v),i=X-7*u,j=z-7*v;
    const Z=h&2?6-j:j,depth=2+Number(f[3]>.50);
    if((i>=1&&i<=5&&Z<depth)||(c&&f[0]<.68&&j>1&&j<6))return 1;
    const waterLevel=y/6+.66*f[2];if(f[1]>.58&&Math.abs(waterLevel-Math.round(waterLevel))<.24)return 5;
    return 2;
  });
  const styleField=(x,y,z)=>noise(x/4+19,y/3.5-31,z/4+7);
  const clearSky=(x,y,z)=>{const c=column(x,0,z);return !!c&&(c&3)>=2&&y>grade(c);};
  const wing=(x,z)=>column(x,0,z)===0;
  return {cache,volumeAt,styleField,clearSky,wing,get:(x,y,z)=>noise(x*8/4.5,y*8/2.75,z*8/4.5)};
}
