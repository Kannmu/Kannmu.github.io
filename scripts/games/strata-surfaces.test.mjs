import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVEL, SLAB_DEPTH, TILE, WIDTH } from '../../docs/games/foldlight/grid.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const cell = (kind, x, y, z, extra = {}) => ({ kind, x, y, z, dir: 0, ports: 0, variant: 0, ...extra });
const epsilon = 1e-5;

// Count strict interior crossings, rather than counting both triangles on a diagonal.
function covering(mesh, axis, sign, height, point) {
  const [u, v] = [0, 1, 2].filter(d => d !== axis);
  let result = 0;
  for (let i = 0; i < mesh.index.length; i += 3) {
    const ids = mesh.index.subarray(i, i + 3), first = ids[0];
    if (mesh.normal[first * 3 + axis] !== sign * 127) continue;
    if (!ids.every(id => Math.abs(mesh.position[id * 3 + axis] - height) < epsilon)) continue;
    const edges = Array.from(ids, (a, j) => {
      const b = ids[(j + 1) % 3], x = mesh.position[a * 3 + u], y = mesh.position[a * 3 + v];
      return (mesh.position[b * 3 + u] - x) * (point[1] - y) - (mesh.position[b * 3 + v] - y) * (point[0] - x);
    });
    if (edges.every(t => t > epsilon) || edges.every(t => t < -epsilon)) result++;
  }
  return result;
}

test('a grade slab has one owner beside an open basement light well in both LODs', () => {
  const cells = [cell('street', 2, 0, 2), cell('gallery', 2, -1, 2, { cap: true }),
    cell('court', 3, -1, 2, { openSky: true })];
  for (const detail of [true, false]) {
    const geometry = make(cells, detail);
    const inside = [3 * TILE - .321, 2 * TILE + .231];
    // Sample past the retaining walls along the sides of the well.
    const well = [3.5 * TILE + .321, 2.5 * TILE + .231];
    assert.equal(covering(geometry, 1, 1, 0, inside), 1);
    assert.equal(covering(geometry, 1, -1, -SLAB_DEPTH, inside), 1);
    assert.equal(covering(geometry, 1, 1, 0, well), 0);
    assert.equal(covering(geometry, 1, -1, -SLAB_DEPTH, well), 0);
  }
});

test('an independently generated buried portal has one visual owner and collision on both sides', () => {
  const cy = -1;
  const left = generateDistrict('sun-court', -1, -1, cy);
  const right = generateDistrict('sun-court', 0, -1, cy);
  const gate = left.gates.find(candidate => candidate.dir === 1);
  assert.ok(gate);
  assert.ok(right.gates.some(other => other.dir === 3 && other.y === gate.y && other.z === gate.z));
  const y = gate.y * LEVEL + 1.617, shoulder = gate.z * TILE + .899, center = (gate.z + .5) * TILE;
  for (const detail of [true, false]) {
    const l = buildGeometry(left, { detail, collision: true }), r = buildGeometry(right, { detail: !detail, collision: true });
    for (const sign of [-1, 1]) {
      assert.equal(covering(l, 0, sign, WIDTH + sign * .26, [y, shoulder]), 1);
      assert.equal(covering(r, 0, sign, sign * .26, [y, shoulder]), 0);
      assert.equal(covering(l, 0, sign, WIDTH + sign * .26, [y, center]), 0);
      assert.equal(covering(r, 0, sign, sign * .26, [y, center]), 0);
    }
    const blockedAt = (mesh, x, z) => {
      for (let i = 0; i < mesh.boxes.length; i += 6) {
        const [x0, y0, z0, x1, y1, z1] = mesh.boxes.subarray(i, i + 6);
        if (x > x0 && x < x1 && y > y0 && y < y1 && z > z0 && z < z1) return true;
      }
      return false;
    };
    assert.equal(blockedAt(l, WIDTH - .13, shoulder), true);
    assert.equal(blockedAt(r, .13, shoulder), true);
    assert.equal(blockedAt(l, WIDTH - .13, center), false);
    assert.equal(blockedAt(r, .13, center), false);
  }
});

const make = (cells, detail) => buildGeometry({ cells, cy: 0, seed: 'surface-ownership', style: 0 }, { detail, collision: true });

for (const detail of [true, false]) {
  const lod = detail ? 'near' : 'far';
  test(`paving owns the roof of a basement (${lod})`, () => {
    const geometry = make([cell('gallery', 1, -1, 1), cell('street', 1, 0, 1)], detail);
    assert.equal(covering(geometry, 1, 1, 0, [8.321, 8.231]), 1);
    assert.equal(covering(geometry, 2, -1, 8, [10.149, -.137]), 1);
    assert.ok(geometry.boxes.length && geometry.floors.length);
  });

  test(`solid and room caps meet the slab rather than covering it (${lod})`, () => {
    for (const kind of ['room', 'solid']) {
      const geometry = make([cell(kind, 1, 0, 1), cell('roof', 1, 1, 1)], detail);
      assert.equal(covering(geometry, 2, -1, 8, [8.609, LEVEL - .267]), 1);
    }
    const geometry = make([cell('street', 1, 0, 1), cell('room', 2, 0, 1)], detail);
    const middle = [-SLAB_DEPTH * .55, 12.421];
    assert.equal(covering(geometry, 0, -1, TILE, middle), 1, 'the exposed edge retains its slab face');
    assert.equal(covering(geometry, 0, 1, 2 * TILE, middle), 0, 'equal depth slabs leave no internal face');
    assert.equal(covering(geometry, 0, -1, 2 * TILE, middle), 0);
    assert.equal(covering(geometry, 0, 1, 2 * TILE, [-SLAB_DEPTH - .05, middle[1]]), 0);
  });

  test(`canal banks form a single corner and keep the opening (${lod})`, () => {
    const geometry = make([cell('canal', 1, 0, 1), cell('canal', 2, 0, 1), cell('canal', 2, 0, 2)], detail);
    assert.equal(covering(geometry, 1, -1, -.85, [8.122, 8.231]), 1);
    assert.equal(covering(geometry, 1, 1, detail ? .242 : .225, [8.122, 8.231]), 1);
    assert.equal(covering(geometry, 1, 1, -.4, [15.901, 12.423]), 1);
    assert.equal(covering(geometry, 1, 1, -.4, [16.101, 12.423]), 1);
    assert.equal(covering(geometry, 0, 1, 16, [-.221, 12.423]), 0);
    assert.equal(covering(geometry, 0, -1, 16, [-.221, 12.423]), 0);
  });

  test(`adjoining rails share one corner post (${lod})`, () => {
    const geometry = make([cell('terrace', 1, 1, 1, { rails: 9 })], detail);
    assert.equal(covering(geometry, 1, 1, LEVEL + .99, [8.192, 8.236]), 1);
    assert.equal(covering(geometry, 1, 1, LEVEL + .99, [8.811, 8.22]), 1);
    if (detail) assert.equal(covering(geometry, 1, 1, LEVEL + 1.069, [8.192, 8.236]), 1);
  });

  test(`court paving uses one continuous level plane (${lod})`, () => {
    const geometry = make([cell('court', 1, 0, 1, { feature: 'fountain' })], detail);
    for (const point of [[8.39, 8.23], [9.133, 11.55], [11.241, 11.21]]) {
      assert.equal(covering(geometry, 1, 1, 0, point), 1);
      assert.equal(covering(geometry, 1, 1, .004, point), 0);
    }
  });
}
