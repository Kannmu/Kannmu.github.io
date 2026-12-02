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
  const vox = new Map(), { boxes, position, palette, flightFaces, flightSkip } = g;
  const yShift=voxelHeightOffset(cy), shifted = ([x,y,z]) => [x,y+yShift,z];
  const mark = (x,y,z,flags) => { const k=key(x,y,z); vox.set(k,(vox.get(k) || 0) | flags); };
  const doors = new Set();
  for (let i=0; i<(g.fixtures?.length||0); i+=5) {
    if (g.fixtures[i+3]===2) doors.add(g.fixtures[i+4]>>>2);
  }
  // A sliding panel owns its live collider and light. Baking its closed pose
  // here would leave a dark, immovable wall across the opened doorway.
  const skip = i => doors.has(i) || Boolean(flightSkip?.[i>>>5] & (1 << (i&31)));
  let boxCount=0, emitCount=0;
  for (let i=0; rayScene && i<boxes.length; i+=6) if (!skip(i/6)) boxCount++;
  const material = i => palette[g.index[i]] >>> 3;
  const source = m => m===4 ? 2 : m===5 ? 8 : m===6 ? 4 : 0;
  if (rayScene) for (let i=0;i<g.index.length;i+=3) if (source(material(i))) emitCount++;
  const rays = rayScene ? new Float32Array(12 * (12*boxCount+(flightFaces?.length||0)/9+emitCount)) : null;
  let cursor=0;
  function ray(a,b,c,flags=0) {
    if (!rays) return;
    rays.set(a,cursor); rays.set(b,cursor+3); rays.set(c,cursor+6);
    if (flags) rays.set(colors[flags],cursor+9);
    cursor+=12;
  }
  for (let i=0; i<(boxes?.length||0); i+=6) {
    if (skip(i/6)) continue; // true sloping skin follows below
    const [x,y,z,X,Y,Z]=boxes.subarray(i,i+6);
    for(let k=Math.floor(z);k<Math.ceil(Z);k++) for(let j=Math.floor(y+yShift);j<Math.ceil(Y+yShift);j++)
      for(let h=Math.floor(x);h<Math.ceil(X);h++) mark(h,j,k,1);
    if (rays) {
      const p=Array.from({length:8},(_,k)=>[k&1?X:x,k&2?Y:y,k&4?Z:z]);
      for (const [a,b,c,d] of cubeFaces) { ray(p[a],p[b],p[c]); ray(p[a],p[c],p[d]); }
    }
    if ((i/6&255)===255) yield;
  }
  for(let i=0; i<(flightFaces?.length||0); i+=9) {
    const p=k=>Array.from(flightFaces.subarray(i+k,i+k+3));
    const a=p(0),b=p(3),c=p(6);
    raster(shifted(a),shifted(b),shifted(c),1,mark); ray(a,b,c);
    if ((i/9&255)===255) yield;
  }
  const readVertex = id => [position[id*3]/POSITION_SCALE,position[id*3+1]/POSITION_SCALE,position[id*3+2]/POSITION_SCALE];
  for(let i=0; i<g.index.length; i+=3) {
    const emit=source(material(i));
    // Outlines have no collision packet. Rasterize the actual shell for their GI shadows.
    if (emit || !boxes?.length) {
      const a=readVertex(g.index[i]),b=readVertex(g.index[i+1]),c=readVertex(g.index[i+2]);
      raster(shifted(a),shifted(b),shifted(c),emit|1,mark);
      if (emit) ray(a,b,c,emit);
    }
    if ((i/3&1023)===1023) yield;
  }
  const timbers=g.timberInstances;
  for(let i=0;i<(timbers?.length||0);i+=7) {
    const [x,y,z,w,h,d]=timbers.subarray(i,i+6);
    for(let k=Math.floor(z-d/2);k<Math.ceil(z+d/2);k++) for(let j=Math.floor(y+yShift-h/2);j<Math.ceil(y+yShift+h/2);j++)
      for(let s=Math.floor(x-w/2);s<Math.ceil(x+w/2);s++) mark(s,j,k,1);
    if ((i/7&255)===255) yield;
  }
  for(let i=0;i<g.lamps.length;i+=4) mark(Math.floor(g.lamps[i]),Math.floor(g.lamps[i+1]+yShift),Math.floor(g.lamps[i+2]),4);
  const lightVoxels=new Int16Array(vox.size*4);
  let j=0;
  for (const [k,flags] of vox) {
    lightVoxels[j++]=(k&511)-256; lightVoxels[j++]=((k>>>9)&511)-256; lightVoxels[j++]=(k>>>18)-256; lightVoxels[j++]=flags;
    if ((j&16383)===0) yield;
  }
  return rays ? {lightVoxels,lightTriangles:rays} : {lightVoxels};
}
