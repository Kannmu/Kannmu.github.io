import assert from 'node:assert/strict';
import test from 'node:test';
import { NativeLand,NativeExplorer,EYE } from '../../../docs/games/strata-courts/spatial-native.js';
import { KIT_MODULES,KIT_DECK as D,KIT_WATER } from '../../../docs/games/strata-courts/kit-catalog.js';
import { packTile,cellAt,cellBase,cellIndex,coord } from '../../../docs/games/strata-courts/world-native-grid.js';
import { recipeXZ,inverseWord } from '../../../docs/games/strata-courts/sdf-kit.js';
import { summarizeDistrict } from '../../../docs/games/strata-courts/world-native-summary.js';
const word=(role,turn=0,m=0)=>packTile(KIT_MODULES.find(a=>a.role===role).id,turn,3,m);
const room=packTile(KIT_MODULES.find(a=>a.role==='corridor'&&a.ports===15).id);
function fixture(rows,summary=false){const land=new NativeLand(),pages=new Map();
  for(const [x,y,z,w] of rows){const [cx,cy,cz]=[x,y,z].map(n=>Math.floor(n/8)),key=coord(cx,cz,cy);
    if(!pages.has(key))pages.set(key,{cx,cy,cz,tiles:new Uint16Array(512),detail:true});pages.get(key).tiles[cellIndex(x&7,y&7,z&7)]=w;}
  for(const p of pages.values())land.install(summary?Object.assign(p,summarizeDistrict(p.tiles)):p);return land;
}
const pose=(x,foot,z,yaw=0)=>({x,y:foot+EYE,z,yaw,pitch:0});
const tick=(p,n,input={})=>{for(let i=0;i<n;i++)p.update(1/120,{side:0,forward:1,...input});};
function walkTo(p,x,z){for(let i=0;Math.hypot(p.x-x,p.z-z)>.045;i++){
  assert.ok(i<950,`stuck at ${[p.x,p.footY,p.z]} targeting ${[x,z]}`);p.yaw=Math.atan2(p.x-x,p.z-z);tick(p,1);
}p.stop();}
const near=(x,y,note)=>assert.ok(Math.abs(x-y)<1e-4,`${note}: ${x} vs ${y}`);
test('look input is available before the next fixed physics tick',()=>{
  const p=new NativeExplorer({clear:()=>true,support:()=>0,revision:0},pose(0,0,0));
  p.update(1/240,{turn:1,tilt:.5,side:0,forward:0});assert.ok(Math.abs(p.yaw+2.45/240)<1e-10);
});
test('advertised dry stands and physical walk lanes have a floor and full headroom',()=>{
  const land=fixture([[2,2,2,0]]),tiles=land.at(8,8,8).tiles;let lanes=0,stands=0;
  for(const a of KIT_MODULES){tiles[cellIndex(2,2,2)]=packTile(a.id,0,7);
    for(let q=0;q<4;q++)if(!a.flight&&((a.floorMask&~a.wetMask)&(1<<q))){
      const x=7+(q&1)*2,z=7+(q>>1)*2,foot=6+D;near(land.floor(x,z,foot+.025),foot,`stand ${a.name} q${q}`);
      assert.ok(land.clear(x,foot,z),`headroom ${a.name} q${q}`);stands++;}
    for(let d=0;d<4;d++)for(let lane=0;lane<2;lane++)if(a.lanes[d]&(1<<lane)){
      const s=1.6+.8*lane,[x,z]=[[s,.045],[3.955,s],[s,3.955],[.045,s]][d];
      const height=a.wide&&d===a.wideSide?D+(a.flight-1)*2+(Math.floor((4-z)*3)+1)/6:
        a.flight?(a.flight===4?D:a.flight===2?D+2+1/6:d===0?D+2:D+1/6):a.faces[d]===22?D:a.wetMask?0:D;
      const feet=land.floor(6+x,6+z,6+height+.03,0,6+height-.03);near(feet,6+height,`lane ${a.name} ${d}`);
      const support=a.wide&&d===a.wideSide?land.support(6+x,6+z,feet-.02,feet+.30):feet;
      assert.ok(support>=feet-1e-4&&support<=feet+.17&&land.clear(6+x,support,6+z),`lane head ${a.name} ${d}/${lane}`);lanes++;}
  }assert.ok(stands>100&&lanes>100);
});
test('signed ownership, empty districts and octants are respected by ray, floor and sweep',()=>{
  const mass=word('solid',2),land=fixture([[-1,-1,0,mass],[0,-1,0,0]],true);
  assert.deepEqual([-2.001,-2,1.999,2].map(cellAt),[-1,0,0,1]);
  near(land.raycast(1,-3,1,-1,0,0,8).distance,3,'negative boundary');assert.equal(land.raycast(1,-3,0,-1,0,0,2.999),undefined);
  assert.equal(land.raycast(-2,-3,0,-1,0,0,3)?.distance,0);near(land.trace(1,0,-4,0,-3.9,-2.1),(3-.24)/4,'capsule');
  assert.equal(land.at(-2,0,-4).cx,0);assert.equal(land.at(-2.01,0,-4).cx,-1);
  const empty=fixture([[-8,1,1,0],[0,1,1,0],[15,1,1,mass]],true),hit=empty.raycast(-30,4,4,1,0,0,100,true);
  near(hit.distance,88,'two empty districts');assert.ok(hit.steps<=7,`unskipped ${hit.steps}`);
});
test('all D4 orientations climb and descend all 24 treads across a horizontal and a vertical district join',()=>{
  for(let turn=0;turn<4;turn++)for(let m=0;m<2;m++){
    const w=word('stair_in_lo',turn,m),[ax,az]=recipeXZ(2,3,inverseWord(w)),dx=ax-2,dz=az-2;
    const rows=[];for(const x of [-1,0])for(const y of [7,8])for(const z of [-1,0])rows.push([x,y,z,0]);
    const land=fixture(rows.concat([[0,7,0,w],[0,8,0,word('stair_head_lo',turn,m)],[-dx,7,-dz,word('stair_in_hi',turn,m)],
      [-dx,8,-dz,word('stair_head_hi',turn,m)],[dx,7,dz,room],[-2*dx,8,-2*dz,room]]),true);
    const p=new NativeExplorer(land,pose(4*dx,26+D,4*dz));assert.ok(p.grounded);walkTo(p,-8*dx,-8*dz);
    assert.ok(p.grounded);near(p.footY,30+D,'upper landing');walkTo(p,4*dx,4*dz);assert.ok(p.grounded);near(p.footY,26+D,'lower landing');
    for(let i=1;i<24;i++)for(const dz0 of [-.00012,.00012]){
      const t=2-i/3+dz0;near(land.floor(dx*t,dz*t,31.4),26+D+(i+(dz0<0?1:0))/6,`riser ${i} ${turn}/${m}`);}
  }
});
test('paired 6.8 m stairs have no middle cheek across either ownership plane',()=>{
  const assets=[1,2,3,4].map(f=>KIT_MODULES.find(a=>a.wide&&a.flight===f));
  for(let turn=0;turn<4;turn++)for(const mirror of [0,1]){
    const inv=inverseWord(packTile(assets[0].id,turn,0,mirror)),axis=(x,z)=>recipeXZ(x,z,inv).map(v=>v-2),[ux,uz]=axis(2,1),[sx,sz]=axis(3,2);
    const rows=[];for(const x of [0,8])for(const y of [0,8])for(const z of [0,8])rows.push([x,y,z,0]);
    const cell=(i,wing,h,w)=>rows.push([7+i*ux+wing*sx,7+h,7+i*uz+wing*sz,w]);
    for(const wing of [0,1]){for(let n=0;n<4;n++)cell(n&1,wing,n>>1,packTile(assets[n].id,turn,0,mirror^wing));cell(-1,wing,0,room);cell(2,wing,1,room);}
    const land=fixture(rows,true),pos=(ax,side)=>[28+ax*ux+side*sx,28+ax*uz+side*sz],walk=(p,ax,side)=>walkTo(p,...pos(ax,side));
    for(let n=0;n<24;n++){const ax=-2+(n+.5)/3,y=26+D+(n+1)/6;
      for(const side of [.1,1.76,1.9999,2,2.0001,2.24,3.9]){const [x,z]=pos(ax,side);
        near(land.floor(x,z,y+.025,0,y-.025),y,'paired tread '+n);const support=land.support(x,z,y-.025,y+.30);assert.ok(support>=y-1e-4&&support<=y+.17&&land.clear(x,support,z),'paired stair capsule '+n);}}
    const [x,z]=pos(-4,0),p=new NativeExplorer(land,pose(x,26+D,z));walk(p,.8,0);walk(p,.8,4);walk(p,8,4);near(p.footY,30+D,'wide upper');
    walk(p,4.2,4);walk(p,4.2,0);walk(p,-4,0);near(p.footY,26+D,'wide lower');
  }
});
test('capsule sweeps slide out of a pier and cannot climb the square plinth',()=>{
  const a=KIT_MODULES.find(t=>t.pier&&t.section==='cistern_lo'),land=fixture([[2,1,2,packTile(a.id)]]);
  const x=cellBase(2)+.72,z=cellBase(2)+.72,foot=2,dx=Math.SQRT1_2,dz=dx;
  const p=new NativeExplorer(land,pose(x+dx*1.65,foot,z+dz*1.65,Math.atan2(dx,dz)));
  tick(p,180);assert.ok(p.grounded);near(p.footY,foot,'bed beside plinth');const gap=Math.hypot(p.x-x,p.z-z);assert.ok(gap>=.8&&gap<1.1,gap);
  tick(p,65,{forward:-1});assert.ok(Math.hypot(p.x-x,p.z-z)>1.2);
  assert.ok(land.depenetrate(x,z,foot,foot+1.8).clearance>=-.00008);
  assert.equal(land.trace(x+.39,z,-.05,0,foot,foot+1.8),0);assert.equal(land.trace(x+.39,z,.1,0,foot,foot+1.8),1);
});
test('real submerged step connects a zero bed to a 0.55 m dry bank, water is optical only',()=>{
  const a=KIT_MODULES.find(a=>a.role==='court_water'&&a.faces[1]===22&&a.faces.slice(0,4).every(f=>[6,22].includes(f))),bank=KIT_MODULES.find(a=>a.role==='court_floor'&&a.faces.slice(0,4).every(f=>f===20));
  const land=fixture([[2,1,2,packTile(a.id)],[3,1,2,packTile(bank.id)]]),x=8,z=8;
  const f=land.floor(x,z,2+D+.1);near(f,2,'pool bed');assert.equal(land.waterSurface(x,f,z),2+KIT_WATER);
  near(land.floor(8.9,z,3),2.275,'submerged tread');near(land.floor(9.4,z,3),2.55,'bank');
  assert.equal(land.raycast(x,3,z,0,-1,0,2).kind,17);assert.equal(land.raycast(x,3,z,0,-1,0,2,false,false,true).kind,7);
  const walker=new NativeExplorer(land,pose(x,f,z));walkTo(walker,12,8);assert.equal(walker.waterY,undefined);near(walker.footY,2+D,'dry landing');
});
test('four successive double-storey nave bays carry real engaged piers and separate transverse archivolts',()=>{
  const lo=KIT_MODULES.find(a=>a.section==='nave_lo'&&a.faces[0]===16&&a.faces[2]===16),hi=KIT_MODULES.find(a=>a.section==='nave_hi'&&a.faces[0]===16&&a.faces[2]===16);
  for(let turn=0;turn<4;turn++)for(let mirror=0;mirror<2;mirror++){
    const w=packTile(lo.id,turn,0,mirror),W=packTile(hi.id,turn,0,mirror),inv=inverseWord(w),[ax,az]=recipeXZ(2,3,inv),dx=ax-2,dz=az-2;
    const rows=[];for(let i=0;i<5;i++)rows.push([2+i*dx,2,2+i*dz,w],[2+i*dx,3,2+i*dz,W]);const land=fixture(rows,true);
    const point=(i,x,z)=>{const [u,v]=recipeXZ(x,z,inv);return [6+i*4*dx+u,6+i*4*dz+v];};
    const [x0,z0]=point(0,2,1.35);assert.equal(land.raycast(x0,7.85,z0,dx,0,dz,18),undefined,'uninterrupted axial sightline');
    for(let i=0;i<4;i++){
      const [x,z]=point(i,2,3.98);assert.ok(land.clear(x,6+D,z));
      const crown=land.raycast(x,7.85,z,0,1,0,8);assert.ok(crown.kind===12||crown.kind===13);assert.ok(crown.distance>5&&crown.distance<5.7);
      const [px,pz]=point(i,.35,3.86);assert.ok(!land.clear(px,6+D,pz),'side pier is solid');
      const [sx,sz]=point(i,.65,3.55);const base=land.raycast(sx,7.0,sz,0,-1,0,1);near(7-base.distance,6+D+.17,'engaged plinth');
    }
  }
});
test('enclosed stair foot has a thick triple arch but freestanding court flights have clear sky',()=>{
  const platform=KIT_MODULES.find(a=>a.section==='platform'&&a.faces[0]===15&&!a.outdoor),court=KIT_MODULES.find(a=>a.flight===3&&a.outdoor);
  const land=fixture([[2,2,2,packTile(platform.id)],[4,2,2,packTile(court.id)]]);
  for(const z of [6.04,6.27,6.54]){const hit=land.raycast(8,6+D+.001,z,0,1,0,4);assert.equal(hit.kind,12);assert.ok(hit.distance>1.8);}
  assert.equal(land.raycast(16,6.6,8,0,1,0,4),undefined);
});
test('the lowest loaded band arrests a fall without grounding until detail arrives',()=>{
  const land=fixture([[2,0,2,0],[2,-8,2,0]]),w=new NativeExplorer(land,pose(8,10,8));for(let i=0;i<620&&!w.pending;i++)tick(w,1,{forward:0});
  assert.ok(w.pending&&Math.abs(w.footY+34)<.001);assert.equal(w.vy,-15);
  land.install({cx:0,cz:0,cy:-2,detail:true,tiles:new Uint16Array(512)});tick(w,30,{forward:0});assert.ok(w.footY<-37&&w.vy===-15);
});
