import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIRECTIONS, LEVEL, TILE } from '../../docs/games/foldlight/grid.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { barrel } from '../../docs/games/foldlight/kit-architecture.js';
import { MeshWriter, POSITION_SCALE, stairSolid } from '../../docs/games/foldlight/kit-mesh.js';
import { faceFrame } from '../../docs/games/foldlight/kit-shell.js';
import { Land } from '../../docs/games/foldlight/spatial.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const packedPoint = (p, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const renderBytes = mesh => mesh.position.byteLength + mesh.normal.byteLength + mesh.ambient.byteLength +
  mesh.index.byteLength + mesh.lamps.byteLength + mesh.bounds.byteLength;

function audit(mesh, closed = false) {
  const { position, index, normal, ambient } = mesh;
  const count = position.length / 3;
  assert.ok(position instanceof Int16Array);
  assert.ok(normal instanceof Int8Array);
  assert.ok(ambient instanceof Uint8Array);
  assert.equal(normal.length, position.length);
  assert.equal(ambient.length, count);
  assert.equal(index.length % 3, 0);
  const used = new Uint8Array(count), vertices = new Map(), triangles = new Set(), edges = new Map();
  const weld = Array.from({ length: count }, (_, i) => {
    const key = packedPoint(position, i).join(',');
    if (!vertices.has(key)) vertices.set(key, vertices.size);
    return vertices.get(key);
  });
  let duplicates = 0, volume = 0;
  for (let i = 0; i < index.length; i += 3) {
    const ia = index[i], ib = index[i + 1], ic = index[i + 2];
    if (ia >= count || ib >= count || ic >= count) assert.fail(`site ${i / 3}: invalid vertex index`);
    used[ia] = used[ib] = used[ic] = 1;
    const a = packedPoint(position, ia), b = packedPoint(position, ib), c = packedPoint(position, ic);
    const n = cross(minus(b, a), minus(c, a));
    if (!n.some(Boolean)) assert.fail(`triangle ${i / 3} collapses after packing: ${a};${b};${c}`);
    if (dot(n, packedPoint(normal, ia)) <= 0) assert.fail(`triangle ${i / 3} has backwards winding: ${a};${b};${c}`);
    const ids = [weld[ia], weld[ib], weld[ic]];
    const key = ids.toSorted((a, b) => a - b).join(',');
    if (triangles.has(key)) duplicates++;
    triangles.add(key);
    if (!closed) continue;
    volume += dot(a, cross(b, c));
    for (let j = 0; j < 3; j++) {
      const a = ids[j], b = ids[(j + 1) % 3], oriented = a < b;
      const edge = oriented ? `${a},${b}` : `${b},${a}`;
      const counts = edges.get(edge) ?? [0, 0];
      counts[oriented ? 0 : 1]++;
      edges.set(edge, counts);
    }
  }
  assert.ok(used.every(Boolean), 'no orphan render vertices');
  if (closed) {
    assert.ok(volume > 0, 'faces bound a positive, outward-facing volume');
    for (const [edge, counts] of edges) assert.deepEqual(counts, [1, 1], `unpaired or non-manifold edge ${edge}`);
    assert.equal(vertices.size - edges.size + triangles.size, 2, 'one closed genus-zero solid');
  }
  assert.equal(duplicates, 0, 'no exact duplicate triangles irrespective of winding or vertex splits');
  return { vertices: count, triangles: index.length / 3, bytes: renderBytes(mesh) };
}

for (const detail of [true, false]) {
  const lod = detail ? 'near' : 'far';
  test(`${lod}: all stair variants weld to closed solids and keep clearance at the flight surface`, () => {
    for (let dir = 0; dir < 4; dir++) for (const [length, rise, apron, depth, grounded] of [
      [TILE, LEVEL, .46, .42, true], [TILE, LEVEL, .46, .31, false], [3.57, LEVEL / 2, .32, .30, false],
    ]) {
      const frame = faceFrame(TILE, TILE, (dir + 2) & 3), left = 2.22, right = 5.78;
      const writer = new MeshWriter(detail, true, 1, true);
      stairSolid(writer, frame, left, right, length, 0, rise, dir, apron, depth, grounded);
      const mesh = writer.finish();
      audit(mesh, true);
      assert.equal(mesh.floors.length, 21, 'two planar approaches and one sloped support');
      assert.ok(mesh.boxes.length >= Math.ceil(rise / .213) * 6);
      assert.ok(mesh.ambient.includes(255) && mesh.ambient.some(value => value < 255));
      const land = new Land();
      land.put({ cx: 0, cz: 0, cy: 0, detail: true, geometry: mesh, cells: [] });
      const [dx, dz] = DIRECTIONS[dir];
      const steps = Math.ceil(rise / .213), run = (length - 2 * apron) / steps, stepHeight = rise / steps;
      for (let i = 1; i < 80; i++) {
        const v = length * i / 80, [x, , z] = frame(4, 0, v);
        const frac = Math.min(steps, Math.max(0, (v - apron) / run));
        const foot = land.floor(x, z);
        assert.ok(Math.abs(foot - frac * stepHeight) < 1e-5);
        assert.ok(Math.abs(foot - Math.round(frac) * stepHeight) <= stepHeight / 2 + 1e-5);
        assert.equal(land.clear(x, foot, z), true, 'support leaves room for a standing player');
        const boxUnderside = land.trace(x, z, 0, 0, -depth - .02, foot, 1);
        assert.ok(Number.isFinite(boxUnderside), 'the body stops an approach from below');
        assert.ok(boxUnderside <= foot - .05, 'it is not a floating ledge above the support');
        if (v > .27 && v < length - .27) assert.equal(land.trace(x, z, dx * .02, dz * .02, foot + .014, foot + 1.8), 1);
      }
    }
  });
}

test('vault liners are closed shells even when viewed through a side aperture', () => {
  for (let dir = 0; dir < 4; dir++) {
    const mesh = new MeshWriter(false, false, 1, true);
    barrel(mesh, faceFrame(TILE, TILE, dir), 4, 2.64, 3.5, 1.23, .48, TILE - .48);
    audit(mesh.finish(), true);
  }
});

test('generated packed districts have valid triangles, deterministic streams and bounded detail costs', t => {
  const samples = [['sun-court', 0, 0, 0], ['sun-court', 3, -3, 0], ['sun-court', 0, 0, -37],
    ['sun-court', 24, -23, -72], ['Strata Courts', -12, 0, 0]];
  for (const [seed, cx, cz, cy] of samples) {
    const district = generateDistrict(seed, cx, cz, cy);
    for (const detail of [true, false]) {
      const geometry = buildGeometry(district, { detail, packed: true });
      const stats = audit(geometry);
      assert.deepEqual(geometry, buildGeometry(district, { detail, packed: true }));
      assert.ok(stats.triangles < (detail ? 108000 : 36500));
      assert.ok(stats.bytes < (detail ? 3450000 : 1120000));
      assert.ok(geometry.bounds.every(Number.isFinite));
      for (let i = 0; i < geometry.position.length; i += 3) for (let axis = 0; axis < 3; axis++) {
        const p = geometry.position[i + axis] / POSITION_SCALE, lo = geometry.bounds[axis], hi = geometry.bounds[axis + 3];
        if (p < lo - .00001 || p > hi + .00001) assert.fail(`vertex ${i / 3} is outside render bounds`);
      }
      assert.ok(!Object.hasOwn(geometry, 'tint') && !Object.hasOwn(geometry, 'surface'));
      t.diagnostic(JSON.stringify({ seed, cx, cz, cy, detail, ...stats }));
    }
  }
});
