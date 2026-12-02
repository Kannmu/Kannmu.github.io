// Socket dimensions are shared by ramps, bridge decks and horizontal landings.
export const PLANK_DEPTH = .24;
export const EAVE_HEIGHT = 2.96;
export const CELL_TOP = 3.70;
export const CELL_BOTTOM = -.50;
export const RAIL = Object.freeze({ top: 1.064, depth: .104, radius: .056, post: .072, inset: .08 });

// Square andon and tsuri-doro share fitted timber frames. The paper is a
// closed, waisted shell; luminance peaks in the middle of each individual pane.
export function paperLantern(mesh, x, y, z, size, hanging, anchor, surface) {
  const h = (hanging ? .48 : .56) * size, r = (hanging ? .164 : .15) * size;
  mesh.lamps.push(x, y + h * .5, z, size);
  const ring = (radius, yy) => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) => [x+i*radius, yy, z+j*radius]);
  const steps=mesh.detail?4:2;
  const shell=Array.from({length:steps+1},(_,i)=>{
    const t=i/steps; return ring(r*(1-.12*Math.sin(Math.PI*t)),y+h*t);
  });
  const mix = (a,b,t) => a.map((v,k) => v+(b[k]-v)*t);
  for (let d=0; d<4; d++) {
    const e=(d+1)&3, normal=[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]][d];
    const rows=shell.map(row=>Array.from({length:steps+1},(_,i)=>mix(row[d],row[e],i/steps)));
    for (let j=0;j<steps;j++) for(let i=0;i<steps;i++) {
      const corners=[[j,i],[j,i+1],[j+1,i+1],[j+1,i]];
      if((j<steps/2)!==(i<steps/2)) corners.push(corners.shift());
      const first=mesh.vertices;
      mesh.quad(corners.map(([k,l])=>rows[k][l]),surface.flame,0,normal);
      // A rigid mount may reverse winding; color by position through its writer.
      mesh.vertexTones(first,surface.flame,corners.map(([k,l])=>Math.round(7*Math.sin(Math.PI*k/steps)*Math.sin(Math.PI*l/steps))));
    }
  }
  for(const [j,normal] of [[0,-1],[steps,1]]) for(let d=0;d<4;d++) {
    const a=shell[j][d],b=shell[j][(d+1)&3],center=[x,a[1],z];
    for(let i=0;i<steps;i++) mesh.quad([mix(a,b,i/steps),mix(a,b,(i+1)/steps),center],surface.flame,0,[0,normal,0]);
  }
  const block=(r,lo,hi,m,shade)=>mesh.block(x-r,lo,z-r,x+r,hi,z+r,m,shade);
  const trim=.042*size;
  block(r*1.17,y-trim,y+trim*.5,surface.beam,4);
  block(r*1.20,y+h-trim*.5,y+h+trim,surface.lacquer,4);
  for (const [i,j,thickness] of [[-1,-1,.014],[-1,1,.014],[1,-1,.014],[1,1,.014],
    [0,-1,.0065],[0,1,.0065],[-1,0,.0065],[1,0,.0065]]) {
    const post=thickness*size;
    const wood=shell.map(([p])=>{
      const w=x-p[0]+((i&&j)?-.35:.60)*post,px=x+i*w,pz=z+j*w;
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[px+u*post,p[1],pz+v*post]);
    });
    mesh.quad(wood[0],surface.beam,4,[0,-1,0]);mesh.quad(wood.at(-1),surface.beam,4,[0,1,0]);
    for(let k=1;k<wood.length;k++) for(let f=0;f<4;f++) {
      const n=(f+1)&3;
      mesh.quad([wood[k-1][f],wood[k][f],wood[k][n],wood[k-1][n]],surface.beam,4,[[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]][f]);
    }
  }
  const base=hanging?y+h+trim:y-trim, mount=anchor??base+(hanging?.15:-.15)*size;
  if(hanging) {
    const lift=Math.min(.092*size,Math.max(0,mount-base)),stem=.010*size,spread=.051*size;
    for(const sign of [-1,1]) mesh.block(x+sign*spread-stem,base,z-stem,x+sign*spread+stem,base+lift,z+stem,surface.brass,4);
    mesh.block(x-spread-stem,base+lift-.013*size,z-stem,x+spread+stem,base+lift,z+stem,surface.brass,4);
    block(.014*size,base+lift,mount,surface.brass,4);
  } else {
    const rise=Math.max(0,base-mount),foot=Math.min(.041*size,rise*.28),cap=Math.min(.032*size,rise*.24);
    block(.093*size,mount,mount+foot,surface.lacquer,4);
    block(.045*size,mount+foot,base-cap,surface.beam,4);
    block(.083*size,base-cap,base,surface.beam,4);
  }
}
