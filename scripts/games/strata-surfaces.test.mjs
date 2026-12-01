import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, WIDTH } from '../../docs/games/foldlight/grid.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { PAVING, STONE, WATER } from '../../docs/games/foldlight/kit-architecture.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const cell = (kind, x, y, z, extra = {}) => ({ kind, x, y, z, dir: 0, ports: 0, variant: 0, ...extra });
const epsilon = 1e-5;

// Count strict interior crossings, rather than counting both triangles on a diagonal.
function covering(mesh, axis, sign, height, point, surface) {
  const [u, v] = [0, 1, 2].filter(d => d !== axis);
  const result = [];
  for (let i = 0; i < mesh.index.length; i += 3) {
    const ids = mesh.index.subarray(i, i + 3), first = ids[0];
    if (mesh.normal[first * 3 + axis] !== sign * 127 || (surface != null && mesh.surface[first] !== surface)) continue;
    if (!ids.every(id => Math.abs(mesh.position[id * 3 + axis] - height) < epsilon)) continue;
    const edges = Array.from(ids, (a, j) => {
      const b = ids[(j + 1) % 3], x = mesh.position[a * 3 + u], y = mesh.position[a * 3 + v];
      return (mesh.position[b * 3 + u] - x) * (point[1] - y) - (mesh.position[b * 3 + v] - y) * (point[0] - x);
    });
    if (edges.every(t => t > epsilon) || edges.every(t => t < -epsilon)) result.push(mesh.surface[first]);
  }
  return result;
}

test('the original sun-court basement seam has one owner in both detail levels', () => {
  const district = generateDistrict('sun-court', 0, 0);
  for (const detail of [true, false]) {
    const geometry = buildGeometry(district, { detail, collision: true });
    assert.deepEqual(covering(geometry, 1, 1, 0, [24.321, 16.231]), [PAVING]);
  }
});

test('closed facade ornament does not overlap its independently generated neighbor', () => {
  const left = generateDistrict('sun-court', 3, -3);
  const right = generateDistrict('sun-court', 4, -3);
  for (const detail of [true, false]) {
    const l = buildGeometry(left, {detail}), r = buildGeometry(right, {detail});
    // Both meshes used to cover this point with upward-facing stone trim.
    const here = covering(l, 1, 1, 3.91, [WIDTH + .021, 2.812], STONE);
    const there = covering(r, 1, 1, 3.91, [.021, 2.812], STONE);
    assert.ok(here.length + there.length <= 1);
    assert.deepEqual(here, []);
  }
});

const make = (cells, detail) => buildGeometry({ cells, cy: 0, seed: 'surface-ownership', style: 0 }, { detail, collision: true });

for (const detail of [true, false]) {
  const lod = detail ? 'near' : 'far';
  test(`paving owns the roof of a basement (${lod})`, () => {
    const geometry = make([cell('gallery', 1, -1, 1), cell('street', 1, 0, 1)], detail);
    assert.deepEqual(covering(geometry, 1, 1, 0, [8.321, 8.231]), [PAVING]);
    assert.deepEqual(covering(geometry, 2, -1, 8, [10.149, -.137]), [STONE]);
    assert.ok(geometry.boxes.length && geometry.floors.length);
  });

  test(`solid and room caps meet the slab rather than covering it (${lod})`, () => {
    for (const kind of ['room', 'solid']) {
      const geometry = make([cell(kind, 1, 0, 1), cell('roof', 1, 1, 1)], detail);
      assert.deepEqual(covering(geometry, 2, -1, 8, [8.609, LEVEL - .267]), [STONE]);
    }
    const geometry = make([cell('street', 1, 0, 1), cell('room', 2, 0, 1)], detail);
    assert.deepEqual(covering(geometry, 0, 1, 16, [-.629, 12.421]), [STONE]);
    assert.deepEqual(covering(geometry, 0, 1, 16, [-.329, 12.421]), []);
    assert.deepEqual(covering(geometry, 0, -1, 16, [-.329, 12.421]), []);
  });

  test(`canal banks form a single corner and keep the opening (${lod})`, () => {
    const geometry = make([cell('canal', 1, 0, 1), cell('canal', 2, 0, 1), cell('canal', 2, 0, 2)], detail);
    assert.deepEqual(covering(geometry, 1, -1, -.85, [8.122, 8.231]), [STONE]);
    assert.deepEqual(covering(geometry, 1, 1, detail ? .242 : .225, [8.122, 8.231]), [STONE]);
    assert.deepEqual(covering(geometry, 1, 1, -.4, [15.901, 12.423]), [WATER]);
    assert.deepEqual(covering(geometry, 1, 1, -.4, [16.101, 12.423]), [WATER]);
    assert.deepEqual(covering(geometry, 0, 1, 16, [-.221, 12.423]), []);
    assert.deepEqual(covering(geometry, 0, -1, 16, [-.221, 12.423]), []);
  });

  test(`adjoining rails share one corner post (${lod})`, () => {
    const geometry = make([cell('terrace', 1, 1, 1, { rails: 9 })], detail);
    assert.deepEqual(covering(geometry, 1, 1, LEVEL + .99, [8.192, 8.236]), [STONE]);
    assert.deepEqual(covering(geometry, 1, 1, LEVEL + .99, [8.811, 8.22]), [STONE]);
    if (detail) assert.deepEqual(covering(geometry, 1, 1, LEVEL + 1.069, [8.192, 8.236]), [STONE]);
  });

  test(`fountain inlay tiles its grade without a decal (${lod})`, () => {
    const geometry = make([cell('court', 1, 0, 1, { feature: 'fountain' })], detail);
    for (const point of [[8.39, 8.23], [9.133, 11.55], [11.241, 11.21]]) {
      assert.deepEqual(covering(geometry, 1, 1, 0, point, PAVING), [PAVING]);
      assert.deepEqual(covering(geometry, 1, 1, .004, point, PAVING), []);
    }
  });
}
