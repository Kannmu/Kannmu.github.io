import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPAN, basin, building, opening } from '../../../public/games/still-tide/basins.mjs';
import { walker, advance, walk } from '../../../public/games/still-tide/walk.mjs';
import { bake } from '../../../public/games/still-tide/kiln.mjs';
import { field, survey, reflections, leaks } from '../../../public/games/still-tide/acoustics.mjs';

const near = (a,b,tolerance=1e-5) => assert.ok(Math.abs(a-b)<tolerance, `${a} != ${b}`);
const world = rooms => new Map(rooms.map(room=>[`${room.ix},${room.iz}`,{...room,mesh:true}]));
function traverse(p,rooms,x,z) {
  const steps=Math.ceil(Math.hypot(x,z)*20);
  const endX=p.ix*SPAN+p.x+x, endZ=p.iz*SPAN+p.z+z;
  for(let i=0;i<steps;i++) advance(p,rooms,x/steps,z/steps);
  near(p.ix*SPAN+p.x,endX); near(p.iz*SPAN+p.z,endZ);
}

test('openings agree from either side, including multi-cell districts and negative addresses',()=>{
  for(let i=-40;i<=40;i++) for(let j=-40;j<=40;j++) {
    for(const [k,u,v] of [[1,1,0],[2,0,1]]){
      const a=opening(i,j,k), b=opening(i+u,j+v,(k+2)%4);
      assert.deepEqual({...a,center:a.center+0},{...b,center:0-b.center});
    }
  }
  for(const [x,z,n] of [[0,0,1],[0,-3,3],[3,0,3],[4,4,4],[-3,-4,4]]){
    const group=building(x,z);
    assert.equal(group.length,n);
    const layout=r=>[r.ix,r.iz,r.y,r.H,r.plan,r.aperture,r.ports];
    for(const cell of group) assert.deepEqual(building(cell.ix,cell.iz).map(layout),group.map(layout));
  }
});

test('deep districts change a familiar plan without breaking the thresholds',()=>{
  const low=basin(-24,0), high=basin(-21,10);
  assert.equal(low.plan,'forest'); assert.equal(high.plan,low.plan);
  assert.ok(high.H>3*low.H && low.barriers.length>2*high.barriers.length);
  for(const room of [low,high,basin(0,-13),basin(0,-14)]){
    const {ix,iz,ports}=room, next=basin(ix,iz-1), x=ports[0].center;
    assert.ok(ports.every(port=>port.rise<=room.H && port.width>=1.8));
    const rooms=world([room,next]);
    const p={ix,iz,x,z:-14,ground:-.4};
    traverse(p,rooms,0,-2); assert.equal(p.iz,iz-1);
    traverse(p,rooms,0,2); assert.equal(p.iz,iz);
  }
});

test('walk off the initial steps, wade through the arch and climb back, even at low frame rates',()=>{
  const rooms=world([basin(0,0),basin(0,-1)]), p=walker(), contacts=[];
  const input={forward:1,side:0,turn:0,tilt:0,run:false};
  const step=p=>contacts.push(p.ground);
  p.yaw=0;
  for(let i=0;i<195;i++) walk(p,rooms,input,.09,step,false);
  assert.equal(p.iz,-1);
  assert.ok(contacts.includes(.12) && contacts.includes(-.68));
  assert.equal(p.bob,0);
  input.forward=-1;
  for(let i=0;i<195;i++) walk(p,rooms,input,.09,step,false);
  assert.equal(p.iz,0); near(p.ground,.12);
  const stop={ix:0,iz:0,x:0,z:-14.99,ground:-.4};
  assert.equal(advance(stop,new Map(),0,-.04),0);
  assert.equal(stop.iz,0);
});

test('the low elbow occludes the shaft but can be walked both ways',()=>{
  const rooms=world([basin(0,-2),...building(0,-3)]);
  const p={ix:0,iz:-2,x:-4.8,z:-14,ground:-.4};
  traverse(p,rooms,0,6);
  const blocked={...p};
  for(let i=0;i<100;i++) advance(blocked,rooms,0,.05);
  assert.ok(blocked.z < -7.2);
  for(const [x,z] of [[7.4,0],[0,8],[0,-8],[-7.4,0],[0,-8]]) traverse(p,rooms,x,z);
  assert.equal(p.iz,-3); near(p.ground,-.4);
});

test('two independent heights at the viaduct, and no seam at a four-way crossing',()=>{
  const rooms=world(building(0,3));
  const p={ix:1,iz:3,x:11,z:0,ground:-.4};
  for(const dx of [-41,-41,41,41]){
    traverse(p,rooms,dx,0);
    near(p.ground,p.ix===0?6.6:-.4);
  }
  const under={ix:0,iz:3,x:3,z:-8,ground:-.4};
  traverse(under,rooms,0,16); near(under.ground,-.4);
  const court=world(building(3,3)), q={ix:3,iz:3,x:5,z:5,ground:-.4};
  traverse(q,court,20,20); near(q.ground,-.4);
  assert.equal(q.ix,4); assert.equal(q.iz,4);
  traverse(q,court,-20,-20);
});

test('audio crosses a true opening, measures the ceiling, and reflects from water at y=0',async()=>{
  const cells=[];
  for(const z of [0,-1,-2,-3]) cells.push(...await bake(0,z));
  const rooms=world(cells.map(({room,tree})=>({...room,tree})));
  const at=(x,z,iz)=>field({x,z,ix:0,iz,y:.8},rooms);
  const a=at(-3,-14.97,0), b=at(-3,14.97,-1);
  const path=space=>space.cast(space.ear,[0,0,-1]).distance;
  assert.ok(path(a)>10); near(path(a)-path(b),.06);
  near(survey(a).low,survey(b).low,.15);
  const low=at(-4.8,-10,-2), high=at(0,0,-2);
  near(low.cast(low.ear,[0,1,0]).distance,2.4,.001);
  assert.equal(high.cast(high.ear,[0,1,0]),null);
  const narrow=survey(low), shaft=survey(high);
  assert.ok(shaft.low>narrow.low && narrow.low>narrow.high);
  assert.notDeepEqual(shaft.times,narrow.times);
  const echoes=reflections(high,shaft.planes,[0,.04,0]);
  near(echoes[0].distance,.84);
  assert.ok(echoes.some(r=>r.distance>8));
  const drops=leaks(rooms.get('0,0'));
  assert.ok(drops.length>0);
  const [again]=await bake(0,0);
  assert.deepEqual(leaks({...again.room,tree:again.tree}),drops);
  assert.ok(cells[0].data.every(Number.isFinite));
  assert.deepEqual(again.data,cells[0].data);
});

test('both orientations of the strip lights deliver nonzero flux without sunlight',async()=>{
  for(const [x,z] of [[4,-1],[-2,-1]]){
    const [{room,data,beam}]=await bake(x,z);
    assert.equal(room.aperture,'night');
    assert.deepEqual(beam,[0,0,0]);
    let peak=0;
    for(let i=0;i<data.length;i+=12) {
      if(data[i+9]===1 && data[i+1]<0 && Math.hypot(data[i],data[i+2])<9) peak=Math.max(peak,data[i+7]);
    }
    assert.ok(peak>.005);
  }
});
