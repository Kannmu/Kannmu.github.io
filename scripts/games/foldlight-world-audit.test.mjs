import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MeshWriter } from '../../docs/games/foldlight/kit-mesh.js';
import { auditMatrix, PackedSurface, scanWorld } from './foldlight-world-audit.mjs';

test('world audit rays reject backward faces and detect exposed sides', () => {
  const mesh = new MeshWriter(false, false, 1, true);
  mesh.box(1, 2, 1, 7, 3, 5, 63 & ~8); // Remove west face as a negative control.
  const skin = new PackedSurface(mesh.finish());
  assert.equal(skin.hit(1, 3, 4, 2.8, 3.2, 1), 3);
  assert.equal(skin.hit(1, 3, 4, 2.8, 3.2, -1), undefined);
  assert.equal(skin.hit(0, 2.4, 3.1, .9, 1.1, -1), undefined);
  assert.equal(skin.hit(0, 2.4, 3.1, 6.9, 7.1, 1), 7);
});

for (const [seed, blocks] of auditMatrix()) test(`walkable skin and fall protection: ${seed}`, t => {
  const { counts, totals, issues } = scanWorld(seed, blocks);
  t.diagnostic(JSON.stringify({ counts, totals }));
  assert.equal(counts.blocks, blocks.length);
  assert.ok(counts.floors > 100 * blocks.length);
  assert.ok(counts.walls > 75 * blocks.length);
  assert.ok(counts.edges > 100 * blocks.length);
  assert.ok(counts.triangles > 20_000 * blocks.length);
  assert.deepEqual(issues, [], 'each issue carries a seed, XYZ block, and local position for replay');
});
