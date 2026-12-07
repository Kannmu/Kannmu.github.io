import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeLand, NativeExplorer, EYE } from '../../../docs/games/strata-courts/spatial-native.js';
import { KIT_MODULES, KIT_DECK as D, KIT_WATER, KIT_WATER_BED } from '../../../docs/games/strata-courts/kit-catalog.js';
import { packTile, cellAt, cellBase, cellIndex, coord } from '../../../docs/games/strata-courts/world-native-grid.js';
import { recipeXZ,inverseWord,primitives,modules,ops } from '../../../docs/games/strata-courts/sdf-kit.js';
const word=(role,turn=0,m=0)=>packTile(KIT_MODULES.find(a=>a.role===role).id,turn,3,m);
const room=packTile(KIT_MODULES.find(a=>a.role==='corridor'&&a.ports===15).id);
function fixture(rows){const land=new NativeLand(),pages=new Map();
  for(const [x,y,z,w] of rows){const [cx,cy,cz]=[x,y,z].map(n=>Math.floor(n/8)),key=coord(cx,cz,cy);
    if(!pages.has(key))pages.set(key,{cx,cy,cz,tiles:new Uint16Array(512),detail:true});
    pages.get(key).tiles[cellIndex(x&7,y&7,z&7)]=w;
  }for(const p of pages.values())land.install(p);return land;
}
const pose=(x,foot,z,yaw=0)=>({x,y:foot+EYE,z,yaw,pitch:0});
const tick=(p,n,input={})=>{for(let i=0;i<n;i++)p.update(1/120,{side:0,forward:1,...input});};
function walkTo(p,x,z){for(let i=0;Math.hypot(p.x-x,p.z-z)>.045;i++){
  assert.ok(i<700,`stuck at ${[p.x,p.footY,p.z]} targeting ${[x,z]}`);p.yaw=Math.atan2(p.x-x,p.z-z);tick(p,1);
}p.stop();}

test('look input is available before the next fixed physics tick',()=>{
  const p=new NativeExplorer({clear:()=>true,support:()=>0,revision:0},pose(0,0,0));
  p.update(1/240,{turn:1,tilt:.5,side:0,forward:0});assert.ok(Math.abs(p.yaw+2.45/240)<1e-10);
});
test('every advertised dry stand and half-face lane clears a full upright capsule',()=>{
  const land=fixture([[2,2,2,0]]),tiles=land.at(8,8,8).tiles;let lanes=0,stands=0;
  for(const a of KIT_MODULES){tiles[cellIndex(2,2,2)]=packTile(a.id,0,7);
    for(let q=0;q<4;q++)if(!a.role.startsWith('stair_')&&((a.floorMask&~a.wetMask)&(1<<q))){
      const x=7+(q&1)*2,z=7+(q>>1)*2,foot=6+D;
      assert.ok(Math.abs(land.floor(x,z,foot+.025)-foot)<.001,`stand surface ${a.name} q${q}`);
      assert.ok(land.clear(x,foot,z),`stand clearance ${a.name} q${q}`);stands++;
    }
    for(let d=0;d<4;d++)for(let lane=0;lane<2;lane++)if(a.lanes[d]&(1<<lane)){
      const s=1.6+.8*lane,[x,z]=[[s,.045],[3.955,s],[s,3.955],[.045,s]][d],q=Number(x>2)+2*Number(z>2);
      const foot=6+(a.wetMask&(1<<q)?KIT_WATER_BED:D);
      const feet=a.role.startsWith('stair_')?land.support(6+x,6+z,foot-.01,foot+.35):foot;assert.ok(land.clear(6+x,feet,6+z),`lane ${a.name} ${d}/${lane}`);lanes++;
    }
  }assert.equal(stands,KIT_MODULES.filter(a=>a.floorMask&&!a.wetMask&&!a.role.startsWith('stair_')).length*4);assert.ok(lanes>=KIT_MODULES.filter(a=>a.ports).length*2);
});
test('centred signed cells transfer ray, floor and capsule ownership at the same district plane',()=>{
  const a=KIT_MODULES.find(a=>a.role==='solid'),mass=packTile(a.id,2);
  const land=fixture([[-1,-1,0,mass],[0,-1,0,0]]);
  assert.deepEqual([-2.001,-2,1.999,2].map(cellAt),[-1,0,0,1]);
  const h=land.raycast(1,-3,1,-1,0,0,8);assert.ok(h&&h.word===mass&&Math.abs(h.distance-3)<1e-8);
  assert.equal(land.raycast(1,-3,0,-1,0,0,2.999),undefined);
  assert.equal(land.raycast(-2,-3,0,-1,0,0,3)?.distance,0);
  assert.ok(Math.abs(land.trace(1,0,-4,0,-3.9,-2.1)-(3-.24)/4)<1e-4);
  assert.equal(land.at(-2,0,-4).cx,0);assert.equal(land.at(-2.01,0,-4).cx,-1);
  assert.equal(land.at(-2,0,-4).tiles.byteLength,1024);
});
test('all D4 stair pairs climb and descend one full storey across a streaming band',()=>{
  for(let turn=0;turn<4;turn++)for(let m=0;m<2;m++){
    const w=word('stair_in_lo',turn,m),[ax,az]=recipeXZ(2,3,inverseWord(w)),dx=ax-2,dz=az-2;
    const land=fixture([[0,7,0,w],[0,8,0,word('stair_in_hi',turn,m)],[dx,7,dz,room],[-dx,8,-dz,room],
      [-1,7,-1,0],[-1,8,-1,0],[0,8,-1,0],[-1,8,0,0],[-1,7,0,dx===-1?room:0],[0,7,-1,dz===-1?room:0],
      [-dx,8,-dz,room]]);
    const p=new NativeExplorer(land,pose(4*dx,26+D,4*dz));assert.ok(p.grounded);
    walkTo(p,-4*dx,-4*dz);assert.ok(p.grounded&&Math.abs(p.footY-(30+D))<1e-4);
    walkTo(p,4*dx,4*dz);assert.ok(p.grounded&&Math.abs(p.footY-(26+D))<1e-4);
    for(let i=1;i<25;i++)for(const dz0 of [-.00012,.00012]){
      const [x,z]=recipeXZ(2,4-i*.16+dz0,inverseWord(w)),floor=land.floor(x-2,z-2,30+D+1);
      assert.ok(Math.abs(floor-(26+D+(i-Number(dz0>0))/6))<1e-4,`riser ${i}, ${turn}/${m}: ${floor}`);
    }
  }
});
test('capsule contact samples the whole post, slides out of overlaps and never climbs the column rings',()=>{
  const column=KIT_MODULES.find(t=>t.role==='cistern_tall_lo'&&Array.from(ops.slice(modules[t.id*4],modules[t.id*4]+modules[t.id*4+1])).some(op=>primitives[op*8+3]===3)),op=Array.from(ops.slice(modules[column.id*4],modules[column.id*4]+modules[column.id*4+1])).find(i=>primitives[i*8+3]===3);
  const land=fixture([[2,1,2,packTile(column.id)]]),x=cellBase(2)+primitives[op*8],z=cellBase(2)+primitives[op*8+2],foot=2+KIT_WATER_BED,a=Math.PI*.22,dx=Math.cos(a),dz=Math.sin(a);
  const p=new NativeExplorer(land,pose(x+dx*1.35,foot,z+dz*1.35,Math.atan2(dx,dz)));
  tick(p,120);assert.ok(p.grounded&&Math.abs(p.footY-(2+D))<.31);const gap=Math.hypot(p.x-x,p.z-z);assert.ok(gap>=.53&&gap<.9,gap);
  tick(p,45,{forward:-1});assert.ok(Math.hypot(p.x-x,p.z-z)>1);
  const embedded=land.depenetrate(x,z,foot,foot+1.8);assert.ok(embedded.clearance>=-.00008);
  assert.equal(land.trace(x+.39,z,-.05,0,foot,foot+1.8),0);assert.equal(land.trace(x+.39,z,.1,0,foot,foot+1.8),1);
});
test('a shallow optical pool has a walkable bed and rim, not a solid water sheet',()=>{
  const a=KIT_MODULES.find(a=>a.role==='court_water'&&!a.airMask),bank=KIT_MODULES.find(a=>a.role==='court_floor'&&!a.airMask);
  const land=fixture([[2,1,2,packTile(a.id)],[3,1,2,packTile(bank.id)]]),x=8,z=8,X=12,Z=8;
  const f=land.floor(x,z,2+D+.1);assert.ok(Math.abs(f-(2+KIT_WATER_BED))<1e-5);assert.equal(land.waterSurface(x,f,z),2+KIT_WATER);
  const walker=new NativeExplorer(land,pose(x,f,z));walkTo(walker,X,Z);assert.equal(walker.waterY,undefined);assert.ok(Math.abs(walker.footY-(2+D))<1e-5);
});
test('the lowest loaded band arrests a fall without grounding until detail arrives',()=>{
  const land=fixture([[2,0,2,0],[2,-8,2,0]]),w=new NativeExplorer(land,pose(8,10,8));
  for(let i=0;i<620&&!w.pending;i++)tick(w,1,{forward:0});
  assert.ok(w.pending&&Math.abs(w.footY+34)<.001);assert.equal(w.vy,-15);
  land.install({cx:0,cz:0,cy:-2,detail:true,tiles:new Uint16Array(512)});tick(w,30,{forward:0});assert.ok(w.footY<-37&&w.vy===-15);
});
