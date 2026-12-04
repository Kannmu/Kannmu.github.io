import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NativeLand, NativeExplorer, EYE } from '../../docs/games/strata-courts/spatial-native.js';
import { generateDistrict, decodeTile } from '../../docs/games/strata-courts/world-native.js';
import { FACE, SIZE, TILE, coord, cellIndex, packTile } from '../../docs/games/strata-courts/world-native-grid.js';
import { KIT_DECK, KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { distance, modules, ops, primitives } from '../../docs/games/strata-courts/sdf-kit.js';
const move = (walker, n, input = {}) => { for (let i = 0; i < n; i++) walker.update(1/120, { side:0, forward:1, ...input }); };
const pose = (x,y,z,yaw) => ({ x,y:y+EYE,z,yaw,pitch:0 });

test('look input takes effect before the next fixed physics tick', () => {
  const land = { clear: () => true, support: () => 0, revision: 0 };
  const walker = new NativeExplorer(land, pose(0,0,0,0));
  const input = { turn: 1, tilt: .5, side: 0, forward: 0 };
  const dt = 1 / 240;
  walker.update(dt, input);
  assert.ok(Math.abs(walker.yaw + dt * 2.45) < 1e-12);
  assert.ok(Math.abs(walker.pitch - dt * .5 * 1.95) < 1e-12);
  walker.update(dt, { ...input, turn: 0, tilt: 0 });
  assert.ok(Math.abs(walker.yaw + dt * 2.45) < 1e-12);
  assert.ok(Math.abs(walker.pitch - dt * .5 * 1.95) < 1e-12);
});
const word = (role,turn=0,ports) => packTile(KIT_MODULES.find(a => a.role===role && (ports===undefined || a.ports===ports)).id,turn,0);
function world(seed) {
  const land = new NativeLand();
  function chunk(cx,cy,cz) {
    const key = coord(cx,cz,cy);
    return land.chunks.get(key) ?? land.install({ ...generateDistrict(seed,cx,cz,cy,{home:false}),detail:true });
  }
  function at(x,y,z) {
    const cx=Math.floor(x/SIZE),cy=Math.floor(y/SIZE),cz=Math.floor(z/SIZE);
    const lx=x-cx*SIZE,ly=y-cy*SIZE,lz=z-cz*SIZE;
    return decodeTile(chunk(cx,cy,cz).tiles[cellIndex(lx,ly,lz)],lx,ly,lz);
  }
  return {land,chunk,at};
}
function walkTo(walker,x,z) {
  for(let n=0; Math.hypot(walker.x-x,walker.z-z)>.04; n++) {
    assert.ok(n<900,`blocked at ${walker.x},${walker.footY},${walker.z} walking to ${x},${z}`);
    walker.yaw=Math.atan2(walker.x-x,walker.z-z); move(walker,1);
  }
  walker.stop();
}

test('a detailed upgrade reuses one 1 KiB volume and opens a real negative district gate', () => {
  const {land,chunk,at}=world('0');
  for(let y=-SIZE;y<0;y++) for(let z=-SIZE;z<0;z++) {
    const a=at(-1,y,z), b=at(0,y,z);
    if(!(a?.ports&2) || !(b?.ports&8) || [a,b].some(c=>['landing','stair'].includes(c.role))) continue;
    const left=chunk(-1,-1,-1),right=chunk(0,-1,-1),foot=y*TILE+KIT_DECK;
    const w=new NativeExplorer(land,pose(-2,foot,z*TILE+2,-Math.PI/2));
    land.install({...right,detail:false});
    assert.ok(w.grounded);move(w,120);assert.ok(w.x<0 && w.x>-.25);
    const upgraded=land.install({...right,detail:true});
    for(const c of [left,upgraded]) {
      assert.equal(c.tiles.byteLength,1024);
      // The renderer may reuse Worker occupancy/index arrays on the same packet.
      // Physics retains the packet verbatim and adds no per-cell records or bins.
      assert.equal(land.chunks.get(coord(c.cx,c.cz,c.cy)),c);
      for(const field of ['floors','boxes','floorBins','boxBins','map','cells']) assert.equal(field in c,false,field);
    }
    assert.equal(upgraded.tiles,right.tiles);move(w,120);
    assert.ok(w.x>2 && w.grounded);assert.ok(Math.abs(w.footY-foot)<.001);
    return;
  }
  assert.fail('no generated walkable east-west gate');
});

// Build the actual six waypoints from the low run's orientation. Both middle
// stops sit on separate half-storey landings. The upper exit can be in another district.
function switchbackRoute(at,x,y,z,turn) {
  const [fx,,fz]=FACE[turn],[rx,,rz]=FACE[(turn+1)&3];
  const squ=(role,px,py,pz)=>assert.equal(at(px,py,pz)?.role,role);
  squ('flight-low',x,y,z);squ('flight-mid',x+fx,y,z+fz);
  squ('flight-mid',x+fx+rx,y,z+fz+rz);squ('flight-high',x+rx,y,z+rz);
  squ('flight-cap',x+rx,y+1,z+rz);
  const positions=[[x-fx,z-fz,0],[x+fx,z+fz,2],[x+fx+rx,z+fz+rz,2],[x+rx-fx,z+rz-fz,4]];
  for(const [px,pz] of positions) {at(px,y,pz);at(px,y+1,pz);}
  return positions.map(([px,pz,h])=>({x:px*TILE+2,z:pz*TILE+2,y:y*TILE+KIT_DECK+h}));
}

function traverse(walker,route) {
  for(const waypoint of route) {
    walkTo(walker,waypoint.x,waypoint.z);
    assert.ok(walker.grounded && Math.abs(walker.footY-waypoint.y)<.001,`feet ${walker.footY}, expected ${waypoint.y}`);
  }
}

test('a generated switchback climbs and descends through a vertical district face',()=>{
  const {land,at}=world('sun-court');
  for(const cy of [-7,-2,-1,0,1,2]) for(let x=-2*SIZE;x<2*SIZE;x++) for(let z=-SIZE;z<SIZE;z++) {
    const y=(cy+1)*SIZE-1,lo=at(x,y,z);
    if(lo?.role!=='flight-low') continue;
    const path=switchbackRoute(at,x,y,z,lo.turn),start=path[0];
    const w=new NativeExplorer(land,pose(start.x,start.y,start.z,-lo.turn*Math.PI/2));
    traverse(w,path);traverse(w,path.toReversed());return;
  }
  assert.fail('no generated switchback crossing a district face');
});

test('the default spawn can physically reach another floor via reciprocal ports in the solved world',()=>{
  const {land,at}=world('0'), home=land.install({...generateDistrict('0',0,0),detail:true});
  const {x,y,z,yaw}=home.spawn,w=new NativeExplorer(land,pose(x,y,z,yaw));
  const gy=Math.floor(y/TILE),queue=[{x:Math.floor(x/TILE),z:Math.floor(z/TILE)}],seen=new Set([`${queue[0].x},${queue[0].z}`]);
  for(let i=0;i<queue.length;i++) {
    const node=queue[i],cur=at(node.x,gy,node.z);
    for(let d=0;d<4;d++) {
      if(!(cur.ports&1<<d)) continue;
      const [dx,,dz]=FACE[d],nx=node.x+dx,nz=node.z+dz,key=`${nx},${nz}`;
      if(seen.has(key) || Math.hypot(nx-x/TILE,nz-z/TILE)>24) continue;
      seen.add(key);
      const next=at(nx,gy,nz);
      assert.ok(next?.ports&1<<((d+2)&3),'a reachable port must be reciprocal');
      if(!['flight-cap','flight-low'].includes(next.role)) {
        if(!['flight-mid','flight-high','landing','stair'].includes(next.role)) queue.push({x:nx,z:nz,parent:node});
        continue;
      }
      const down=next.role==='flight-cap',turn=(next.turn+(down?2:0))&3;
      if(d!==turn) continue;
      const [rx,,rz]=FACE[(turn+1)&3];
      const route=switchbackRoute(at,nx-(down?rx:0),gy-Number(down),nz-(down?rz:0),turn);
      const path=[];
      for(let p=node;p.parent;p=p.parent) path.push(p);
      for(const p of path.toReversed()) walkTo(w,p.x*TILE+2,p.z*TILE+2);
      traverse(w,down?route.toReversed():route);return;
    }
  }
  assert.fail('no accessible flight within 24 tiles of spawn');
});

test('spawn survey never modifies the WFC solution or returns an obstructed pose',()=>{
  for(const seed of ['0','sun-court','night']) {
    const p=generateDistrict(seed,0,0),background=generateDistrict(seed,0,0,0,{home:false});
    assert.deepEqual(p.tiles,background.tiles);assert.equal(background.spawn,null);
    const land=new NativeLand(),c=land.install({...p,detail:true}),{x,y,z}=c.spawn;
    assert.ok(c.tiles[cellIndex(Math.floor(x/TILE),Math.floor(y/TILE),Math.floor(z/TILE))]);
    assert.ok(Math.abs(land.floor(x,z,y+.01)-y)<.001 && land.clear(x,y,z));
  }
});

test('all module rotations share tile-local geometry; the lookout sill stops a walker while its aperture passes an eye ray',()=>{
  assert.equal(modules.length,4*KIT_MODULES.length);
  assert.ok(primitives.byteLength+ops.byteLength+modules.byteLength<30000);
  for(const a of KIT_MODULES) assert.ok(modules[a.id*4+1]<=24);
  const land=new NativeLand(),tiles=new Uint16Array(512);
  tiles[cellIndex(1,0,1)]=word('hall',0,1);
  land.install({cx:0,cy:0,cz:0,tiles,detail:true});
  assert.ok(land.raycast(6,.5,6,0,0,1,3));
  assert.equal(land.raycast(6,1.9,6,0,0,1,3),undefined);
  const walker=new NativeExplorer(land,pose(6,KIT_DECK,6,Math.PI));
  move(walker,100);assert.ok(walker.grounded && walker.z<8);
  move(walker,1,{forward:0,jump:true});let apex=walker.footY;
  for(let n=0;n<150;n++) {move(walker,1,{forward:0});apex=Math.max(apex,walker.footY);}
  assert.ok(walker.grounded && Math.abs(apex-KIT_DECK)<.001 && Math.abs(walker.footY-KIT_DECK)<.001);
});

test('an eight-metre-square switchback turns across two mid-landings and walks a full four metres up and down',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(SIZE**3);
  for(const [x,y,z,role,r] of [[2,0,2,'flight-mid',0],[3,0,2,'flight-mid',1],
    [2,0,3,'flight-low',0],[3,0,3,'flight-high',2],[3,1,3,'flight-cap',2],
    [2,0,4,'terrace',0],[3,1,4,'terrace',0]]) {
    tiles[cellIndex(x,y,z)]=word(role,r,role==='terrace'?15:undefined);
  }
  land.install({cx:0,cy:0,cz:0,tiles,detail:true});
  const walker=new NativeExplorer(land,pose(10,KIT_DECK,18,0));
  for(const [x,z,h] of [[10,10,2.25],[14,10,2.25],[14,18,4.25],[14,10,2.25],[10,10,2.25],[10,18,.25]]) {
    walkTo(walker,x,z);assert.ok(walker.grounded && Math.abs(walker.footY-h)<.001);
  }
});

test('four rotated vault bays share a walkable floor beneath a supported four-piece sail',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(SIZE**3);
  for(const [x,z,r] of [[2,2,0],[3,2,1],[3,3,2],[2,3,3]]) {
    tiles[cellIndex(x,0,z)]=word('vault-bay',r);
    tiles[cellIndex(x,1,z)]=word('vault-crown',r);
  }
  land.install({cx:0,cy:0,cz:0,tiles,detail:true});
  const walker=new NativeExplorer(land,pose(10,KIT_DECK,10,-Math.PI/2));
  walkTo(walker,14,10);walkTo(walker,14,14);walkTo(walker,10,14);walkTo(walker,10,10);
  assert.ok(walker.grounded && Math.abs(walker.footY-KIT_DECK)<.001);
  for(const [x,z] of [[11.99,11.99],[12.01,11.99],[12.01,12.01],[11.99,12.01]]) {
    const crown=land.raycast(x,1,z,0,1,0,10);
    assert.equal(crown?.gy,1);assert.ok(Math.abs(crown.distance+1-(4+3.48))<.03);
  }
  assert.equal(land.clear(8.4,KIT_DECK,8.4),false);
  assert.equal(land.raycast(8.4,4.2,8.4,0,1,0,4)?.distance,0);
});

test('horizontal sweeps and 3D DDA rays hit the rotated local slab even across signed chunk joins',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(512),mass=word('mass'),bridge=word('bridge',1);
  tiles[cellIndex(7,0,1)]=mass;tiles[cellIndex(6,0,2)]=bridge;
  land.install({tiles,cx:-1,cy:0,cz:0,detail:true});
  assert.ok(Math.abs(distance(bridge,2,.25,2))<.00001);
  assert.equal(land.raycast(0,2,6,-1,0,0,4)?.distance,0);
  assert.equal(land.raycast(-22,2,6,3,0,0,30).distance,18);
  assert.equal(land.raycast(-22,2,6,3,0,0,17),undefined);
  assert.equal(land.raycast(-6,3,10,0,-1,0,10).distance,2.75);
  assert.ok(Math.abs(land.trace(-22,6,20,0,.25,2.05)-(18-.24)/20)<1e-6);
  assert.ok(Math.abs(land.floor(-6,10,3)-.25)<.0001); assert.equal(land.floor(-6,8.1,3),undefined);
  // Step diagonally through a simultaneous X/Y/Z tile boundary.
  const diag=land.raycast(-10,10,14,1,-1,-1,30);
  assert.equal(diag?.word,mass);assert.ok(Math.abs(diag.distance-6*Math.sqrt(3))<1e-8);
});


test('an oblique pier contact neither climbs the rings nor locks out retreat',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(512);
  tiles[cellIndex(1,0,1)]=word('terrace',0,15);
  land.install({tiles,cx:0,cy:0,cz:0,detail:true});
  const a=5*Math.PI/16,dx=Math.cos(a),dz=Math.sin(a),x=4,z=4;
  const walker=new NativeExplorer(land,pose(x+dx*1.4,.25,z+dz*1.4,Math.atan2(dx,dz)));
  move(walker,100);
  assert.ok(Math.abs(walker.footY-.25)<.001);
  assert.ok(Math.hypot(walker.x-x,walker.z-z)<.65);
  move(walker,60,{forward:-1});
  assert.ok(Math.hypot(walker.x-x,walker.z-z)>1.4);
  const px=x+dx*.566,pz=z+dz*.566;
  assert.ok(land.clearance(px,pz,.25,2.05)<-.005);
  assert.equal(land.trace(px,pz,-dx*.07,-dz*.07,.25,2.05),0);
  assert.equal(land.trace(px,pz,dx*.07,dz*.07,.25,2.05),1);
  const embedded=new NativeExplorer(land,pose(px,.25,pz,0));
  move(embedded,1,{forward:0});
  assert.ok(land.clearance(embedded.x,embedded.z,embedded.footY,embedded.footY+1.8)>=0);

  const edge=new NativeExplorer(land,pose(px,.45,pz,0));
  assert.ok(land.clear(px,.45,pz));
  land.support=()=>.25;
  edge.grounded=true;
  edge.walk(dx*.0005,dz*.0005);
  assert.equal(edge.grounded,false);
  assert.ok(edge.footY>.44);
  edge.vertical(1/120);
  assert.ok(land.clear(edge.x,edge.footY,edge.z));
});

test('a lattice pier quadrant neither leaves a hole along its own face nor blocks an empty quadrant',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(512),id=KIT_MODULES.find(a=>a.role==='terrace'&&a.ports===15).id;
  tiles[cellIndex(3,0,3)]=packTile(id,0,8);
  land.install({tiles,cx:0,cy:0,cz:0,detail:true});
  assert.ok(Math.abs(land.clearance(16.25,16.25,1,2.8,.5)-(Math.hypot(.25,.25)-.24))<1e-6);
  assert.ok(land.clear(16.25,1,16.25));
  assert.ok(!land.clear(15.75,1,15.75));
  const ray=land.raycast(16.5,2,15.90,-1,0,0,2);
  assert.ok(ray&&Math.abs(ray.distance-.5)<.0001);
  assert.ok(distance(tiles[cellIndex(3,0,3)],3.8,2,3.98)<0);
  assert.ok(distance(packTile(id,0,0),3.8,2,3.98)>0);
});

test('an open flight retains the tread silhouette and frees space below its soffit',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(512),a=KIT_MODULES.find(a=>a.role==='stair'&&a.style===1);
  const w=packTile(a.id,0,0),closed=word('stair');
  tiles[cellIndex(1,0,1)]=w;
  land.install({tiles,cx:0,cy:0,cz:0,detail:true});
  const reference=new NativeLand(),solid=new Uint16Array(512);
  solid[cellIndex(1,0,1)]=closed;
  reference.install({tiles:solid,cx:0,cy:0,cz:0,detail:true});
  for(const z of [.85,1.3,1.95,2.6,3.2,3.6])
    assert.ok(Math.abs(land.floor(6,4+z,4)-reference.floor(6,4+z,4))<1e-4);
  assert.ok(distance(w,2,1.6,1)>0&&distance(closed,2,1.6,1)<0);
  assert.ok(land.clear(6,.25,5));
  assert.equal(land.clear(6,2.8,5),false);
  const h=land.raycast(6,1,5,0,1,0,3);
  assert.ok(h&&h.distance>1.8&&h.distance<2.1);
});

test('wading reaches the optical pool bed and slows the body before climbing the bank',()=>{
  const land=new NativeLand(),tiles=new Uint16Array(512);
  tiles[cellIndex(1,0,1)]=word('water',0);
  land.install({cx:0,cy:0,cz:0,tiles,detail:true});
  const f=land.floor(6,6,.45);
  assert.ok(Math.abs(f-.04)<1e-5);
  const walker=new NativeExplorer(land,pose(6,f,6,0));
  move(walker,30,{forward:0,side:1});
  assert.equal(walker.waterY,.29);
  assert.ok(Math.abs(walker.vx-2.6*.72)<.015);
  move(walker,48,{forward:0,side:1});
  assert.equal(walker.waterY,undefined);
  assert.ok(Math.abs(walker.footY-.30)<1e-5);
});

test('a deep signed shaft continues falling without teleporting when its next chunk arrives',()=>{
  const land=new NativeLand();
  const install=cy=>land.install({cx:0,cz:0,cy,tiles:new Uint16Array(512),detail:true});
  install(0);install(-1);
  const walker=new NativeExplorer(land,pose(16,16,16,0));
  for(let i=0;i<600&&!walker.pending;i++) move(walker,1,{forward:0});
  assert.ok(walker.pending && Math.abs(walker.footY+32)<.001);
  assert.equal(walker.vy,-15);
  install(-2);
  move(walker,30,{forward:0});
  assert.ok(walker.footY < -35 && walker.vy===-15);
});
