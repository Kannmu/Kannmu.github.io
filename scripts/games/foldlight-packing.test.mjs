import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CityView, playerNearPlane } from '../../docs/games/foldlight/city-view.js';
import { makeAtlas, SMALL, LARGE } from '../../docs/games/foldlight/gpu-raster-atlas.js';
import { decodeKitAtlas, decodeKitMeshes } from '../../docs/games/foldlight/kit-assets.js';
import { generate } from '../../docs/games/foldlight/district-mesh.js';
import { BAND_HEIGHT, LEVEL, SIZE, TILE, WIDTH } from '../../docs/games/foldlight/grid.js';
import { MeshWriter, POSITION_SCALE } from '../../docs/games/foldlight/kit-mesh.js';
import { buildGeometry, lampSitesForCell } from '../../docs/games/foldlight/kit.js';
import { MAX_Y, MIN_Y } from '../../docs/games/foldlight/world-grid.js';
import { buildWorldLight } from '../../docs/games/foldlight/world-light.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const seed = 'sun-court';
const unpack = code => code / POSITION_SCALE;
function renderBytes(mesh) {
  return [...Object.values(mesh).filter(ArrayBuffer.isView),
    ...(mesh.instances ?? []).flatMap(batch => [batch.transform, batch.appearance])]
    .reduce((sum, array) => sum + array.byteLength, 0);
}
const rawMesh = (district, options) => buildGeometry(district, { light: buildWorldLight(district, lampSitesForCell), ...options });

test('both worker LODs halve position bytes without changing collision or other render data', t => {
  assert.equal(1 / POSITION_SCALE, .004);
  for (const [cx, cz, cy] of [[-1, 0, 0], [0, 0, -37], [24, -23, -72]]) for (const detail of [true, false]) {
    const raw = rawMesh(generateDistrict(seed, cx, cz, cy), { detail });
    const { geometry, chunk } = generate({ seed, cx, cz, cy, detail });
    assert.ok(raw.position instanceof Float32Array);
    assert.ok(geometry.position instanceof Int16Array);
    assert.equal(geometry.position.length, raw.position.length);
    assert.equal(geometry.position.byteLength, raw.position.byteLength / 2);
    const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    let error = 0;
    for (let i = 0; i < geometry.position.length; i++) {
      const axis = i % 3, n = unpack(geometry.position[i]);
      error = Math.max(error, Math.abs(n - raw.position[i]));
      bounds[axis] = Math.min(bounds[axis], n);
      bounds[axis + 3] = Math.max(bounds[axis + 3], n);
    }
    assert.ok(error <= .5 / POSITION_SCALE + 5e-6, 'max error is half a quantization step plus Float32 rounding');
    assert.deepEqual(geometry.bounds, Float32Array.from(bounds));
    assert.ok(geometry.normal instanceof Int8Array);
    for (const field of ['normal', 'ambient', 'light', 'material', 'instances']) assert.deepEqual(geometry[field], raw[field], field);
    if (!geometry.sections) assert.deepEqual(geometry.index, raw.index);
    else assert.equal(geometry.index.length, raw.index.length);
    if (detail) {
      assert.deepEqual(chunk.floors, raw.floors);
      assert.deepEqual(chunk.boxes, raw.boxes);
    } else {
      assert.equal(chunk.floors, undefined);
      assert.equal(chunk.boxes, undefined);
    }
    const packedBytes = renderBytes(geometry);
    const rawBytes = packedBytes + raw.position.byteLength - geometry.position.byteLength;
    assert.ok(packedBytes < .8 * rawBytes);
    t.diagnostic(`cy=${cy} ${detail ? 'near' : 'far'}: ${rawBytes} -> ${packedBytes} bytes, max position error ${(error * 1000).toFixed(2)} mm`);
  }
});

function boundaryPoints(mesh, axis, plane, translation) {
  const points = new Set();
  for (let i = 0; i < mesh.position.length; i += 3) {
    if (mesh.position[i + axis] !== plane) continue;
    points.add(translation.map((delta, d) => mesh.position[i + d] + delta).join(','));
  }
  assert.ok(points.size > 0);
  return points;
}

test('tile edges and switchback landings retain identical encoded coordinates between chunks and LODs', () => {
  const one = (cell, detail) => buildGeometry({ seed, cy: 1, cells: [{ dir: 1, ports: 0, ...cell }] }, { detail, packed: true });
  for (const detail of [true, false]) {
    const street = { kind: 'street', y: 1, z: 3 };
    assert.deepEqual(boundaryPoints(one({ ...street, x: WIDTH / TILE - 1 }, detail), 0, WIDTH * POSITION_SCALE, [0, 0, 0]),
      boundaryPoints(one({ ...street, x: 0 }, !detail), 0, 0, [WIDTH * POSITION_SCALE, 0, 0]));
    const core = { kind: 'core', x: 0, z: 0 };
    const lower = boundaryPoints(one({ ...core, y: MAX_Y }, detail), 1, Math.round((MAX_Y + 1) * LEVEL * POSITION_SCALE), [0, 0, 0]);
    const upper = boundaryPoints(one({ ...core, y: MIN_Y }, !detail), 1, MIN_Y * LEVEL * POSITION_SCALE, [0, Math.round(BAND_HEIGHT * POSITION_SCALE), 0]);
    // Both faces contain the east landing corners; other core wall details differ.
    assert.ok([...lower].filter(point => upper.has(point)).length >= 2);
  }
});

// Capture the exact mapped buffers written by the production atlas uploader. The
// browser suite separately verifies real compute culling, draws and pixel output.
const captureDevice = {
  createBuffer({size}) {
    const data = new ArrayBuffer(size);
    return {getMappedRange: () => data, unmap() {}, destroy() { this.destroyed = true; }, data};
  },
};

test('native GPU pages preserve all packed vertex channels and complete triangles at every LOD', t => {
  if (!globalThis.GPUBufferUsage) {
    globalThis.GPUBufferUsage = { STORAGE: 128 };
    t.after(() => { delete globalThis.GPUBufferUsage; });
  }
  for (const archive of ['architecture-preview.fkm', 'architecture.fkm']) {
    const payload = gunzipSync(readFileSync(new URL(`../../docs/games/foldlight/assets/${archive}`, import.meta.url)));
    const bytes = payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength);
    const {modules} = decodeKitMeshes(bytes), input = decodeKitAtlas(bytes);
    const atlas = makeAtlas(captureDevice, input, modules);
    const xyz = new Float32Array(atlas.vtx.data), channels = new Uint32Array(atlas.vtx.data);
    const indices = new Uint32Array(atlas.idx.data), pages = new Uint32Array(atlas.page.data), lod = new Uint32Array(atlas.lod.data);
    assert.deepEqual(channels, input.vertices);
    assert.deepEqual(indices, input.indices);
    const costs = [0, 0, 0];
    for (const asset of modules) for (const [level, mesh] of asset.lods.entries()) {
      const slot = (asset.id * 3 + level) * 4;
      const [first, large, small, faces] = lod.subarray(slot, slot + 4);
      assert.equal(faces * 3, mesh.index.length);
      costs[level] += faces;
      let consumed = 0;
      for (let j = 0; j < large + small; j++) {
        const [start, count] = pages.subarray(2*(first+j), 2*(first+j+1));
        assert.equal(start, pages[2*first] + consumed);
        assert.ok(count > 0 && count % 3 === 0 && count <= 3 * (j < large ? LARGE : SMALL));
        for (let k=0; k<count; k++) {
          const i=indices[start+k]*4, v=mesh.index[consumed+k];
          for (let d=0; d<3; d++) {
            assert.equal(xyz[i+d], mesh.position[v*3+d]);
            assert.equal(channels[i+3] >>> (8*d) & 255, mesh.normal[v*3+d] & 255);
            assert.ok(xyz[i+d] >= -.0001 && xyz[i+d] <= 4.0001, `${asset.name}: local bounds`);
          }
          assert.equal(channels[i+3] >>> 24, mesh.material[v]);
        }
        consumed += count;
      }
      assert.equal(consumed, mesh.index.length);
    }
    assert.ok(costs.every(n => n > 0));
    if (archive === 'architecture.fkm') assert.ok(costs[0] > costs[1] && costs[1] > costs[2], `LOD triangle totals: ${costs}`);
    atlas.destroy();
    assert.ok([atlas.vtx, atlas.idx, atlas.page, atlas.lod].every(b => b.destroyed));
  }
});

test('native vista changes invalidate draws and floating origins preserve local metres', () => {
  const view = Object.create(CityView.prototype);
  view.setVista(999);
  assert.equal(view.fogFar, 360);
  assert.equal(view.dirty, true);
  view.dirty = false;
  view.setVista(360);
  assert.equal(view.dirty, false);
  view.setVista(NaN);
  assert.equal(view.fogFar, 128);
  view.raster = {width: 800, height: 600};
  view.pose({x: -(2**38) + 2.25, y: 1.75, z: 2**40 + 3.5, pitch: 0, yaw: 0});
  assert.deepEqual(view.frame(0).eye, [2.25, 1.75, 3.5]);
});

test('grade sections reference the same packed vertices and only reorder complete triangles', () => {
  // Dense facades supply all four quadrants without depending on a particular WFC layout.
  const district = { seed, cx: 0, cz: 0, cy: 0, cells: Array.from({ length: 5 * SIZE ** 2 }, (_, i) =>
    ({ kind: 'room', x: i % SIZE, y: Math.floor(i / SIZE ** 2), z: Math.floor(i / SIZE) % SIZE, ports: 0, dir: 0 }))
    .filter(c => !((c.x + c.z) & 1)) };
  const { geometry } = generate({ seed, cx: 0, cz: 0, detail: true }, { *get() { return district; } });
  const raw = rawMesh(district, { detail: true, packed: true });
  const { sections, index, position } = geometry;
  assert.equal(sections?.length, 32, 'one section per populated quadrant');
  assert.equal(index.length, raw.index.length);
  const cursor = Int32Array.from({ length: 4 }, (_, q) => sections[q * 8]);
  const split = WIDTH * POSITION_SCALE * 1.5;
  for (let i = 0; i < raw.index.length; i += 3) {
    const [a, b, c] = [raw.index[i] * 3, raw.index[i + 1] * 3, raw.index[i + 2] * 3];
    const q = Number(position[a] + position[b] + position[c] >= split) |
      (Number(position[a + 2] + position[b + 2] + position[c + 2] >= split) << 1);
    for (let j = 0; j < 3; j++) if (index[cursor[q]++] !== raw.index[i + j]) assert.fail(`changed triangle ${i / 3}`);
  }
  for (let q = 0; q < 4; q++) {
    const [offset, count, minX,,, maxX] = sections.subarray(q * 8, (q + 1) * 8);
    assert.equal(cursor[q], offset + count);
    assert.ok(maxX - minX < WIDTH * .75);
  }
});

test('near-plane corners cannot extend beyond the eye clearance', () => {
  for (const [fov, aspect] of [[53, 16 / 10], [53, 32 / 9], [82, 9 / 16]]) {
    const near = playerNearPlane(fov, aspect), tangent = Math.tan(fov * Math.PI / 360);
    assert.ok(near > .05 && near < .14);
    assert.ok(near * Math.hypot(1, tangent, tangent * aspect) + .02 < .15);
  }
});

test('packed writer refuses overflow instead of wrapping a render vertex', () => {
  const writer = new MeshWriter(false, false, 1, true);
  assert.throws(() => writer.box(140, 0, 0, 141, 1, 1), /outside packed range/);
});

test('the shared packed writer stays opt-in for Foldlight lighting and instances', () => {
  // Infinite Castle uses this constructor shape and writes its own palette/lamp metadata.
  const writer = new MeshWriter(true, true, 1, true);
  writer.materials = new Uint8Array(24).fill(25);
  writer.lamps.push(1, 2, 3, 1);
  writer.box(0, 0, 0, 2, 1, 2);
  writer.floor(0, 0, 2, 2, 1);
  writer.obstruction(0, 0, 0, 2, 1, 2);
  const mesh = writer.finish();
  assert.ok(mesh.position instanceof Int16Array && mesh.normal instanceof Int8Array && mesh.index instanceof Uint16Array);
  assert.ok(writer.materials.every(code => code === 25));
  assert.ok(mesh.ambient.every(value => value === 255));
  assert.deepEqual([...mesh.bounds], [0, 0, 0, 2, 1, 2]);
  assert.deepEqual([...mesh.floors], [0, 0, 2, 2, 1, 1, 0]);
  assert.deepEqual([...mesh.boxes], [0, 0, 0, 2, 1, 2]);
  assert.deepEqual([...mesh.lamps], [1, 2, 3, 1]);
  for (const field of ['light', 'material', 'instances', 'waterBounds']) assert.equal(Object.hasOwn(mesh, field), false);
});
