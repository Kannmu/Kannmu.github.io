import assert from 'node:assert/strict';
import test from 'node:test';
import {
  field,
  trace,
  support,
  depth,
  COLUMN,
  ARCH_Z,
  GROIN,
  DOME,
  POOL,
  SLOPE,
} from '../../../public/games/white-vault/field.mjs';
import { court, world } from '../../../public/games/white-vault/world.mjs';
import { walker, walk } from '../../../public/games/white-vault/walk.mjs';
import { measure, reflections, route, shores } from '../../../public/games/white-vault/acoustic.mjs';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const hall = court(0, 3),
  home = world(hall.x, hall.z);
const pos = (x, y, z) => [hall.x + x, hall.level + y, hall.z + z];

test('rays starting inside cuts hit the soffit, not the box or sky', () => {
  for (const shape of [ARCH_Z, GROIN, DOME]) {
    const f = field(0, 0);
    f.add(-4, 2, -4, 4, 8, 4, shape, 4, 1.4);
    const s = f.finish();
    const hit = trace(s, [2, 3, 2], [0, 1, 0]);
    const rise = Math.sqrt(shape === DOME ? 8 : 12);
    close(hit.t, rise - 1);
    close(hit.n[1], -rise / 4);
    if (shape === DOME) {
      assert.equal(trace(s, [0, 3, 0], [0, 1, 0]), null);
      close(trace(s, [0, 7, 0], [1, 0, 0]).t, 1.4);
    }
  }
});

test('a pier in a pool occludes both kinds of rays, the foot disc stops at its radius', () => {
  const f = field(0, 0);
  f.add(-4, -2, -4, 4, 0, 4);
  f.add(-1, 0, -1, 1, 5, 1, COLUMN, 1);
  f.add(-3, 0, -3, 3, 0.4, 3, POOL);
  const s = f.finish();
  assert.equal(support(s, 1.21, 0, 0), null);
  assert.equal(support(s, 1.23, 0, 0), 0);
  close(depth(s, 2, 0, 0), 0.4);
  close(trace(s, [2, 2, 0], [-1, 0, 0]).t, 1);
  close(trace(s, [2, 2, 0], [0, -1, 0]).t, 1.6);
  close(trace(s, [2, 2, 0], [0, -1, 0], 10, false).t, 2);
  assert.equal(route(s, [2, 2, 0], [0, 0.445, 0]), null);
  assert.equal(route(s, [2, 2, 0], [-2, 2, 0])?.transmission === 1, false);
});

test('the inclined coping presents the same section to a foot and to a ray', () => {
  const f = field(0, 0);
  f.add(-1, -1, -4, 1, 4, 4, SLOPE, 0, -0.5);
  f.add(1, -1, -4, 9, 4, 4, SLOPE, 0.5, 0);
  const s = f.finish();
  for (const [x, z, height, axis, grade] of [
    [0, 2, 1, 2, -0.5],
    [7, 1, 3, 0, 0.5],
  ]) {
    const h = trace(s, [x, 5, z], [0, -1, 0]);
    close(5 - h.t, height);
    close(h.n[axis], -grade / Math.hypot(1, grade));
    close(support(s, x, height, z, 0), height);
    close(support(s, x, height, z), height + 0.11);
  }
  close(trace(s, [0, 1.5, 3], [0, 0, -1]).t, 2);
});

test('recentring changes neither exact intersections nor supporting surfaces', () => {
  const p = pos(0, 1.58, 0),
    other = world(p[0] - 19, p[2] + 22);
  assert.notEqual(home.ox, other.ox);
  for (let k = 0; k < 256; k++) {
    const y = (k + 0.5) / 128 - 1,
      r = Math.sqrt(1 - y * y),
      a = k * 2.399963;
    const ray = [Math.cos(a) * r, y, Math.sin(a) * r];
    const u = trace(home, p, ray),
      v = trace(other, p, ray);
    assert.equal(u?.kind, v?.kind);
    if (u) {
      close(u.t, v.t);
      u.n.forEach((n, j) => close(n, v.n[j]));
    }
  }
  for (let z = -20; z <= 20; z += 0.13) {
    const p = pos(0, 0, z),
      bed = trace(home, pos(0, 1.5, z), [0, -1, 0], 5, false);
    p[1] += 1.5 - bed.t;
    close(support(home, ...p), support(other, ...p));
  }
});

test('actual footfalls cross a bath, street stair and underpass without a camera jump', () => {
  const p = walker(home),
    axes = { run: true, forward: 1, side: 0, turn: 0, tilt: 0 };
  let f = home,
    fields = 0,
    immersed = false;
  for (let i = 0; i < 1300; i++) {
    const before = p.eye;
    const { wet } = walk(p, f, axes, 1 / 55);
    assert(Math.abs(before - p.eye) < 0.09);
    immersed ||= wet > 0.45;
    if (Math.abs(p.z - f.oz) > 14) {
      f = world(p.x, p.z);
      fields++;
    }
  }
  assert(immersed && fields >= 4 && p.z < court(0, 2).z);
});

function stair(z) {
  const [x, y, Z] = pos(0, 4, z);
  return 4 - trace(home, [x, y, Z], [0, -1, 0], 6).t;
}
test('the enclosed street and open water have different echoes and decay', () => {
  function listen(z) {
    const floor = stair(z),
      ear = pos(0, floor + 1.58, z),
      space = measure(home, ear);
    assert(space.high < space.low);
    const echoes = reflections(home, space, ear, pos(0, floor + 0.08, z));
    for (const echo of echoes) {
      echo.image.forEach((v, i) => close(v, ear[i] + 343 * echo.delay * echo.dir[i]));
    }
    return { space, delay: echoes.find((e) => Math.abs(e.dir[0]) > 0.9).delay };
  }
  const inside = listen(29),
    outside = listen(16);
  assert(inside.delay < 0.02 && outside.delay > 0.06);
  assert(outside.space.low > 2 * inside.space.low && outside.space.high > 2 * inside.space.high);
  assert(outside.space.escape > inside.space.escape && outside.space.diffuse > 3 * inside.space.diffuse);
  assert(trace(home, pos(0, stair(29) + 1.58, 29), [0, 1, 0]));
  assert.equal(trace(home, pos(0, 1.58, 0), [0, 1, 0]), null);
});

test('water is direct, filtered around a pier or unreachable', () => {
  const path = (x) => route(home, pos(0, stair(29) + 1.58, 29), pos(x, -0.03, 13));
  const direct = path(0),
    around = path(5);
  assert.equal(direct.transmission, 1);
  assert(around.transmission < 1 && around.transmission > 0 && around.hz < direct.hz);
  assert(around.d > Math.hypot(5, 1.61 + stair(29), 16));
  assert.equal(path(4), null);
});

test('the same audible wave fronts survive a change of field origin', () => {
  const ear = pos(1.3, 1.04, 12.7), next = world(ear[0] + 19, ear[2] + 19);
  const sites = shores(home, ear);
  assert.equal(sites.length, 3);
  const fresh = shores(next, ear);
  for (const [i, site] of sites.entries()) {
    assert.equal(site.id, fresh[i].id);
    close(site.gain, fresh[i].gain);
    assert.equal(trace(home, site.source, [0, -1, 0], 0.06).kind, POOL);
  }
});

test('axial and grazing rays stay on a closed barrel across its joint', () => {
  const f = field(0, 0);
  for (const z of [-4.8, 0]) f.add(-3, 2, z, 3, 6, z + 4.8, ARCH_Z, 3);
  const vault = f.finish();
  for (const z of [-0.000001, 0, 0.000001]) {
    close(trace(vault, [0, 3, z], [0, 1, 0]).t, 2);
    const h = trace(vault, [0, 3, z], [0.8, 0.6, 0]);
    close(Math.hypot(h.t * 0.8, 1 + h.t * 0.6), 3);
    assert(h.n[0] < 0 && h.n[1] < 0);
    assert.equal(trace(vault, [0, 3, z], [0, 0, 1]), null);
  }
});
