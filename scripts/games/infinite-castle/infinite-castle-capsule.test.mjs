import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HANDRAIL } from '../../../public/games/infinite-castle/sdf-joinery.js';
import { DIFFERENCE, solidDistance } from '../../../public/games/infinite-castle/sdf-kernel.js';
import { solidAxisDistance } from '../../../public/games/infinite-castle/sdf-capsule.js';
import { clearance, Traveller } from '../../../public/games/infinite-castle/sdf-traveller.js';
import { seedNumber, waves } from '../../../public/games/infinite-castle/sdf-lattice.js';
import { solveChunk } from '../../../public/games/infinite-castle/sdf-world.js';

const RADIUS = .245, LIMIT = .365, LENGTH = 1.48;
const box = ([x, y, z], [hx, hy, hz], code = 0) =>
  [x, y, z, code, 1, 0, 0, hx, 0, 1, 0, hy, 0, 0, 1, hz, 1, 0, 0, 0];
const sampled = (parts, axis, p, a, b, intervals = 8) => {
  let best = LIMIT;
  for (let i = 0; i <= intervals; i++) {
    p[axis] = a + (b - a) * i / intervals;
    best = Math.min(best, solidDistance(parts, 0, ...p));
  }
  return best;
};

test('a continuous capsule hits thin stock missed by the old nine sphere positions', () => {
  const upright = box([.235, .0925, 0], [.001, .0005, .02]);
  const rotated = box([.0925, .235, 0], [.0005, .001, .02]);
  [upright, rotated].forEach((a, i) => {
    const axis = 1 - i;
    assert.ok(sampled([a], axis, [0, 0, 0], 0, LENGTH) > RADIUS);
    assert.ok(Math.abs(solidAxisDistance([a], 0, [0, 0, 0], axis, 0, LENGTH, LIMIT) - .234) < 1e-10);
  });
});

test('a cutter can leave a hidden thin sliver or fully clear the axis', () => {
  const parts = [box([.235, .0925, 0], [.001, .07, .02], 2 << 8),
    box([.235, -.03, 0], [.01, .122, .03], DIFFERENCE),
    box([.235, .21, 0], [.01, .117, .03], DIFFERENCE)];
  assert.ok(solidDistance(parts, 0, .235, .09, 0) > 0);
  assert.ok(solidDistance(parts, 0, .235, .0925, 0) < 0);
  assert.ok(solidAxisDistance(parts, 0, [0, 0, 0], 1, 0, LENGTH, LIMIT) < RADIUS);
  const hollow = [box([0, .5, 0], [.5, .5, .5], 1 << 8), box([0, .5, 0], [.4, .9, .4], DIFFERENCE)];
  assert.equal(solidAxisDistance(hollow, 0, [0, 0, 0], 1, 0, 1, LIMIT), LIMIT);
});

test('an upright capsule keeps the true gap beyond a sloping handrail end', () => {
  const rail = box([-.12, .95, 0], [.045, 1.555, 2.25], HANDRAIL);
  rail[18] = 2 / 3; rail[19] = .055;
  assert.ok(Math.abs(solidAxisDistance([rail], 0, [-.46, 0, 2.55], 1, 1.917, 3.397, LIMIT) - .30) < 1e-10);
  const reference = sampled([rail], 1, [-.12, 0, 2.07], 1.917, 2.9, 4000);
  assert.ok(Math.abs(solidAxisDistance([rail], 0, [-.12, 0, 2.07], 1, 1.917, 2.9, LIMIT) - reference) < .00025);
});

// Optional CPU-only timing on generated Castle pages at railing, floor, and
// stair-height poses. Page generation happens before the measured loops.
test('capsule and old sampled body CPU timing', { skip: process.env.CASTLE_CAPSULE_BENCH !== '1' }, t => {
  const seed = seedNumber('Castle'), field = waves(seed), cache = new Map();
  const pages = { word(x, y, z) {
    const cx = x >> 3, cy = y >> 3, cz = z >> 3, key = `${cx},${cy},${cz}`;
    if (!cache.has(key)) cache.set(key, solveChunk(seed, field, cx, cy, cz));
    return cache.get(key)[(x & 7) + 8 * (y & 7) + 64 * (z & 7)];
  } };
  const poses = [[-33, 93.147, 9], [-8.85, 87.05, 35.45]].flatMap(([x,y,z]) =>
    Array.from({ length: 192 }, (_, i) => [x + (i % 16 - 8) * .17, y + ((i % 5) - 2) * .085, z + (Math.floor(i / 16) - 6) * .16]));
  const player = new Traveller(pages, { x: 0, y: 0, z: 0 });
  const old = p => {
    const q = [...p];
    let best = .12;
    for (let i = 0; i <= 8; i++) {
      q[1] = p[1] + .08 - LENGTH * i / 8;
      best = Math.min(best, clearance(pages, q, RADIUS + best) - RADIUS);
    }
    return best;
  };
  const current = p => player.body(p);
  let checksum = 0;
  const round = (f, n) => {
    const start = performance.now();
    for (let i = 0; i < n; i++) for (const p of poses) checksum += f(p);
    return (performance.now() - start) * 1000 / (n * poses.length);
  };
  round(old, 4); round(current, 4);
  const rounds = Array.from({ length: 5 }, (_, i) => i % 2 ?
    { current: round(current, 20), old: round(old, 20) } : { old: round(old, 20), current: round(current, 20) });
  const median = k => rounds.map(r => r[k]).sort((a,b) => a-b)[2];
  const strip = [box([.235, .0925, 0], [.001, .0005, .02])], origin = [0, 0, 0];
  const timeStrip = (f, n) => {
    const start = performance.now();
    for (let i = 0; i < n; i++) checksum += f();
    return (performance.now() - start) * 1000 / n;
  };
  const oldStrip = () => sampled(strip, 1, origin, 0, LENGTH);
  const newStrip = () => solidAxisDistance(strip, 0, origin, 1, 0, LENGTH, LIMIT);
  timeStrip(oldStrip, 1000); timeStrip(newStrip, 1000);
  const thinStock = { old: timeStrip(oldStrip, 25000), capsule: timeStrip(newStrip, 25000) };
  t.diagnostic(JSON.stringify({ cachedPages: cache.size, poses: poses.length, unit: 'microseconds per body query',
    old: median('old'), capsule: median('current'), thinStock, rounds, checksum }));
});
