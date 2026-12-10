import test from 'node:test';
import assert from 'node:assert/strict';
import {createRng,hash32} from '../../../public/gyms/wfc-spatial/core/rng.js';
import {generateWorld,compatible,UNIT,FLOOR_H,SOCKETS} from '../../../public/gyms/wfc-spatial/core/wfc3d.js';
import {buildScene} from '../../../public/gyms/wfc-spatial/core/mesh-builder.js';
import {canStand,raycast,EYE_HEIGHT,surfaceHeight} from '../../../public/gyms/wfc-spatial/core/physics.js';
import {createNavGraph,inGoalRegion} from '../../../public/gyms/wfc-spatial/core/navgraph.js';
const base=Object.freeze({seed:'42',complexity:2}),dirs=[[1,0,0],[0,0,1],[-1,0,0],[0,0,-1],[0,1,0],[0,-1,0]],op=[2,3,0,1,5,4];
const at=(w,x,f,z)=>w.cells[(f*w.depth+z)*w.width+x];

// Test arbitrary, including sloping, COPLANAR triangle pairs. Opposing internal skins
// are an error too. Intersection is evaluated in the dominant 2-D projection of the
// actual baked float buffers; meeting at a shared edge/vertex has zero area.
function assertNoCoplanarOverlap(mesh){
  const {indices,positions,normals}=mesh,groups=new Map(),eps=1e-6;
  const tri=(i,d)=>[positions[i*3+(d+1)%3],positions[i*3+(d+2)%3]];
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  function intersection(a,b){let poly=a;for(let i=0;i<3;i++){
    const c=b[i],d=b[(i+1)%3],keep=[];for(let j=0;j<poly.length;j++){
      const p=poly[j],q=poly[(j+1)%poly.length],u=cross(c,d,p),v=cross(c,d,q);
      if(u>=0)keep.push(p);if((u>0&&v<0)||(v>0&&u<0)){const t=u/(u-v);keep.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
    }poly=keep;if(poly.length<3)return 0;}
    let area=0;for(let i=1;i<poly.length-1;i++)area+=Math.abs(cross(poly[0],poly[i],poly[i+1]))*.5;return area;
  }
  for(let k=0;k<indices.length;k+=3){const i=indices[k],n=Array.from(normals.subarray(i*3,i*3+3)),d=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs))),s=Math.sign(n[d]),N=n.map(x=>s*x);
    const offset=N.reduce((a,x,j)=>a+x*positions[i*3+j],0),key=[...N,offset].map(x=>Math.round(x*1e5)).join('/');
    const p=[tri(i,d),tri(indices[k+1],d),tri(indices[k+2],d)];if(s<0)p.reverse();
    assert.ok(cross(...p)>1e-10,`degenerate/reversed triangle ${k/3}`);
    const x=Math.min(...p.map(v=>v[0])),X=Math.max(...p.map(v=>v[0])),y=Math.min(...p.map(v=>v[1])),Y=Math.max(...p.map(v=>v[1]));
    let bins=groups.get(key);if(!bins)groups.set(key,bins=new Map());const candidates=new Set(),a={p,x,X,y,Y,k};
    for(let bx=Math.floor(x/4);bx<=Math.floor(X/4);bx++)for(let by=Math.floor(y/4);by<=Math.floor(Y/4);by++){
      const id=`${bx}/${by}`;let list=bins.get(id);if(!list)bins.set(id,list=[]);for(const q of list)candidates.add(q);list.push(a);}
    for(const q of candidates)if(Math.min(X,q.X)-Math.max(x,q.x)>eps&&Math.min(Y,q.Y)-Math.max(y,q.y)>eps){
      const overlap=intersection(p,q.p);assert.ok(overlap<2e-6,`coplanar triangles ${k/3},${q.k/3}: ${overlap} m² projected`);}
  }
}

test('UTF-16 seed streams are stable and independent across purposes',()=>{
  const a=createRng('庭 / 18446744073709551631','wave'),b=createRng('庭 / 18446744073709551631','wave');
  assert.deepEqual(Array.from({length:64},a.uint32),Array.from({length:64},b.uint32));
  assert.notEqual(hash32('庭✨','wave'),hash32('庭✨','materials'));assert.notEqual(hash32('9007199254740993'),hash32('9007199254740992'));
  assert.equal(UNIT,5);assert.equal(FLOOR_H,3.8);
});

test('six-way propagation, rotated sockets, supported bridges and connected cross-storey cycles',()=>{
  const forms=new Set(),seenSockets=new Set();let verticalPruning=0;
  for(let complexity=1;complexity<=5;complexity++)for(let k=0;k<14;k++){
    const w=generateWorld({seed:`court/${k}✨`,complexity,unbounded:!!(k%2)},k%3-1,k%4-2);
    assert.equal(w.stats.connectedRatio,1);assert.ok(w.stats.verticalLoops>=1&&w.stats.loops>1);assert.ok(w.stats.collapses>10&&w.stats.revisions>10);verticalPruning+=w.stats.verticalRevisions;
    for(const c of w.cells){assert.ok([0,90,180,270].includes(c.rotation));assert.equal(c.sockets.length,6);
      dirs.forEach(([dx,df,dz],d)=>{const x=c.x+dx,f=c.f+df,z=c.z+dz;seenSockets.add(c.sockets[d]);if(x<0||x>=w.width||f<0||f>=w.floors||z<0||z>=w.depth)return;
        assert.ok(compatible(c.sockets[d],at(w,x,f,z).sockets[op[d]]),`${c.id}: ${d}`);});}
    assert.ok(w.cells.some(c=>c.kind==='sunken')&&w.cells.some(c=>c.kind==='void'));
    for(const b of w.bridgeLines){const deck=w.cells.filter(c=>c.kind==='skybridge'&&c.f===b.f);assert.ok(deck.length>=3);assert.ok(deck.every(c=>c.sockets.filter(s=>s==='BRIDGE').length===2));}
    forms.add(JSON.stringify([w.court,w.bridgeLines,w.composition,w.ramps.map(r=>[r.axis,r.sign])]));
  }
  assert.ok(forms.size>45);assert.deepEqual([...seenSockets].sort(),[...SOCKETS].sort());assert.ok(verticalPruning>100);
});

test('one deterministic indexed mesh: CCW, no coplanar area overlaps, sampled AO, distinct materials and semantics',()=>{
  const a=buildScene(generateWorld(base)),b=buildScene(generateWorld(base));assert.strictEqual(a.mesh,a.geometry);assert.strictEqual(a.colliders,a.collision.boxes);
  for(const key of ['positions','normals','materials','ao','instances','indices','semantics'])assert.deepEqual(a.mesh[key],b.mesh[key]);
  assert.deepEqual(a.home,b.home);assert.deepEqual(a.spawn,b.spawn);assert.deepEqual(a.monoliths,b.monoliths);
  const n=a.mesh.ao.length;assert.equal(a.mesh.positions.length,n*3);assert.equal(a.mesh.normals.length,n*3);assert.equal(a.mesh.instances.length,n);
  assert.equal(a.stats.aoVoxelSize,.5);assert.ok(a.stats.aoRays>=8&&new Set(a.mesh.ao).size>35);for(const v of a.mesh.ao)assert.ok(v>=0&&v<=1);
  assert.ok(new Set(a.mesh.semantics).size>=9);assert.ok(new Set(a.mesh.materials).size>=7);assertNoCoplanarOverlap(a.mesh);
});

test('the monolith, digits, concentric ring and S gate agree with the physical scene',()=>{
  const s=buildScene(generateWorld(base));assert.ok(canStand(s,s.spawn)&&canStand(s,s.home));assert.ok(inGoalRegion(s.spawn,s.home));
  assert.equal(s.monoliths.length,2);for(const t of s.monoliths){assert.equal(t.body.x,t.x);assert.equal(t.body.z,t.z);assert.equal(t.radius,1.4);assert.ok(t.y>=FLOOR_H);assert.ok(!canStand(s,t));
    const a=raycast(s,{x:t.x,y:t.y+1.1,z:t.z+1.3},t.body);assert.equal(a.instanceId,t.instanceId);assert.ok(s.mesh.semantics.some((v,i)=>v===7&&s.mesh.instances[i]===t.instanceId));}
  const m=s.monoliths[0],eye={...s.spawn,y:s.spawn.y+EYE_HEIGHT};const side=Math.sign(eye.z-m.z),digit={x:m.x,y:m.y+1.55,z:m.z+side*.31};
  const sight=raycast(s,eye,digit);assert.ok(!sight||sight.instanceId===m.instanceId,'the actual numeral is visible from the chosen opening view');
  for(const ramp of s.collision.ramps.filter(r=>r.walkable)){assert.equal(ramp.thickness,.28);assert.ok(ramp.highY>ramp.lowY);const h=surfaceHeight(ramp,(ramp.minX+ramp.maxX)/2,(ramp.minZ+ramp.maxZ)/2);assert.ok(Math.abs(h-(ramp.highY+ramp.lowY)/2)<1e-8);}
});

test('unbounded seams expose one continuous portal, two half-walls, no two interface skins',()=>{
  const cfg={...base,unbounded:true},east=generateWorld(cfg,1,0),west=generateWorld(cfg,0,0),remote=generateWorld(cfg,-94,31);
  generateWorld(cfg,33,-7);assert.equal(generateWorld(cfg,-94,31).signature,remote.signature);assert.notEqual(remote.signature,west.signature);
  for(let f=0;f<west.floors;f++)for(let z=0;z<west.depth;z++)assert.equal(at(west,west.width-1,f,z).sockets[0],at(east,0,f,z).sockets[2]);
  const l=buildScene(west),r=buildScene(east),X=l.bounds.maxX;assert.equal(X,r.bounds.minX);assert.equal(r.monoliths.length,0);assert.equal(r.landmarks.length,0);
  for(const scene of [l,r]){const m=scene.mesh;for(let i=0;i<m.ao.length;i++)assert.ok(!(Math.abs(m.normals[i*3])>.99999&&Math.abs(m.positions[i*3]-X)<1e-7),'unloaded-neighbor interface must not leave a mating skin');}
  const z=Tmid(west.depth),g=createNavGraph([l,r]);assert.ok(g.route({x:X-1,y:0,z},{x:X+1,y:0,z}).distance<2.001);
  const hit=raycast([l,r],{x:X-.9,y:1,z:2.5},{x:X+.9,y:1,z:2.5});assert.ok(hit&&Math.abs(hit.point.x-(X-.12))<1e-5);
  function Tmid(n){return (Math.floor(n/2)+.5)*UNIT;}
});

test('retry variants genuinely change; all ten terminal forms pass actual standability, Dijkstra and cross-layer loop validation',()=>{
  const primary=generateWorld(base);assert.notEqual(generateWorld({...base,generationAttempt:1}).signature,primary.signature);
  for(const unbounded of [false,true])for(let complexity=1;complexity<=5;complexity++){
    const cfg={seed:'庭 / 18446744073709551631',complexity,unbounded,generationAttempt:4},w=generateWorld(cfg),s=buildScene(w),g=createNavGraph(s);
    assert.equal(w.seed,cfg.seed);assert.equal(w.stats.safetyBrief,true);assert.ok(canStand(s,s.spawn));const v=g.validate();assert.equal(v.components,1);assert.ok(v.hasVerticalLoop);
    let p=s.spawn;for(const t of [...s.monoliths,s.home]){const route=g.route(p,t);assert.ok(Number.isFinite(route.distance)&&route.distance>0);p=route.waypoints.at(-1);assert.ok(inGoalRegion(p,t));}
    const shifted=generateWorld(cfg,-3,8);assert.equal(shifted.originX,-3*w.width*UNIT);assert.deepEqual(shifted.cells.map(c=>c.sockets),w.cells.map(c=>c.sockets));
  }
});
