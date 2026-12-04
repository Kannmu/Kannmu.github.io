// Rectilinear joinery is compiled once, not tested against other cells per ray.
export const WALK_HALF = 1.42;
export const CHAMFER = 4, FRAME = 8, FLIGHT = 16, HANDRAIL = 32;

function subtractBox(box, cutter) {
  const lo = box[0].map((v, k) => Math.max(v, cutter[0][k]));
  const hi = box[1].map((v, k) => Math.min(v, cutter[1][k]));
  if (lo.some((v, k) => v >= hi[k] - 1e-8)) return [box];
  const core = box.map(p => [...p]), pieces = [];
  for (let k = 0; k < 3; k++) {
    if (core[0][k] < lo[k] - 1e-8) {
      const piece = core.map(p => [...p]); piece[1][k] = lo[k]; pieces.push(piece);
      core[0][k] = lo[k];
    }
    if (core[1][k] > hi[k] + 1e-8) {
      const piece = core.map(p => [...p]); piece[0][k] = hi[k]; pieces.push(piece);
      core[1][k] = hi[k];
    }
  }
  return pieces;
}

function bounds(x, y, z, hx, hy, hz) {
  return [[x-hx,y-hy,z-hz],[x+hx,y+hy,z+hz]];
}

// Subtraction order can leave coplanar pieces of the same timber. Fuse only
// full matching faces; no silhouette, recess or material boundary is lost.
function fuse(boxes){
  const same=(a,b)=>Math.abs(a-b)<1e-8;
  for(let k=0;k<3;k++){
    const groups=new Map();
    for(const box of boxes){
      const signature=box.flatMap(p=>p.filter((_,i)=>i!==k)).map(x=>Math.round(x*1e8)).join(',');
      if(!groups.has(signature))groups.set(signature,[]);
      groups.get(signature).push(box);
    }
    boxes=[];
    for(const group of groups.values()){
      group.sort((a,b)=>a[0][k]-b[0][k]);let prev;
      for(const b of group){
        if(prev&&same(prev[1][k],b[0][k]))prev[1][k]=b[1][k];
        else{boxes.push(b);prev=b;}
      }
    }
  }
  return boxes;
}

// The frame owns both crossing top rails. Posts keep even their 2 mm
// shoulders: trim the occupied rail volume, not the whole top of the post.
export function atriumGuard(frame, post, floor) {
  const owned = [], supports = [], piecesToEmit=[];
  for (const [rise,height,thickness,material] of [[.99,.048,.045,2],[.49,.031,.033,1]]) {
    frame(floor+rise,height,1.79,thickness,1.84,material);
    for (const s of [-1,1]) {
      owned.push(bounds(0,floor+rise,s*1.79,1.84,height,thickness));
      owned.push(bounds(s*1.79,floor+rise,0,thickness,height,1.84));
    }
  }
  for (const s of [-1,1]) for (const t of [-1.77,0,1.77]) {
    supports.push(bounds(t,floor+.51,s*1.79,.047,.51,.047));
    supports.push(bounds(s*1.79,floor+.51,t,.047,.51,.047));
  }
  for (const support of supports) {
    let pieces = [support];
    for (const cutter of owned) pieces = pieces.flatMap(p => subtractBox(p,cutter));
    piecesToEmit.push(...pieces);
    owned.push(support);
  }
  for(const [lo,hi] of fuse(piecesToEmit)){
    post(lo.map((v,k)=>(v+hi[k])*.5),lo.map((v,k)=>(hi[k]-v)*.5));
  }
}

// A frame is a single solid: two pairs of bars with possibly projecting
// ends. This also covers a deck minus a square well (bar ends flush).
export function boxDistance(x,y,z) {
  return Math.hypot(Math.max(0,x),Math.max(0,y),Math.max(0,z))+Math.min(0,Math.max(x,y,z));
}
export function frameDistance(x,y,z,end,height,axis,width) {
  const a=Math.abs(x), b=Math.abs(z), v=Math.abs(y)-height;

  return Math.min(boxDistance(a-end,v,Math.abs(b-axis)-width),
    boxDistance(Math.abs(a-axis)-width,v,b-end));
}
