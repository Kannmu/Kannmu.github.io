import assert from 'node:assert/strict';
import test from 'node:test';
import { rayIndex, firstHit } from '../../../public/games/shared/ray-index.mjs';

test('nearest two-sided surface, shared edges, axis parallel rays and segment limits', () => {
  const tris = [];
  for (let z = 20; z > 0; z--) tris.push(0, 0, z, 1, 0, z, 0, 1, z, 1, 1, z, 0, 1, z, 1, 0, z);
  const tree = structuredClone(rayIndex(tris));
  const hit = firstHit(tree, [0.5, 0.5, 0], [0, 0, 1]);
  assert.equal(hit.distance, 1);
  assert.equal(hit.normal[2], -1);
  assert.equal(firstHit(tree, [0, 0, 21], [0, 0, -1]).normal[2], 1);
  assert.equal(firstHit(tree, [0.3, 0.5, 1], [0, 0, 1]).distance, 1);
  assert.equal(firstHit(tree, [0.3, 0.5, 1], [0, 0, 1], 0.9), null);
  assert.equal(firstHit(tree, [2, 0.5, 0], [0, 0, 1]), null);
  assert.equal(firstHit(rayIndex([]), [0, 0, 0], [0, 0, 1]), null);
  assert.throws(() => rayIndex([1]), RangeError);
});
