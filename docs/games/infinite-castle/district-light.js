import { POSITION_SCALE } from '../foldlight/kit-mesh.js';
import { BAND_HEIGHT } from '../foldlight/grid.js';

// A district's Y origin falls on a decimetre, not necessarily a metre.
// Rasterize every packet on the same global 1m lattice before downsampling it.
export const voxelHeightOffset = cy => (Math.round((cy ?? 0) * BAND_HEIGHT * 10) % 10 + 10) % 10 / 10;

// Chunk-local metre coordinates fit in signed nine bits (packed render vertices
// are Int16 / 250). No absolute world coordinate enters this key.
const key = (x, y, z) => (x + 256) | ((y + 256) << 9) | ((z + 256) << 18);
const colors = { 2: [1.12, .53, .18], 4: [4.1, 1.8, .42], 8: [.07, .033, .018] };
const cubeFaces = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];

// Conservative triangle raster on its dominant plane. Projected edge tests
// include each voxel's footprint, so a thin eave or paper screen cannot vanish
// just because the voxel centre misses it.
function raster(a, b, c, flag, mark) {
  const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
  const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
  const w = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
  if (Math.abs(n[w]) < 1e-8) return;
  const i = (w+1)%3, j = (w+2)%3, sign = Math.sign(n[w]);
  const lo = a.map((q,k) => Math.floor(Math.min(q,b[k],c[k]))), hi = a.map((q,k) => Math.floor(Math.max(q,b[k],c[k])));
  const vertices = [a,b,c], edges = vertices.map((p,k) => {
    const q = vertices[(k+1)%3], dx=q[i]-p[i], dy=q[j]-p[j];
    return [-sign*dy, sign*dx, sign*(dy*p[i]-dx*p[j]) + (Math.abs(dx)+Math.abs(dy))*.5];
  });
  const di=n[i]/n[w], dj=n[j]/n[w], spread=(Math.abs(di)+Math.abs(dj))*.5;
  const q = [0,0,0];
  for (q[i]=lo[i]; q[i]<=hi[i]; q[i]++) for (q[j]=lo[j]; q[j]<=hi[j]; q[j]++) {
    const x=q[i]+.5, y=q[j]+.5;
    if (edges.some(e => e[0]*x + e[1]*y + e[2] < -1e-6)) continue;
    const h = a[w] - di*(x-a[i]) - dj*(y-a[j]);
    const end=Math.min(hi[w],Math.floor(h+spread));
    for (q[w]=Math.max(lo[w],Math.floor(h-spread)); q[w]<=end; q[w]++) mark(q[0],q[1],q[2],flag);
  }
}

export function* buildLightingPacket(g, rayScene, cy = 0) {
  const {macroBoxes: boxes=[], macroFaces: faces=[], position, palette, index, timberInstances: timbers=[]}=g;
  const vox = new Map(), yShift=voxelHeightOffset(cy), shifted=([x,y,z])=>[x,y+yShift,z];
  const mark=(x,y,z,flags)=>{const k=key(x,y,z); vox.set(k,(vox.get(k)||0)|flags);};
  // Only the structural writer knows whether a solid is a wall or a thin rail.
  // In particular, never infer macro occupancy from collision or emissive faces.
  for(let i=0;i<boxes.length;i+=6) {
    const [x,y,z,X,Y,Z]=boxes.subarray(i,i+6);
    for(let k=Math.floor(z);k<Math.ceil(Z);k++) for(let j=Math.floor(y+yShift);j<Math.ceil(Y+yShift);j++)
      for(let h=Math.floor(x);h<Math.ceil(X);h++) mark(h,j,k,1);
    if((i/6&255)===255) yield;
  }
  for(let i=0;i<faces.length;i+=9) {
    const p=k=>shifted(faces.subarray(i+k,i+k+3));
    raster(p(0),p(3),p(6),1,mark);
    if((i/9&255)===255) yield;
  }
  // Ray queries, unlike the voxel macro mask, see the actual visible triangles.
  const count=index.length/3+12*timbers.length/7;
  const rays=rayScene ? new Float32Array(count*12) : null;
  const materials=rayScene ? new Uint8Array(count) : null;
  const source=m=>m===4 ? 2 : m===5 ? 8 : m===6 ? 4 : 0;
  let cursor=0;
  function ray(a,b,c,material,flags) {
    if(!rays) return;
    rays.set(a,cursor); rays.set(b,cursor+3); rays.set(c,cursor+6);
    if(flags) rays.set(colors[flags],cursor+9);
    materials[cursor/12]=material; cursor+=12;
  }
  const vertex=id=>[position[3*id]/POSITION_SCALE,position[3*id+1]/POSITION_SCALE,position[3*id+2]/POSITION_SCALE];
  for(let i=0;i<index.length;i+=3) {
    const emit=source(palette[index[i]]>>>3);
    if(emit || rays) {
      const a=vertex(index[i]),b=vertex(index[i+1]),c=vertex(index[i+2]);
      if(emit) raster(shifted(a),shifted(b),shifted(c),emit,mark);
      ray(a,b,c,Math.round((palette[index[i]]+palette[index[i+1]]+palette[index[i+2]])/3),emit);
    }
    if((i/3&1023)===1023) yield;
  }
  if(rays) for(let i=0;i<timbers.length;i+=7) {
    const [x,y,z,w,h,d,m]=timbers.subarray(i,i+7);
    const p=Array.from({length:8},(_,k)=>[x+(k&1?.5:-.5)*w,y+(k&2?.5:-.5)*h,z+(k&4?.5:-.5)*d]);
    for(const [a,b,c,e] of cubeFaces) {ray(p[a],p[b],p[c],m,0); ray(p[a],p[c],p[e],m,0);}
    if((i/7&255)===255) yield;
  }
  for(let i=0;i<g.lamps.length;i+=4) mark(Math.floor(g.lamps[i]),Math.floor(g.lamps[i+1]+yShift),Math.floor(g.lamps[i+2]),4);
  const lightVoxels=new Int16Array(vox.size*4);
  let j=0;
  for (const [k,flags] of vox) {
    lightVoxels[j++]=(k&511)-256; lightVoxels[j++]=((k>>>9)&511)-256; lightVoxels[j++]=(k>>>18)-256; lightVoxels[j++]=flags;
    if ((j&16383)===0) yield;
  }
  return rays ? {lightVoxels,lightTriangles:rays,lightMaterials:materials} : {lightVoxels};
}
