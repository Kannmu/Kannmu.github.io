import {at} from './world-native-hash.js';
import {integerCache} from './world-native-cache.js';
export const MACRO_NAMES=['court','arcade','cistern','terrace'];
// Macro observations are parcels with shared primal edges, not buildings.
// A parcel may extend its neighbor's court, abut a heavy wing or turn into a
// covered passage. There is no prescribed court, perimeter road or spawn bay.
const WING=0,HALL=1,PIER=2,COURT=3;
const open=p=>p>=COURT;
function parcels(seed){
  const cache=integerCache(10,Uint8Array,true),priority=(x,z)=>
    4*(at(seed,x,0,z,1681)&3)+(x&1)+2*(z&1);
  function get(x,z){
    const hit=cache.get(x,0,z);if(hit>=0)return hit;
    // Eight neighboring parcels have distinct priorities from this one.
    // Recursive reads strictly descend in 16 ranks, even at signed borders.
    const rank=priority(x,z),near=new Int16Array(9).fill(-1),h=at(seed,x,0,z,719);
    let courts=0,wings=0,adjoining=-1;
    for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
      if(priority(x+dx,z+dz)>=rank)continue;
      const p=near[4+dx+3*dz]=get(x+dx,z+dz);
      if(!dx||!dz){if(open(p)){courts++;if(adjoining<0||h&(1<<(4+dx+3*dz)))adjoining=p;}else if(p===WING||p===PIER)wings++;}
    }
    // Leave at least one inhabited or habitable wing in every four parcels
    // sharing a corner, without assigning it a compass direction or address.
    let habitable=false;
    for(const [a,b,c] of [[0,1,3],[1,2,5],[3,6,7],[5,7,8]]){
      if(near[a]>=PIER&&near[b]>=PIER&&near[c]>=PIER)habitable=true;
    }
    const ow=habitable?0:.48+.06*courts,pw=habitable?0:.09,hw=.2+.035*wings,ww=.27;
    const t=(h>>>8)/16777216*(ow+pw+hw+ww);
    let p;if(t<ow){
      // Communicating basins can inherit one waterline. Independent courts
      // can meet at a different height, leaving a covered bank between them.
      const bed=at(seed,x,0,z,919);
      p=adjoining>=0&&(h&3)!==0?adjoining:COURT+2*(bed%7)+Number((bed>>>8&7)<5);
    }else p=t<ow+pw?PIER:t<ow+pw+hw?HALL:WING;
    return cache.put(x,0,z,p);
  }return get;
}
function divisions(seed,salt){
  const cuts=integerCache(6,Uint8Array,true).memo(i=>at(seed,i,0,0,salt)%3);
  return x=>{let i=Math.floor(x/4);if(x<4*i+cuts(i,0,0))i--;return [i,x===4*i+cuts(i,0,0)];};
}
const letter=(p,y)=>{
  if(p<COURT)return p===WING?6:p===HALL?2:4;
  const grade=((p-COURT)>>1)-2,wet=(p-COURT)&1;
  return y>grade?1:y===grade?(wet?8:4):wet&&y===grade-1?2:6;
};
let lastSeed,lastMaterial;
export function materialField(seed){
  if(seed===lastSeed)return lastMaterial;
  const parcel=parcels(seed),splitX=divisions(seed,191),splitZ=divisions(seed,683),
    columns=integerCache(11,Uint32Array,true),phase=at(seed,0,0,0,7793);
  // Pack the one, two or four incident parcels once per column. A shared
  // inside vertex is the kit's legal transition between unlike materials.
  const column=columns.memo((x,_,z)=>{
    const [u,L]=splitX(x+(phase&31)),[v,N]=splitZ(z+(phase>>>5&31));
    let p=parcel(u,v)+1;
    if(L)p|=(parcel(u-1,v)+1)<<5;
    if(N)p|=(parcel(u,v-1)+1)<<10;
    if(L&&N)p|=(parcel(u-1,v-1)+1)<<15;
    return p;
  });
  // A shared corner may expose a gallery along either axis. An incident
  // cell without a footing must have a bearing across BOTH ends of that
  // axis, not just two on the same return. Keep the wide middle empty.
  const bank=integerCache(10,Uint8Array,true).memo((x,_,z)=>{
    for(let n=column(x,0,z);n;n>>>=5)if((n&31)>0&&(n&31)<=COURT)return 1;
    return 0;
  });
  const shelf=integerCache(10,Uint8Array,true).memo((x,_,z)=>{
    const bears=(u,v)=>bank(u,0,v)||bank(u+1,0,v)||bank(u,0,v+1)||bank(u+1,0,v+1);
    let axes=3;
    for(let dz=-1;dz<=0;dz++)for(let dx=-1;dx<=0;dx++){
      const u=x+dx,v=z+dz;if(bears(u,v))continue;
      axes&=Number(bears(u-1,v)&&bears(u+1,v))+2*Number(bears(u,v-1)&&bears(u,v+1));
      if(!axes)return 0;
    }return axes;
  });
  lastSeed=seed;return lastMaterial=(x,y,z)=>{
    let parts=column(x,0,z),mask=letter((parts&31)-1,y);
    for(parts>>>=5;parts;parts>>>=5){const p=parts&31;if(p)mask&=letter(p-1,y);}
    if(mask===1){const axes=shelf(x,0,z);
      // Along a seated direction, share one observation across that parcel.
      // This only permits INSIDE; air remains legal throughout the fine wave.
      if(((axes&1)&&(at(seed,splitX(x+(phase&31))[0],y,z,319)&1)===0)||
         ((axes&2)&&(at(seed,x,y,splitZ(z+(phase>>>5&31))[0],337)&1)===0))return 3;
    }
    return mask||2;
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
