import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { CityView, playerNearPlane } from '../../docs/games/strata-courts/city-view.js';
import { makeAtlas } from '../../docs/games/strata-courts/gpu-raster-atlas.js';
import { hiddenFaces } from '../../docs/games/strata-courts/gpu-raster-hiz.js';
import { KIT_MODULES } from '../../docs/games/strata-courts/kit-catalog.js';
import { decodeKitAtlas, combineKitAtlases } from '../../docs/games/strata-courts/kit-assets.js';

// Capture the mapped GPU storage bytes. This deliberately does not call the
// uploader's bucket or mask helpers when deriving expected descriptors.
const device = {
  createBuffer({ size }) {
    const data = new ArrayBuffer(size);
    return {
      getMappedRange: () => data,
      unmap() {},
      destroy() {
        this.destroyed = true;
      },
      data,
    };
  },
};
const worldFaceMask = (m) => [0, 1, 2, 3, 5, 4].reduce((bits, src, dst) => bits | (((m >>> src) & 1) << dst), 0);

test('preview and refined GPU storage preserve packed vertices, materials, bounds and indirect costs', (t) => {
  if (!globalThis.GPUBufferUsage) {
    globalThis.GPUBufferUsage = { STORAGE: 128 };
    t.after(() => {
      delete globalThis.GPUBufferUsage;
    });
  }
  const file = readFileSync(new URL('../../docs/games/strata-courts/assets/architecture.fkm', import.meta.url));
  const cut = 20 + file.readUInt32LE(8);
  const decode = (bytes) => decodeKitAtlas(Uint8Array.from(gunzipSync(bytes)).buffer);
  const preview = decode(file.subarray(20, cut)),
    full = combineKitAtlases(preview, decode(file.subarray(cut,cut+file.readUInt32LE(12))));
  for (const input of [preview, full]) {
    const atlas = makeAtlas(device, input, KIT_MODULES);
    const u = new Uint32Array(atlas.geometry.data),
      f = new Float32Array(atlas.geometry.data);
    const [lod, page, index, vertex] = u,
      pageCount = input.pages.length / 2;
    assert.deepEqual(
      [lod, page, index, vertex],
      [
        4,
        4 + input.lods.length,
        4 + input.lods.length + 16 * pageCount,
        4 + input.lods.length + 16 * pageCount + input.indices.length,
      ],
    );
    assert.deepEqual(u.subarray(index, vertex), input.indices);
    assert.deepEqual(u.subarray(vertex), input.vertices);
    for (let p = 0; p < pageCount; p++) {
      const o = page + 16 * p,
        first = input.pages[p * 2],
        n = input.pages[p * 2 + 1];
      assert.deepEqual(
        [...u.subarray(o, o + 4)],
        [
          first,
          n,
          [16, 32, 64].findIndex((cap) => 3 * cap >= n),
          worldFaceMask(input.pageMeta[p]) | (input.pageMeta[p] & 0xff00),
        ],
      );
      for (const d of [0, 1, 2, 4, 5, 6]) assert.equal(f[o + 4 + d], input.pageBounds[8 * p + d]);
      assert.deepEqual(f.subarray(o + 12, o + 16), input.normalCones.subarray(4 * p, 4 * p + 4));
    }
    for (const mod of KIT_MODULES) {
      assert.equal(atlas.sealed[mod.id], worldFaceMask(input.moduleMasks[mod.id]));
      const cost = [0, 0, 0, 0];
      for (let level = 0; level < 3; level++) {
        const slot = 3 * mod.id + level,
          o = 4 * slot,
          first = input.lods[o],
          pages = input.lods[o + 1] + input.lods[o + 2];
        assert.equal(u[lod + o], first);
        assert.equal(u[lod + o + 1], pages);
        assert.equal(f[lod + o + 2], input.lodErrors[slot]);
        assert.equal(u[lod + o + 3], input.lods[o + 3]);
        const bins = [0, 0, 0];
        let triangles = 0;
        for (let i = first; i < first + pages; i++) {
          const n = input.pages[2 * i + 1] / 3;
          bins[[16, 32, 64].findIndex((cap) => cap >= n)]++;
          triangles += n;
        }
        assert.equal(triangles, u[lod + o + 3]);
        for (let b = 0; b < 3; b++) cost[b] = Math.max(cost[b], bins[b]);
        cost[3] = Math.max(cost[3], pages);
      }
      assert.deepEqual(atlas.costs[mod.id], cost);
    }
    atlas.destroy();
    assert.ok(atlas.geometry.destroyed);
  }
});

test('hidden faces need an opposing sealed neighbour in world space, including across chunk seams', () => {
  const directions = [
    [0, 0, -1],
    [1, 0, 0],
    [0, 0, 1],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ];
  const rotate = ([x, y, z], turn) =>
    [
      [x, y, z],
      [-z, y, x],
      [-x, y, -z],
      [z, y, -x],
    ][turn];
  const tile = ([x, y, z]) => (x & 7) + 8 * (z & 7) + 64 * (y & 7);
  const center = { cx: -3, cy: -1, cz: 2, tiles: new Uint16Array(512) };
  for (const crossSeam of [false, true])
    for (const step of directions) {
      const p = step.map((d) => (crossSeam && d !== 0 ? (d < 0 ? 0 : 7) : 3));
      const next = p.map((x, i) => x + step[i]);
      const coords = [center.cx, center.cy, center.cz].map((c, i) => c + Math.floor(next[i] / 8));
      const other = crossSeam
        ? { cx: coords[0], cy: coords[1], cz: coords[2], tiles: new Uint16Array(512) }
        : center;
      const neighbours = new Map([[coords.join(','), other]]);
      for (let r = 0; r < 4; r++)
        for (let ar = 0; ar < 4; ar++)
          for (let f = 0; f < 6; f++) {
            const outward = rotate(directions[f], ar);
            const covers = step.every((v, i) => v === -outward[i]);
            const pageFace = directions.findIndex((n) => rotate(n, r).every((v, i) => v === step[i]));
            other.tiles[tile(next)] = 2 + 256 * ar;
            assert.equal(
              hiddenFaces(neighbours, center, tile(p), 3 + 256 * r, [0, 1 << f]),
              covers ? 1 << pageFace : 0,
            );
          }
      other.tiles[tile(next)] = 0;
      assert.equal(hiddenFaces(neighbours, center, tile(p), 3, [0, 63]), 0);
    }
});

test('native vista eases to a clamped target and floating origins preserve local metres', () => {
  const view = Object.create(CityView.prototype);
  view.raster = { width: 800, height: 600 };
  view.pose({ x: -(2 ** 38) + 2.25, y: 1.75, z: 2 ** 40 + 3.5, pitch: 0, yaw: 0 });
  view.fogFar = 32;
  view.setVista(999);
  assert.equal(view.vistaTarget, 360);
  assert.equal(view.dirty, true);
  let previous = 32;
  for (let i = 0; i < 240; i++) {
    const frame = view.frame(i * 16);
    assert.deepEqual(frame.eye, [2.25, 1.75, 3.5]);
    assert.ok(frame.fogFar >= previous && frame.fogFar <= 360);
    if (i === 0) assert.ok(frame.fogFar > 32 && frame.fogFar < 360);
    previous = frame.fogFar;
  }
  assert.equal(previous, 360);
  view.dirty = false;
  view.setVista(360);
  assert.equal(view.dirty, false);
  view.setVista(NaN);
  assert.equal(view.vistaTarget, 128);
  assert.equal(view.dirty, true);
});

test('near-plane corners cannot extend beyond the eye clearance', () => {
  for (const [fov, aspect] of [
    [53, 16 / 10],
    [53, 32 / 9],
    [82, 9 / 16],
  ]) {
    const near = playerNearPlane(fov, aspect),
      tangent = Math.tan((fov * Math.PI) / 360);
    assert.ok(near > 0.05 && near < 0.14);
    assert.ok(near * Math.hypot(1, tangent, tangent * aspect) + 0.02 < 0.15);
  }
});
