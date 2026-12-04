import { SIZE, cellIndex } from './world-native-grid.js';

// Test incident cells directly, independent of the solver's face table. Two
// diagonally resident pages can share an edge/vertex while both face pages
// are absent. It is not sufficient to infer their agreement by transitivity.
const offsets = [];
for (let dy=-1; dy<=1; dy++) for (let dz=-1; dz<=1; dz++) for (let dx=-1; dx<=1; dx++) {
  const rank=Math.abs(dx)+Math.abs(dy)+Math.abs(dz);
  if (!rank) continue;
  const pairs=[];
  for (let q=0; q<8; q++) {
    const x=(q&1)-dx, z=(q>>1&1)-dz, y=(q>>2)-dy;
    if ((x|y|z) >>> 1 === 0) pairs.push([q, x+2*z+4*y]);
  }
  offsets.push({dx,dy,dz, kind:['','faces','edges','vertices'][rank], pairs,
    forward:dy!==0?dy>0:dz!==0?dz>0:dx>0});
}
const blank=()=>({checked:0, mismatches:0, invalid:0, unverified:0});
const group=()=>({faces:blank(), edges:blank(), vertices:blank()});

export const neighborPages=(chunks,cx,cy,cz,key)=>{
  const halo=[];
  for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++)
    halo.push(chunks.get(key(cx+dx,cz+dz,cy+dy))?.tiles);
  return halo;
};

export function auditCorners(states,halo,stateOf) {
  const local=group(), boundary=group();
  for(const {dx,dy,dz,kind,pairs,forward} of offsets) {
    for(let y=0;y<SIZE;y++)for(let z=0;z<SIZE;z++)for(let x=0;x<SIZE;x++) {
      const nx=x+dx,ny=y+dy,nz=z+dz, cx=nx>>3,cy=ny>>3,cz=nz>>3;
      const cross=Boolean(cx||cy||cz);
      if(!cross&&!forward) continue;
      const tally=cross?boundary[kind]:local[kind], j=cellIndex(nx&7,ny&7,nz&7);
      const page=cross && halo[(cx+1)+3*(cz+1)+9*(cy+1)];
      if(cross&&!page) {tally.unverified++;continue;}
      const a=states[cellIndex(x,y,z)], b=cross?stateOf(page[j]):states[j];
      if(!a||!b) {tally.invalid++;continue;}
      tally.checked++;
      if(pairs.some(([i,k])=>a.corners[i]!==b.corners[k])) tally.mismatches++;
    }
  }
  return {local,boundary};
}
