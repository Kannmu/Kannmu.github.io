import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DataUtils } from '../../docs/assets/vendor/three/three.module.js';
import { buildLightingPacket } from '../../docs/games/infinite-castle/district-light.js';
import { CastleRadiance } from '../../docs/games/infinite-castle/radiance.js';
import { CastleLights } from '../../docs/games/infinite-castle/cluster-lights.js';
import { BAND_HEIGHT } from '../../docs/games/foldlight/grid.js';

function finish(iterator) {
  let step;
  do step = iterator.next(); while (!step.done);
  return step.value;
}

test('worker ray hull and voxel field exclude moving shoji and include sloping paper emitters', () => {
  const packet = finish(buildLightingPacket({
    position: Int16Array.of(0,0,0, 1000,500,0, 0,0,1000),
    palette: Uint8Array.of(32,32,32), index: Uint16Array.of(0,1,2),
    boxes: Float32Array.of(8,0,2, 9,3,3, 10,0,2, 11,3,3),
    fixtures: Float32Array.of(10.5,0,2.5, 2,4), lamps: new Float32Array(),
  }, true));
  const cells = new Map(), vox = packet.lightVoxels;
  for (let j = 0; j < vox.length; j += 4) cells.set(`${vox[j]},${vox[j+1]},${vox[j+2]}`, vox[j+3]);
  assert.equal(cells.get('8,1,2'), 1);
  assert.equal(cells.has('10,1,2'), false);
  assert.equal(cells.get('1,0,1'), 3);
  const tris = packet.lightTriangles;
  assert.equal(tris.length, (12 + 1) * 12);
  assert.deepEqual(Array.from(tris.slice(-12,-3)), [0,0,0,4,2,0,0,0,4]);
  assert.ok(tris.at(-3) > tris.at(-2) && tris.at(-2) > tris.at(-1));
});

test('cluster cells distinguish empty space from light zero and admit more than 256 lights', () => {
  const lights = new CastleLights();
  const p = { x: 0, y: 0, z: 0 };
  try {
    lights.update(p, [], { lights(offer) { offer(0, 0, 0, 1); } });
    const center = 4 * ((16 * 16 + 8) * 32 + 16);
    assert.deepEqual([...lights.ids.subarray(center, center + 4)], [0, 65535, 65535, 65535]);
    assert.equal(lights.ids[0], 65535);
    lights.update(p, [], { lights(offer) {
      for (let z = -44; z <= 44; z += 8) for (let x = -44; x <= 44; x += 8)
        for (const y of [-20, 0, 20]) offer(x, y, z, 1);
    } });
    assert.equal(lights.count, 432);
    assert.ok(lights.ids.some(id => id >= 256 && id < lights.count));
  } finally { lights.dispose(); }
});

test('adjacent bands inject their walls on an unchanged absolute voxel lattice', () => {
  // The same 12cm wall at y=34m in the overlap of two district packets.
  const packet = cy => finish(buildLightingPacket({
    index: new Uint16Array(), palette: new Uint8Array(), position: new Int16Array(), lamps: new Float32Array(),
    boxes: Float32Array.of(0, 33.94 - cy*BAND_HEIGHT, 0, 1, 34.06 - cy*BAND_HEIGHT, 1),
  }, false, cy));
  const field = new CastleRadiance();
  function sample(cy, anchor) {
    field.chunks.clear();
    field.install({cx:0, cy, cz:0}, packet(cy));
    while (field.update({x:0, y:34-anchor*BAND_HEIGHT, z:0}, 0, anchor)) { /* advance frame slices */ }
    const l=field.levels[0], y0 = l.o[1] + anchor*BAND_HEIGHT;
    function mask(y) { return l.mask[-l.o[0] + 64*(y-y0) - 4096*l.o[2]]; }
    return [y0, mask(32), mask(33), mask(34), mask(35)];
  }
  try {
    const expected = [0, 0, 1, 1, 0];
    assert.deepEqual(sample(0, 0), expected);
    assert.deepEqual(sample(1, 0), expected);
    assert.deepEqual(sample(1, 1), expected);
  } finally { field.dispose(); }
});

test('cascade diffuses radiance into air, but a non-emissive bulkhead blocks the same path', () => {
  const field = new CastleRadiance(), p = {x:0, y:0, z:0};
  const chunk = {cx:0, cy:0, cz:0}, lit = [0,0,0,4];
  function sample(mask) {
    field.install(chunk, {lightVoxels:Int16Array.from(mask), lamps:new Float32Array()});
    while (field.update(p)) { /* advance the same slices as the frame loop */ }
    const level = field.levels[0], origin = level.o;
    const i = (2-origin[0])-64*origin[1]-4096*origin[2];
    return DataUtils.fromHalfFloat(level.pixels[4*i]);
  }
  try {
    const open = sample(lit), blocked = [...lit];
    for (let y=-4; y<=4; y++) for (let z=-4; z<=4; z++) blocked.push(1,y,z,1);
    assert.ok(open > .05);
    assert.equal(sample(blocked), 0);
    assert.equal(field.levels.reduce((sum,l) => sum+l.pixels.byteLength,0), 4*1024**2);
  } finally { field.dispose(); }
});
