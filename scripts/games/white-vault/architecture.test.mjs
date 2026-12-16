import assert from 'node:assert/strict';
import test from 'node:test';
import { createPortalGraph, graphLighting, validatePortalGraph } from '../../../public/games/white-vault/topology.mjs';
import { buildDistancePage, sampleDistancePage } from '../../../public/games/white-vault/implicit.mjs';
import { bakeRadiancePage, RADIANCE_SIZE } from '../../../public/games/white-vault/radiance.mjs';
import { shallowWater } from '../../../public/games/white-vault/water-state.mjs';
import { world } from '../../../public/games/white-vault/world.mjs';

test('portal graph is deterministic, three-dimensional and connected locally', () => {
  const a = createPortalGraph(5, 204, 3);
  const b = createPortalGraph(5, 204, 3);
  assert.deepEqual(a, b);
  assert(validatePortalGraph(a));
  assert(a.nodes.some((node) => node.y > -1));
  assert(a.portals.some((edge) => edge.kind === 'stair'));
  assert(a.portals.some((edge) => edge.kind === 'bridge'));
});

test('radiance page is finite and bounded', () => {
  const graph = createPortalGraph(5, 204, 3);
  const page = bakeRadiancePage(graph);
  assert.equal(page.length, RADIANCE_SIZE * RADIANCE_SIZE * 4);
  assert(page.every(Number.isFinite));
  assert(page.every((value, index) => index % 4 === 3 || value >= 0));
  assert([...graphLighting(graph).values()].every((value) => value >= 0 && value <= 1));
});

test('distance page is finite and sampleable', () => {
  const scene = world(5, 204);
  const page = buildDistancePage(scene, { nx: 8, ny: 4, nz: 8, span: 76 });
  assert.equal(page.values.length, 256);
  assert(page.values.every(Number.isFinite));
  assert(Number.isFinite(sampleDistancePage(page, [0, 2, 0])));
});

test('shallow water propagates an impulse and recentres without losing the field', () => {
  const water = shallowWater();
  water.impulse(0, 0, 0.2);
  const before = water.texture(0, 0).data;
  for (let i = 0; i < 20; i++) water.step(1 / 60);
  const after = water.texture(0, 0).data;
  assert.notDeepEqual(after, before);
  water.impulse(14, -8, 0.1);
  water.step(1 / 60);
  assert.equal(water.texture(14, -8).data.length, water.size * water.size * 4);
});
