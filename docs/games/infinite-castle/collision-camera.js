import { POSITION_SCALE } from '../foldlight/kit-mesh.js';
import { cameraCell } from './collision-packet.js';
import { boxDistance, sweep, triangleDistance, visitLand } from './flight-contact.js';

export const CAMERA_RADIUS = .18;
const SKIN = .00015;
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub = (a,b) => a.map((n,k)=>n-b[k]);
const add = (a,v,t) => a.map((n,k)=>n+v[k]*t);

function renderSurfaces(chunk, p, bounds, box, tri) {
  const { cameraGrid:g, cameraBins:bins, cameraTriangles:ids, cameraPosition:pos, cameraIndex:idx } = chunk;
  if (g) {
    const nx=g[3]-g[0]+1, ny=g[4]-g[1]+1;
    const lo = [0,1,2].map(k=>Math.max(0,cameraCell(bounds[k])-g[k]));
    const hi = [0,1,2].map(k=>Math.min(g[k+3]-g[k],cameraCell(bounds[k+3])-g[k]));
    const seen = new Set();
    const vertex = i => [pos[i*3]/POSITION_SCALE,pos[i*3+1]/POSITION_SCALE,pos[i*3+2]/POSITION_SCALE];
    for (let z=lo[2];z<=hi[2];z++) for (let y=lo[1];y<=hi[1];y++) for (let x=lo[0];x<=hi[0];x++) {
      const cell=(z*ny+y)*nx+x;
      for (let j=bins[cell];j<bins[cell+1];j++) {
        const i=ids[j];
        if (seen.has(i)) continue;
        seen.add(i);
        const a=idx[i]*3, b=idx[i+1]*3, c=idx[i+2]*3;
        let outside=false;
        for (let k=0;k<3;k++) {
          if (Math.min(pos[a+k],pos[b+k],pos[c+k])>bounds[k+3]*POSITION_SCALE ||
              Math.max(pos[a+k],pos[b+k],pos[c+k])<bounds[k]*POSITION_SCALE) { outside=true; break; }
        }
        if (!outside) tri(p,vertex(idx[i]),vertex(idx[i+1]),vertex(idx[i+2]));
      }
    }
  }
  const timbers=chunk.cameraTimbers;
  for (let i=0;i<(timbers?.length??0);i+=7) {
    const b=[0,1,2,3,4,5].map(k=>timbers[i+k%3]+(k<3?-.5:.5)*timbers[i+3+k%3]);
    if (b[0]<=bounds[3] && b[1]<=bounds[4] && b[2]<=bounds[5] && b[3]>=bounds[0] && b[4]>=bounds[1] && b[5]>=bounds[2]) box(p,b);
  }
  // The actual instance transform includes a chime's current swing. Positions
  // are local metres, independent of the renderer's floating world origin.
  for (const item of chunk.view?.fixtures ?? []) {
    const reach=item.kind===2 ? 2.8 : 1;
    if (!item.cameraShape || item.x+reach<bounds[0] || item.x-reach>bounds[3] || item.y+reach<bounds[1] ||
        item.y-reach>bounds[4] || item.z+reach<bounds[2] || item.z-reach>bounds[5]) continue;
    item.cameraShape(p,tri);
  }
}

// A zero displacement is not a sweep: measure penetration even at rest. A
// center embedded in a box uses its nearest exit face, not a zero vector.
function query(land,p,v,overlap) {
  const radius=CAMERA_RADIUS, hit={fraction:1,depth:0,normal:null};
  function record(depth,normal) { if (depth>hit.depth) { hit.depth=depth; hit.normal=normal; } }
  function inspect(local,distance,faceNormal) {
    if (!overlap) return sweep(local,v,radius,distance,hit);
    const delta=distance(local), length=Math.hypot(...delta);
    if (length>=radius) return;
    const normal=length>1e-10 ? delta.map(n=>n/length) : faceNormal();
    if (normal) record(radius-length,normal);
  }
  function box(local,b) {
    const distance=boxDistance(...b);
    if (overlap && local.every((n,k)=>n>=b[k]&&n<=b[k+3])) {
      let depth=Infinity, normal;
      for (let k=0;k<3;k++) for (const sign of [-1,1]) {
        const gap=sign<0 ? local[k]-b[k] : b[k+3]-local[k];
        if (gap<depth) { depth=gap; normal=[0,0,0]; normal[k]=sign; }
      }
      record(radius+depth,normal);
    } else inspect(local,distance,()=>null);
  }
  function triangle(local,a,b,c) {
    const ab=sub(b,a), ac=sub(c,a);
    const n=[ab[1]*ac[2]-ab[2]*ac[1],ab[2]*ac[0]-ab[0]*ac[2],ab[0]*ac[1]-ab[1]*ac[0]];
    const len=Math.hypot(...n);
    if (len>1e-10) inspect(local,triangleDistance(a,b,c),()=>n.map(k=>k/len));
  }
  visitLand(land,p,v,radius,radius,box,triangle,(chunk,local,bounds)=>renderSurfaces(chunk,local,bounds,box,triangle),false);
  return hit;
}

function separate(land,point) {
  let p=point;
  for (let i=0;i<16;i++) {
    const h=query(land,p,[0,0,0],true);
    if (!h.normal) return p;
    p=add(p,h.normal,h.depth+SKIN);
  }
  return null;
}

export function protectCamera(land,desired,previous) {
  if (previous) {
    let p=separate(land,previous);
    if (p) {
      const safe=p;
      let v=sub(desired,p);
      for (let pass=0;pass<4;pass++) {
        const len=Math.hypot(...v);
        if (len<SKIN) break;
        const h=query(land,p,v,false);
        if (!h.normal) { p=add(p,v,1); break; }
        p=add(p,v,Math.max(0,h.fraction-SKIN/len));
        const inward=Math.min(0,dot(v,h.normal));
        v=v.map((n,k)=>(n-inward*h.normal[k])*(1-h.fraction));
      }
      return separate(land,p) ?? safe;
    }
  }
  // New detail can expose two intersecting parts (or a slit smaller than a
  // sphere). Never accept the last oscillating projection as a valid eye.
  const resolved=separate(land,desired);
  if (resolved) return resolved;
  // Loaded districts are finite. Expand only in the exceptional case where
  // the entire nearby search volume lacks a valid eye, e.g. fresh geometry
  // loaded around an old pose. Never return an unchecked point.
  for (let r=CAMERA_RADIUS; ; r*=2) for (const dy of [0,1,-1]) {
    for (let j=0;j<8;j++) {
      const a=j*Math.PI/4, p=add(desired,[Math.cos(a),dy,Math.sin(a)],r);
      const safe=separate(land,p);
      if (safe) return safe;
    }
  }
}
