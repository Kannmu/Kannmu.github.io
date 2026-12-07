import {UNIT} from './wfc3d.js';
import {PLAYER_HEIGHT, PLAYER_RADIUS, canStand, spatialIndex, supportAt, surfaceHeight, walkDistance} from './physics.js';

// A world-aligned lattice (25 samples per 5 m module, per walkable storey).
// Architecture cells, their sockets, and rendered triangles are NOT navigation edges.
export const NAV_SPACING = 1;
const EPS=1e-8, LOCAL=1.65*NAV_SPACING, RING_SKIN=.0001;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const horiz=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const key=(x,z)=>`${x},${z}`;
export function inGoalRegion(pose,target) {
  const r=target.radius??0;
  return horiz(pose,target)<=r+EPS && Math.abs(pose.y-target.y)<=(r>0?.35:EPS)+EPS;
}
class Heap {
  a=[];
  push(id,w) {
    const a=this.a;let i=a.length;a.push(null);
    while(i>0) { const j=(i-1)>>1;if(a[j][1]<=w) break;a[i]=a[j];i=j; }
    a[i]=[id,w];
  }
  pop() {
    const a=this.a,first=a[0],last=a.pop();if(!a.length) return first;
    let i=0;
    while(i*2+1<a.length) {
      let j=i*2+1;if(j+1<a.length&&a[j+1][1]<a[j][1]) j++;
      if(last[1]<=a[j][1]) break;a[i]=a[j];i=j;
    }
    a[i]=last;return first;
  }
}
export function createNavGraph(scene) {
  const chunks=Array.isArray(scene)?scene:[scene], index=spatialIndex(scene);
  const nodes=[], columns=new Map(), cells=new Map(), adjacency=new Map(), fieldCache=new Map();
  const cost=(a,b)=>walkDistance(scene,a,b);
  function insert(x,y,z,grid) {
    const k=key(Math.floor(x),Math.floor(z)), col=columns.get(k)??[];
    if(col.some(i=>dist(nodes[i].p,{x,y,z})<EPS)) return;
    const p=supportAt(scene,x,z,y);
    if(!p||Math.abs(p.y-y)>.002||!canStand(scene,p)) return;
    const i=nodes.length;
    nodes.push({p,edges:[]});col.push(i);columns.set(k,col);
    const cell=cells.get(p.cellId)??{id:p.cellId,center:p,floor:p.floor,area:0,index:i};
    const cx=(Math.floor(x/UNIT)+.5)*UNIT,cz=(Math.floor(z/UNIT)+.5)*UNIT;
    if(Math.hypot(x-cx,z-cz)<Math.hypot(cell.center.x-cx,cell.center.z-cz)) {cell.center=p;cell.index=i;}
    if(grid) cell.area+=NAV_SPACING**2;
    cells.set(cell.id,cell);
    if(!adjacency.has(cell.id)) adjacency.set(cell.id,new Map());
  }
  for(const s of index.surfaces) {
    for(let i=Math.ceil(s.minX/NAV_SPACING-.5);i<=Math.floor(s.maxX/NAV_SPACING-.5);i++) for(let j=Math.ceil(s.minZ/NAV_SPACING-.5);j<=Math.floor(s.maxZ/NAV_SPACING-.5);j++) {
      const x=(i+.5)*NAV_SPACING,z=(j+.5)*NAV_SPACING;insert(x,surfaceHeight(s,x,z),z,true);
    }
  }
  for(const chunk of chunks) {
    for(const p of chunk.navSeeds??[]) insert(p.x,p.y,p.z,false);
    // The start gate and ring furniture can be much smaller than one grid cell.
    // Add tangencies around nearby columns: without these the first connector
    // can walk away from the destination just to clear a post by a few cm.
    const anchors=[chunk.spawn,chunk.home,...(chunk.monoliths??[])].filter(Boolean);
    for(const p of anchors) {
      insert(p.x,p.y,p.z,false);
      for(const b of chunk.collision.boxes) {
        if(b.maxY<=p.y+.01||b.minY>=p.y+PLAYER_HEIGHT||b.maxX<p.x-2||b.minX>p.x+2||b.maxZ<p.z-2||b.minZ>p.z+2) continue;
        const r=PLAYER_RADIUS/Math.cos(Math.PI/8)+.002;
        for(const [x,signX] of [[b.minX,-1],[b.maxX,1]]) for(const [z,signZ] of [[b.minZ,-1],[b.maxZ,1]]) for(const angle of [0,Math.PI/4,Math.PI/2]) {
          const xx=x+signX*r*Math.cos(angle),zz=z+signZ*r*Math.sin(angle);
          if(Math.hypot(xx-p.x,zz-p.z)<=2.5) insert(xx,p.y,zz,false);
        }
      }
    }
  }
  function* near(p,r) {
    for(let x=Math.floor(p.x-r);x<=Math.floor(p.x+r);x++) for(let z=Math.floor(p.z-r);z<=Math.floor(p.z+r);z++) {
      for(const i of columns.get(key(x,z))??[]) if(horiz(nodes[i].p,p)<=r+EPS) yield i;
    }
  }
  let edges=0;
  function connect(i,j) {
    const a=nodes[i],b=nodes[j];
    if(Math.abs(a.p.y-b.p.y)>horiz(a.p,b.p)+.004) return;
    const w=cost(a.p,b.p);
    if(!Number.isFinite(w)) return;
    // Multi-valued support at a landing or intersecting surface must be legal from
    // both sides before Dijkstra is allowed to treat this as an undirected edge.
    if(Math.abs(a.p.y-b.p.y)>EPS && !Number.isFinite(cost(b.p,a.p))) return;
    a.edges.push([j,w]);b.edges.push([i,w]);edges++;
    if(a.p.cellId!==b.p.cellId) {
      // Report metre-valued centre-to-centre estimates for the exploration map.
      // Never use this coarse adjacency to price a route or prove reachability.
      const ac=cells.get(a.p.cellId),bc=cells.get(b.p.cellId);
      const weight=dist(ac.center,a.p)+w+dist(b.p,bc.center);
      const m=adjacency.get(ac.id),n=adjacency.get(bc.id);
      if(weight<(m.get(bc.id)??Infinity)){m.set(bc.id,weight);n.set(ac.id,weight);}
    }
  }
  for(let i=0;i<nodes.length;i++) for(const j of near(nodes[i].p,LOCAL)) if(j<i) connect(j,i);

  function resolve(p) {
    if(typeof p==='string') return cells.get(p)?.center??null;
    if(!p) return null;
    if(p.pose||p.position) return resolve(p.pose??p.position);
    if(!Number.isFinite(p.x)) return cells.get(p.cellId??p.id)?.center??null;
    const q=supportAt(scene,p.x,p.z,p.y);
    return q && Math.abs(q.y-p.y)<.02 && canStand(scene,q) ? q : null;
  }
  function targetOf(t) {
    if(typeof t==='string'||!Number.isFinite(t?.x)) return resolve(t);
    return [t.x,t.y,t.z,t.radius??0].every(Number.isFinite) && (t.radius??0)>=0 ? t : null;
  }
  function links(p) {
    const out=[];
    for(const i of near(p,LOCAL)) {
      if(Math.abs(nodes[i].p.y-p.y)>LOCAL) continue;
      const w=cost(p,nodes[i].p);if(Number.isFinite(w)) out.push([i,w]);
    }
    return out;
  }
  // A ring is a walkable region, not a landmark's (usually solid) centre. Price
  // the reachable arc. Never subtract its radius from the cost of a path through a wall.
  function finish(p,t) {
    if(inGoalRegion(p,t)) return {p,w:0};
    const h=horiz(p,t), r=Math.max(0,(t.radius??0)-RING_SKIN);
    const f=h>EPS?Math.min(1,r/h):0,x=t.x+f*(p.x-t.x),z=t.z+f*(p.z-t.z);
    let q=supportAt(scene,x,z,t.y);
    // A ramp inside the vertical tolerance need not be exactly at the ring centre's y.
    if(!q&&r>0) for(const offset of [.15,-.15,.30,-.30]) if((q=supportAt(scene,x,z,t.y+offset))) break;
    if(!q||!inGoalRegion(q,t)||!canStand(scene,q)) return null;
    const w=cost(p,q);return Number.isFinite(w)?{p:q,w}:null;
  }
  function dijkstra(seeds) {
    const d=new Float64Array(nodes.length).fill(Infinity),next=new Int32Array(nodes.length).fill(-1),heap=new Heap();
    for(const [i,w] of seeds) if(w<d[i]) {d[i]=w;heap.push(i,w);}
    while(heap.a.length) {
      const [i,w]=heap.pop();if(w!==d[i]) continue;
      for(const [j,l] of nodes[i].edges) if(w+l+EPS<d[j]) {d[j]=w+l;next[j]=i;heap.push(j,w+l);}
    }
    return {d,next};
  }
  function field(t) {
    const k=`${t.x}/${t.y}/${t.z}/${t.radius??0}`;
    if(fieldCache.has(k)) return fieldCache.get(k);
    const tails=new Map(), starts=[];
    for(const i of near(t,(t.radius??0)+LOCAL)) {
      const hit=finish(nodes[i].p,t);if(hit) {starts.push([i,hit.w]);tails.set(i,hit.p);}
    }
    // Additional boundary samples resolve partially occluded disks and narrow
    // approaches where a nearby node's radial projection lies inside a pillar.
    if(t.radius>0) {
      const n=Math.max(16,Math.ceil(2*Math.PI*t.radius/.45)),r=Math.max(0,t.radius-RING_SKIN);
      for(let j=0;j<n;j++) {
        const angle=j*2*Math.PI/n,x=t.x+r*Math.cos(angle),z=t.z+r*Math.sin(angle);
        const q=supportAt(scene,x,z,t.y);if(!q||!canStand(scene,q)||!inGoalRegion(q,t)) continue;
        for(const [i,w] of links(q)) {
          const old=tails.get(i);if(old&&cost(nodes[i].p,old)<=w) continue;
          starts.push([i,w]);tails.set(i,q);
        }
      }
    }
    const f={...dijkstra(starts),tails};fieldCache.set(k,f);
    if(fieldCache.size>12) fieldCache.delete(fieldCache.keys().next().value);
    return f;
  }
  function query(from,targets,path) {
    const empty={distance:Infinity,waypoints:[],cells:[]},p=resolve(from);if(!p) return empty;
    let best=Infinity,first=-1,winner=null,end=null,options;
    for(const item of Array.isArray(targets)||targets instanceof Set?targets:[targets]) {
      const t=targetOf(item);if(!t) continue;
      // If the direct distance attains the planar lower bound, no graph path can be shorter.
      const lower=Math.max(0,horiz(p,t)-(t.radius??0));if(lower>best+EPS) continue;
      const direct=lower<=LOCAL+EPS ? finish(p,t) : null;
      if(direct&&direct.w<best) {best=direct.w;end=direct.p;first=-1;winner=null;}
      if(best<=lower+RING_SKIN+EPS) continue;
      const f=field(t);options??=links(p);
      for(const [i,w] of options) if(w+f.d[i]+EPS<best) {best=w+f.d[i];first=i;winner=f;}
    }
    if(!path||!Number.isFinite(best)) return {...empty,distance:best};
    const waypoints=[],visited=[];
    function append(q) {if(!waypoints.length||dist(waypoints.at(-1),q)>EPS) waypoints.push({...q}); if(visited.at(-1)!==q.cellId) visited.push(q.cellId);}
    function stepTo(q) {
      const a=waypoints.at(-1);
      // A long clear approach may traverse both landings and an inclined slab.
      // Include support breaks so map/profile polylines never flatten that slope.
      if(horiz(a,q)>LOCAL+EPS || Math.abs(a.y-q.y)>EPS) walkDistance(scene,a,q,append);
      append(q);
    }
    append(p);
    if(winner) {let i=first;for(;;){stepTo(nodes[i].p);if(winner.next[i]<0) break;i=winner.next[i];}end=winner.tails.get(i);}
    stepTo(end);return {distance:best,waypoints,cells:visited};
  }
  let topology;
  function validate() {
    if(topology) return {...topology};
    const seen=new Set();let components=0,reached=0;
    for(let i=0;i<nodes.length;i++) if(!seen.has(i)) {
      const queue=[i];seen.add(i);components++;
      for(let q=0;q<queue.length;q++) for(const [j] of nodes[queue[q]].edges) if(!seen.has(j)) {queue.push(j);seen.add(j);}
      reached=Math.max(reached,queue.length);
    }
    // Count cycles at the architecture-cell scale, ignoring corner-only diagonals.
    // Counting fine-grid diagonals would report a loop even in a single empty room.
    const parent=new Map();
    function root(k) {while(parent.has(k)){const n=parent.get(k);if(parent.has(n)) parent.set(k,parent.get(n));k=n;}return k;}
    let hasLoop=false,crossLayer=false;
    for(const [id,m] of adjacency) for(const [other] of m) if(id<other) {
      const [x,f,z]=id.split(',').map(Number),[xx,ff,zz]=other.split(',').map(Number);
      if(f!==ff) crossLayer=true;if(x!==xx&&z!==zz) continue;
      const a=root(id),b=root(other);if(a===b) hasLoop=true;else parent.set(a,b);
    }
    // Contract connected same-floor fine nodes; crossing the same ramp on five
    // parallel lattice tracks is ONE vertical connection, not five alternate stairs.
    const plane=new Int32Array(nodes.length).fill(-1);let pieces=0;
    for(let i=0;i<nodes.length;i++) if(plane[i]<0) {
      const queue=[i];plane[i]=pieces++;
      for(let q=0;q<queue.length;q++) for(const [j] of nodes[queue[q]].edges) if(plane[j]<0&&nodes[j].p.floor===nodes[i].p.floor){plane[j]=plane[i];queue.push(j);}
    }
    const ascents=new Map(),inclines=index.surfaces.filter(s=>Number.isFinite(s.highY));
    for(let i=0;i<nodes.length;i++) for(const [j] of nodes[i].edges) if(i<j&&plane[i]!==plane[j]) {
      const a=nodes[i].p,b=nodes[j].p,x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=(a.y+b.y)/2;
      const flight=inclines.findIndex(s=>x>=s.minX-EPS&&x<=s.maxX+EPS&&z>=s.minZ-EPS&&z<=s.maxZ+EPS&&Math.abs(surfaceHeight(s,x,z)-y)<.1);
      if(flight<0) continue;
      const lo=Math.min(plane[i],plane[j]),hi=Math.max(plane[i],plane[j]);ascents.set(`${lo}/${hi}/${flight}`,[lo,hi]);
    }
    parent.clear();let hasVerticalLoop=false;
    for(const [lo,hi] of ascents.values()){const a=root(lo),b=root(hi);if(a===b) hasVerticalLoop=true;else parent.set(a,b);}
    topology={connected:components===1,components,reached,nodes:nodes.length,edges,crossLayer,hasLoop,hasVerticalLoop,verticalTransitions:ascents.size};return {...topology};
  }
  const route=(a,b)=>query(a,b,true),distance=(a,b)=>query(a,b,false).distance;
  function distancesFrom(p) {const start=resolve(p);if(!start) return new Map();const {d}=dijkstra(links(start));return new Map([...cells].map(([id,c])=>[id,d[c.index]]));}
  return {route,distance,path:(a,b)=>route(a,b).cells,distancesFrom,validate,adjacency,cells};
}
