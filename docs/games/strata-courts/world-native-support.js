import { FACE, OPPOSITE } from './world-native-grid.js';
import { mod } from './world-native-hash.js';
import { COMPAT, ALL, BYTE_ROWS, WORDS } from './world-native-rules.js';

const rank = (x,y,z) => mod(mod(x,7)+2*mod(y,7)+3*mod(z,7),7);
const even = (x,y,z) => ((x^y^z)&1)===0;
const contacts = FACE.map(([dx,dy,dz],d)=>FACE.flatMap(([ex,ey,ez],f)=>f===OPPOSITE[d]?[]:[{dx:dx+ex,dy:dy+ey,dz:dz+ez,face:OPPOSITE[f]}]));
for(const row of contacts) for(const n of row) {
  const delta=n.dx+2*n.dy+3*n.dz;
  n.prior=0;for(let r=0;r<7;r++) if(mod(r+delta,7)<r) n.prior|=1<<r;
}
function intersect(into,row){for(let w=0;w<WORDS;w++) into[w]&=row[w];}
// Even sites at distance two have different rank. Only lower ranks can recur:
// seven permanent scratch frames cover the entire cone, including the outer
// odd observation which uses a separate domain. Nothing allocates inside it.
export function structuralWave(cache,observe,stats,{cert,pinned}) {
  const scratch=new Uint32Array(WORDS*(7*3+1));
  const frame=Array.from({length:7},(_,i)=>Array.from({length:3},(_,j)=>scratch.subarray((i*3+j)*WORDS,(i*3+j+1)*WORDS)));
  const last=scratch.subarray(21*WORDS);
  function project(bits,face,out) {
    out.fill(0);
    const tables=BYTE_ROWS[face];
    for(let i=0;i<tables.length;i++) {
      const n=(bits[i>>>2]>>>(8*(i&3)))&255;
      if(!n) continue;
      const lut=tables[i],start=n*WORDS;
      for(let w=0;w<WORDS;w++) out[w]|=lut[start+w];
    }
  }
  const solve=cache.memo((x,y,z)=>{
    if(pinned(x,y,z)) return cert(x,y,z);
    if(even(x,y,z)) {
      const color=rank(x,y,z),scratch=frame[color],options=scratch[0],odd=scratch[1],projected=scratch[2]; options.set(ALL);
      for(let d=0;d<6;d++) {
        const step=FACE[d],ox=x+step[0],oy=y+step[1],oz=z+step[2];
        if(pinned(ox,oy,oz)) {intersect(options,COMPAT[cert(ox,oy,oz)][OPPOSITE[d]]);continue;}
        odd.set(ALL);
        const neighbors=contacts[d];
        for(let i=0;i<neighbors.length;i++) { const n=neighbors[i];
          const nx=x+n.dx,ny=y+n.dy,nz=z+n.dz;
          const source=(n.prior&(1<<color)) ? solve(nx,ny,nz) : cert(nx,ny,nz);
          intersect(odd,COMPAT[source][n.face]);
        }
        project(odd,OPPOSITE[d],projected); intersect(options,projected);
      }
      stats.domainIntersections+=36;
      return observe(options,x,y,z);
    }
    last.set(ALL);
    for(let d=0;d<6;d++) {
      const step=FACE[d];
      intersect(last,COMPAT[solve(x+step[0],y+step[1],z+step[2])][OPPOSITE[d]]);
    }
    stats.domainIntersections+=6;
    return observe(last,x,y,z);
  });
  return solve;
}
