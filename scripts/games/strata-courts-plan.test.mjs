import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SIZE, TILE, packTile, cellIndex } from '../../docs/games/strata-courts/world-native-grid.js';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
const word = (role, ports) => packTile(KIT_MODULES.find(a => a.role === role && (ports === undefined || a.ports === ports)).id, 0, 0);
const parcel = (cx, cy, cz) => ({ cx, cy, cz, tiles: new Uint16Array(SIZE ** 3) });
import { PlanMap } from '../../docs/games/strata-courts/plan-map.js';
import { NativeLand } from '../../docs/games/strata-courts/spatial-native.js';
import { sampleSoundscape } from '../../docs/games/strata-courts/soundscape.js';

test('the plan follows the feet, while a manually selected layer stays fixed', () => {
  const picker = { value: '', options: [{text: 'Auto'}] };
  const plan = new PlanMap({ getContext: () => null }, 'N', picker, 'Auto');
  plan.levels = '9,4,2,0';
  const lower = parcel(0,0,0), upper = parcel(0,1,0);
  for (const y of [0,2,4]) lower.tiles[cellIndex(3,y,3)] = word('hall',3);
  upper.tiles[cellIndex(3,1,3)] = word('hall',3);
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

test('six native acoustic rays separate a closed room from a tall open shaft', () => {
  const cave = new NativeLand(), shaft = new NativeLand();
  const enclosed = parcel(0,0,0), open = parcel(0,0,0);
  enclosed.detail=open.detail=true;
  enclosed.tiles[cellIndex(3,3,3)] = word('room',0);
  cave.install(enclosed); shaft.install(open);
  for (const [x,y,z] of [[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]]) {
    shaft.install({...parcel(x,y,z),detail:true});
  }
  const pose = { x:14, y:13.9, z:14 };
  const quiet=sampleSoundscape(cave,pose), outside=sampleSoundscape(shaft,pose);
  assert.equal(quiet.distances.length,6);
  assert.ok(!('wind' in quiet) && !('wind' in outside));
  assert.ok(outside.openness>quiet.openness && outside.decay>quiet.decay);
  assert.ok(outside.decay<=2.5);
});
