import { FACE,OPPOSITE,SIZE,cellIndex } from './world-native-grid.js';
import { FACE_CORNERS,KIT_DECK,KIT_WATER_BED,STAIR_MID_OUT,STAIR_MID_IN,WATER_OPEN,CISTERN_VAULT } from './kit-catalog.js';

const V=SIZE**3, boundary=-2;
export const walkPorts=s=>s.walkPorts;
export const faceLane=(mask,d)=>((mask>>FACE_CORNERS[d][0])&1)|(((mask>>FACE_CORNERS[d][1])&1)<<1);

// Elevation of the actual walk lane at a horizontal seam. The upper head
// lands at deck height in its own cell, not two metres above it. A wet bank
// climbs inside the wet cell, so both sides meet at the dry deck elevation.
export function portHeight(s,d,lane=0){const f=s.faces?.[d];
  if(f>=164&&f<180){const uphill=f&3,u=1.6+.8*lane,run=uphill===1||uphill===2?u:4-u;
    return KIT_DECK+2*((f-164)>>2)+(Math.floor(3*run)+1)/6;}
  return f===STAIR_MID_OUT||f===STAIR_MID_IN?KIT_DECK+2:f===WATER_OPEN||f===CISTERN_VAULT?KIT_WATER_BED:KIT_DECK;}
export function walkJoin(a,b,d){
  const back=OPPOSITE[d];if(!(a.walkPorts&1<<d)||!(b.walkPorts&1<<back))return false;
  if(d<4){const lanes=a.lanes[d]&b.lanes[back];return !!((lanes&1)&&portHeight(a,d,0)===portHeight(b,back,0)||(lanes&2)&&portHeight(a,d,1)===portHeight(b,back,1));}
  return d===4?a.flight===2&&b.flight===4:a.flight===4&&b.flight===2;
}

// Node = two times the cell index + floor component. Diagonally opposite
// ledges with solid between them cannot be joined at a mathematical point.
export function walkGraph(states,compatible) {
  const mask=new Uint8Array(2*V),arcs=new Int16Array(mask.length*6).fill(-1);
  const labels=new Int16Array(mask.length).fill(-1),groups=[],queue=new Uint16Array(mask.length);
  let cells=0,links=0,isolated=0;
  for(let i=0;i<V;i++) {
    const parts=states[i]?.floorComponents;
    if(!parts?.length)continue;
    mask.set(parts,i*2);cells++;
  }
  for(let n=0;n<mask.length;n++) if(mask[n]) {
    const i=n>>1,s=states[i]; let degree=0;
    for(let d=0;d<6;d++) if(s.walkPorts & 1<<d) {
      const lane=d<4?faceLane(mask[n],d)&s.lanes[d]:mask[n];if(!lane)continue;
      const [dx,dy,dz]=FACE[d],x=(i&7)+dx,y=(i>>6)+dy,z=(i>>3&7)+dz;
      if((x|y|z)>>>3){arcs[n*6+d]=boundary;continue;}
      const j=cellIndex(x,y,z),t=states[j],back=OPPOSITE[d];
      if(!t||!walkJoin(s,t,d)||compatible&&!compatible(s.id,t.id,d))continue;
      for(let h=2*j;h<2*j+2;h++) if(mask[h] && lane & (d<4?faceLane(mask[h],back)&t.lanes[back]:mask[h])) {
        arcs[n*6+d]=h;degree++;if(n<h)links++;break;
      }
    }
    if(!degree)isolated++;
  }
  let largest=0;
  for(let n=0;n<mask.length;n++) if(mask[n]&&labels[n]===-1) {
    const group=groups.length;queue[0]=n;labels[n]=group;
    let tail=1, exits=0, floors=0;
    for(let p=0;p<tail;p++) {
      const k=queue[p];floors|=1<<(k>>7);
      for(let d=0;d<6;d++) {
        const h=arcs[k*6+d];
        if(h===boundary)exits++;
        else if(h>=0&&labels[h]<0){labels[h]=group;queue[tail++]=h;}
      }
    }
    let levels=0;for(;floors;floors&=floors-1)levels++;
    largest=Math.max(largest,tail);groups.push({size:tail,levels,exits});
  }
  return {mask,arcs,labels,groups,census:{cells,links,components:groups.length,largest,isolated}};
}
