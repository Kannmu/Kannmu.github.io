import { FACE, OPPOSITE } from './world-native-grid.js';
import { mod } from './world-native-hash.js';
import { COMPAT, ALL, CERTIFICATE, BYTE_ROWS, bitset } from './world-native-rules.js';

// The cubic face graph is bipartite. Even cells sharing an odd neighbor are
// distance two apart. This seven-coloring separates all 18 such offsets.
const rank = (x,y,z) => mod(mod(x,7)+2*mod(y,7)+3*mod(z,7),7);
const even = (x,y,z) => ((x^y^z)&1)===0;
const contacts = FACE.map(([dx,dy,dz],d)=>FACE.flatMap(([ex,ey,ez],f)=>f===OPPOSITE[d]?[]:[{dx:dx+ex,dy:dy+ey,dz:dz+ez,face:OPPOSITE[f]}]));
const intersect=(into,row)=>{for(let w=0;w<into.length;w++) into[w]&=row[w];};

// An unobserved EVEN site is provisionally represented by a bearing certificate,
// never by a pinned module. The invariant is: every adjacent ODD site has a
// nonempty domain under those provisional assignments. Before replacing a
// certificate we project the other five assignments at EACH neighbor back onto
// the current wave. The certificate is always one feasible choice by induction;
// it gets no special probability. After the seven observations all odd sites
// are independent, with nonempty exact domains. No restarting, patch borders,
// lookup template, finite envelope, or unbounded vertical recursion is involved.
export function structuralWave(memo,observe,stats,certificate=()=>CERTIFICATE) {
  const projected=bitset();
  function project(bits,face) {
    projected.fill(0);
    const tables=BYTE_ROWS[face],words=bits.length;
    for(let i=0;i<tables.length;i++) {
      const n=(bits[i>>>2]>>>(8*(i&3)))&255;
      if(!n) continue;
      const lut=tables[i],start=n*words;
      for(let w=0;w<words;w++) projected[w]|=lut[start+w];
    }
    return projected;
  }
  const solve=memo((x,y,z)=>{
    const options=ALL.slice();
    if(even(x,y,z)) {
      const color=rank(x,y,z);
      for(let d=0;d<6;d++) {
        const odd=ALL.slice();
        for(const n of contacts[d]) {
          const nx=x+n.dx,ny=y+n.dy,nz=z+n.dz;
          const source=rank(nx,ny,nz)<color ? solve(nx,ny,nz).id : certificate(nx,ny,nz);
          intersect(odd,COMPAT[source][n.face]);
        }
        intersect(options,project(odd,OPPOSITE[d]));
      }
      stats.domainIntersections+=36;
    } else {
      for(let d=0;d<6;d++) {
        const [dx,dy,dz]=FACE[d];
        intersect(options,COMPAT[solve(x+dx,y+dy,z+dz).id][OPPOSITE[d]]);
      }
      stats.domainIntersections+=6;
    }
    return observe(options,x,y,z);
  });
  return solve;
}
