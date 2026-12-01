import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SIZE, TILE } from '../../docs/games/foldlight/grid.js';
import { PlanMap } from '../../docs/games/foldlight/plan-map.js';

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
