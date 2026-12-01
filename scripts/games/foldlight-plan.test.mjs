import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SIZE, TILE } from '../../docs/games/foldlight/grid.js';
import { PlanMap } from '../../docs/games/foldlight/plan-map.js';

test('looking down follows a nearby lower route, not a higher or distant ledge', () => {
  const picker = { value: '', options: [{text: 'Auto'}] };
  const plan = new PlanMap({ getContext: () => null }, 'N', picker, 'Auto');
  plan.levels = '9,4,2,0'; // The floor options are already present in the picker.
  function cells(x, z) {
    const grid = new Array(SIZE * SIZE);
    grid[z * SIZE + x] = {x, z, kind: 'deck'};
    return grid;
  }
  const map = new Map([[0, cells(3, 3)], [2, cells(3, 3)], [4, cells(6, 6)], [9, cells(3, 3)]]);
  const land = { revision: 1, chunks: new Map([['0,0', {cx: 0, cz: 0, map}]]) };
  const pose = { x: 3.5 * TILE, z: 3.5 * TILE, y: 7 * LEVEL + 1.65, fly: true, pitch: 0 };
  assert.equal(plan.layerAt(land, pose).layer, 9);
  pose.pitch = -.8;
  assert.equal(plan.layerAt(land, pose).layer, 2);
  pose.x = pose.z = 6.5 * TILE;
  assert.equal(plan.layerAt(land, pose).layer, 4);
  picker.value = '9';
  assert.deepEqual(plan.layerAt(land, pose), { level: 4, layer: 9 });
});
