import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SIZE, TILE, packTile, cellIndex } from '../../../public/games/strata-courts/world-native-grid.js';
import { KIT_MODULES, KIT_DECK, OPEN_HALL, WALL } from '../../../public/games/strata-courts/kit-catalog.js';
const word = (role, ports) => packTile(KIT_MODULES.find(a => a.role === role && (ports === undefined || a.ports === ports)).id, 0, 0);
const parcel = (cx, cy, cz) => ({ cx, cy, cz, tiles: new Uint16Array(SIZE ** 3) });
import { PlanMap } from '../../../public/games/strata-courts/plan-map.js';
import { NativeLand } from '../../../public/games/strata-courts/spatial-native.js';
import { sampleSoundscape } from '../../../public/games/strata-courts/soundscape.js';
import { walkGraph,faceLane } from '../../../public/games/strata-courts/walk-graph.js';
import { selectSpawn } from '../../../public/games/strata-courts/world-native-spawn.js';
import { stepSpacing } from '../../../public/games/strata-courts/walking.js';

test('opposite ledges meeting at one point are separate routes and separate spawn candidates',()=>{
  const states=new Array(512), make=(mask,...parts)=>{
    const lanes=[0,1,2,3].map(d=>faceLane(mask,d));
    const ports=lanes.reduce((bits,l,d)=>l?bits|1<<d:bits,0);
    return {ports,walkPorts:ports,lanes,faces:lanes.map(l=>l?OPEN_HALL:WALL),floorMask:mask,wetMask:0,floorComponents:parts};
  };
  states[cellIndex(3,3,3)]=make(9,1,8);
  states[cellIndex(3,3,2)]=make(4,4);
  states[cellIndex(3,3,4)]=make(2,2);
  states[cellIndex(3,3,5)]=make(2,2); // Not attached to the preceding north-only ledge.
  const {census,groups}=walkGraph(states);
  assert.deepEqual(census,{cells:4,links:2,components:3,largest:2,isolated:1});
  assert.deepEqual(groups.map(g=>g.size).sort(),[1,2,2]);
  const spawn=selectSpawn(states);
  assert.equal(spawn.y,10+KIT_DECK);
  assert.notEqual(spawn.x%4,0,'The foot must not be on the pinched corner');
});

test('the plan follows the feet, while a manually selected layer stays fixed', () => {
  const picker = { value: '', options: [{text: 'Auto'}] };
  const plan = new PlanMap({ getContext: () => null }, 'N', picker, 'Auto');
  plan.levels = '9,4,2,0';
  const lower = parcel(0,0,0), upper = parcel(0,1,0);
  for (const y of [0,2,4]) lower.tiles[cellIndex(3,y,3)] = word('arch_hall');
  upper.tiles[cellIndex(3,1,3)] = word('arch_hall');
  const land = { revision: 1, chunks: new Map([['0,0', lower],['0,0,1', upper]]) };
  const pose = { x: 3.5 * TILE, z: 3.5 * TILE, footY: 2 * LEVEL, pitch: -.8 };
  assert.deepEqual(plan.layerAt(land, pose), { level: 2, layer: 2 });
  picker.value = '9';
  pose.footY = 4 * LEVEL;
  assert.deepEqual(plan.layerAt(land, pose), { level: 4, layer: 9 });
  assert.equal(picker.options[0].text, 'Auto (L4)');
});

test('walking trails are sampled per floor and do not join across resets', () => {
  const plan = new PlanMap({ getContext: () => null }, 'N', {}, 'Auto');
  plan.record({x:1, z:2, footY:0});
  plan.record({x:1.9, z:2, footY:0});
  plan.record({x:2.4, z:2, footY:0});
  plan.record({x:2.4, z:2, footY:LEVEL});
  plan.breakTrail();
  plan.record({x:3, z:3, footY:LEVEL});
  assert.deepEqual([...plan.trailAt()], [
    {x:1, z:2, level:0, join:false}, {x:2.4, z:2, level:0, join:true},
    {x:2.4, z:2, level:1, join:true}, {x:3, z:3, level:1, join:false},
  ]);
  for (let x=10;x<4200;x+=2) plan.record({x, z:3, footY:LEVEL});
  const trail = [...plan.trailAt()];
  assert.equal(trail.length, 2048);
  assert.equal(trail.at(-1).x, 4198);
});

test('six native acoustic rays separate stacked indoor bays from a tall open shaft', () => {
  const cave = new NativeLand(), shaft = new NativeLand();
  const enclosed = parcel(0,0,0), open = parcel(0,0,0);
  enclosed.detail=open.detail=true;
  const bay = packTile(KIT_MODULES.find(a => a.role==='corridor'&&a.ports===15).id);
  for (let y=1;y<=5;y++)for(let z=1;z<=5;z++)for(let x=1;x<=5;x++) {
    enclosed.tiles[cellIndex(x,y,z)] = bay;
  }
  cave.install(enclosed); shaft.install(open);
  for (const [x,y,z] of [[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]]) {
    shaft.install({...parcel(x,y,z),detail:true});
  }
  const pose = { x:12.5, y:13.2, z:12.5 };
  const quiet=sampleSoundscape(cave,pose), outside=sampleSoundscape(shaft,pose);
  assert.equal(quiet.distances.length,6);
  assert.ok(!('wind' in quiet) && !('wind' in outside));
  assert.ok(outside.openness>quiet.openness && outside.decay>quiet.decay);
  assert.ok(outside.decay<=2.5);
});

test('measured gait spacing removes rapid tapping without slowing movement',()=>{
  const walk=stepSpacing(false,false),run=stepSpacing(true,false),crouch=stepSpacing(false,true);
  assert.ok(walk>1.2&&walk<1.35,`walk stride ${walk} m`);
  assert.ok(run>walk&&run<1.5,`run stride ${run} m`);
  assert.ok(crouch<walk&&crouch>.85,`crouch stride ${crouch} m`);
  assert.ok(2.6/walk<2.2,'walking footfall rate stays below 2.2 Hz');
  assert.ok(3.9/run<2.9,'running remains deliberate, not a rapid rattle');
});
test('a curved shoreline is localized on its radius, filtered behind stone and rotated with the listener',()=>{
  const page=parcel(0,0,0),land=new NativeLand();
  page.detail=true;page.heads=new Uint32Array(512*4);page.wetCells=Uint16Array.of(0);
  page.tiles[0]=2;page.heads.set([0,1,1,1]);
  // The square bounding footprint extends beyond the circular waterline.
  page.rows=Float32Array.of(2,1.999,2,7,1.8,.001,1.8,1.8);
  land.install(page);
  const pose={x:1.9,y:1,z:1.9,yaw:0,pitch:0};
  const direct=sampleSoundscape(land,pose).water;
  assert.ok(direct&&!direct.blocked);
  assert.ok(Math.abs(direct.distance-Math.hypot(1,Math.hypot(1.9,1.9)-1.8))<1e-5);
  const reversed=sampleSoundscape(land,{...pose,yaw:Math.PI}).water;
  assert.ok(Math.abs(direct.x+reversed.x)<1e-5&&Math.abs(direct.z+reversed.z)<1e-5);
  page.heads.set([0,2,1,2]);
  page.rows=Float32Array.of(3.62,2.5,3.62,8,.065,.7,.3,0,...page.rows);
  assert.equal(sampleSoundscape(land,pose).water.blocked,true);
});
