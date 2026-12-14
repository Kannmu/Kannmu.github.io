import assert from 'node:assert/strict';
import test from 'node:test';
import { field, measure, reflections, route } from '../../../public/games/white-vault/sound.mjs';

// Exercise the real worker entry point, including structured clone, without
// building a second, slightly different scene for light and sound tests.
let tile;
globalThis.self = {
  postMessage(data, transfer) {
    tile = structuredClone(data, { transfer });
  },
};
await import('../../../public/games/white-vault/generate.mjs');
async function bake(i, j) {
  await self.onmessage({ data: [i, j] });
  assert.ifError(tile.error);
  assert.ok(tile.verts.every(Number.isFinite));
  return tile;
}
const home = await bake(0, 0);

test('ordered shared samples match across changes of width, orientation and datum', async () => {
  function samples(t, dx, dz) {
    const cut = t.cuts.find((c) => c.dx === dx && c.dz === dz);
    assert.ok(cut.seam.length > 8);
    return cut.seam.map((index) => {
      const [x, y, z, nx, ny, nz] = t.verts.subarray(index - 6, index);
      return [x + 64 * t.i, y + t.base, z + 64 * t.j, nx, ny, nz].map((v) => Math.round(v * 10000));
    });
  }
  for (const [a, dx, dz] of [
    [home, 0, -1],
    [home, 1, 0],
    [await bake(1, 1), 0, -1],
    [await bake(0, 2), -1, 0],
  ]) {
    const b = await bake(a.i + dx, a.j + dz);
    assert.deepEqual(samples(a, dx, dz), samples(b, -dx, -dz));
  }
});

test('the vaulted entrance and open court have different early reflections and decay', () => {
  const world = field(home, (i, j) => (i || j ? null : home));
  function listen(z) {
    const ear = [0, 1.59, z],
      space = measure(world, ear);
    assert.ok(space.high < space.low);
    const echoes = reflections(world, space, ear, [0, 0.08, z]);
    const wall = echoes.find((e) => Math.abs(e.dir[0]) > 0.9);
    return { space, delay: wall.delay };
  }
  const inside = listen(24.5),
    outside = listen(16);
  assert.ok(inside.delay < 0.02 && outside.delay > 0.06);
  assert.ok(outside.space.low > 1.5 * inside.space.low);
  assert.ok(world.cast([0, 1.59, 24.5], [0, 1, 0]));
  assert.equal(world.cast([0, 0.33, 1], [0, 1, 0]), null);
  assert.ok(Math.abs(world.cast([0, 0.33, 1], [0, -1, 0]).distance - 0.72) < 0.001);
});

test('water has a direct path, a quieter filtered path through the opening, or no path', () => {
  const world = field(home, (i, j) => (i || j ? null : home));
  const path = (x) => route(world, [0, 1.59, 24.5], [x, -0.32, 11]);
  const direct = path(0),
    around = path(7);
  assert.equal(direct.transmission, 1);
  assert.ok(around.transmission < 1 && around.transmission > 0 && around.hz < direct.hz);
  assert.ok(around.d > Math.hypot(7, 1.91, 13.5));
  assert.equal(path(10), null);
});
