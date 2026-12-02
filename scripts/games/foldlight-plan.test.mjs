import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SIZE, TILE } from '../../docs/games/foldlight/grid.js';
import { PlanMap } from '../../docs/games/foldlight/plan-map.js';
import { sampleSoundscape } from '../../docs/games/foldlight/soundscape.js';

test('the plan follows the feet, while a manually selected layer stays fixed', () => {
  const picker = { value: '', options: [{text: 'Auto'}] };
  const plan = new PlanMap({ getContext: () => null }, 'N', picker, 'Auto');
  plan.levels = '9,4,2,0';
  const cells = new Array(SIZE * SIZE);
  cells[3 * SIZE + 3] = { x: 3, z: 3, kind: 'deck' };
  const map = new Map([[0, cells], [2, cells], [4, cells], [9, cells]]);
  const land = { revision: 1, chunks: new Map([['0,0', { cx: 0, cz: 0, map }]]) };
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

test('sound reads packed light, nearby water across a chunk join, and the surface', () => {
  const parcel = (cx, cz) => ({ cx, cz, map:new Map([[0,new Array(SIZE ** 2)]]),
    environment:{ y0:-2, light:new Uint8Array(SIZE ** 2 * 8), material:new Uint8Array(SIZE ** 2 * 8), water:new Uint8Array(SIZE ** 2 * 8) } });
  const left = parcel(-1,0), right = parcel(0,0), row = 3;
  const local = row * SIZE + SIZE - 1, flat = 2 * SIZE ** 2 + local;
  left.map.get(0)[local] = {kind:'gallery',ports:3};
  left.environment.light[flat] = (13 << 4) | 2;
  left.environment.material[flat] = 3;
  right.environment.water[2 * SIZE ** 2 + row * SIZE] = 1;
  const land = { at: (x, z, y) => y < -2*LEVEL || z < 0 || z >= TILE*SIZE || x < -TILE*SIZE || x >= TILE*SIZE ? undefined : x < 0 ? left : right };
  const pose = { x:-.65, z:(row+.5)*TILE, footY:0 };
  const e = sampleSoundscape(land, pose);
  assert.equal(e.sky, 2);
  assert.equal(e.lamp, 13);
  assert.equal(e.stone, 3);
  assert.ok(e.dx > 0 && e.water > .3 && e.enclosure > .5);
  assert.equal(sampleSoundscape(land, pose, false).water, 0);
});
