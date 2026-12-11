import assert from 'node:assert/strict';
import {test} from 'node:test';
import {FULL_QUAD, outputSize, quadHomography, validQuad} from '../../../public/tools/livecrop/quad.mjs';
import {warpQuad} from '../../../public/tools/livecrop/quad-warp.mjs';

const corners = [[0, 0], [1, 0], [1, 1], [0, 1]];
const rotated = [0, 1, 0, 0, 1, 0, 1, 1];
const project = (m, [u, v]) => {
  const d = m[6] * u + m[7] * v + m[8];
  return [(m[0] * u + m[1] * v + m[2]) / d, (m[3] * u + m[4] * v + m[5]) / d];
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-11, `${a} != ${b}`);

test('rejects non-finite, out-of-bounds, crossed, concave and degenerate quads', () => {
  for (const q of [null, [], [0, 0, 1, 0, 1, 1, 0, NaN], [0, 0, 1, 0, 1, 1, 0, Infinity],
    [0, 0, 1, 0, 1, 1, 0, 1.01], [-0.01, 0, 1, 0, 1, 1, 0, 1], [0, 0, 1, 1, 1, 0, 0, 1],
    [0, 0, 0.9, 0, 0.3, 0.1, 0, 1], [0, 0, 1, 0, 0.5, 0, 0, 1], [0, 0, 1, 0, 1, 1, 1, 1],
    [0, 0, 0, 1, 1, 1, 1, 0], [0, 0, 1, 0, 1, 1e-11, 0, 1e-11]]) {
    assert.equal(validQuad(q), false);
    assert.throws(() => quadHomography(q), /quad/);
  }
});

test('inverse homography maps corners, rotations, and projective diagonals', () => {
  assert.deepEqual(quadHomography(FULL_QUAD).map(n => n || 0), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const projective = [0.11, 0.22, 0.98, 0.05, 0.77, 0.89, 0, 0.94];
  for (const q of [FULL_QUAD, rotated, new Float64Array(projective)]) {
    assert.ok(validQuad(q));
    const h = quadHomography(q);
    for (let i = 0; i < 4; i++) project(h, corners[i]).forEach((n, j) => near(n, q[2 * i + j]));
    const [x, y] = project(h, [0.5, 0.5]);
    const pointOnLine = (i, j) => (x - q[i]) * (q[j + 1] - q[i + 1]) - (y - q[i + 1]) * (q[j] - q[i]);
    near(pointOnLine(0, 4), 0);
    near(pointOnLine(2, 6), 0);
  }
});

test('output size preserves native dimensions when possible and respects ratio/limits', () => {
  assert.deepEqual(outputSize(FULL_QUAD, 6000, 4000), {width: 6000, height: 4000});
  assert.deepEqual(outputSize(rotated, 6000, 4000), {width: 4000, height: 6000});
  assert.deepEqual(outputSize(rotated, 6000, 4000, 16 / 9), {width: 4000, height: 2250});
  assert.deepEqual(outputSize(FULL_QUAD, 200, 100, 1), {width: 100, height: 100});
  assert.deepEqual(outputSize([.1, .2, .8, .2, .8, .9, .1, .9], 1000, 1000), {width: 700, height: 700});
  assert.deepEqual(outputSize(FULL_QUAD, 1, 1, Number.MIN_VALUE), {width: 1, height: 1});
  const tall = outputSize(FULL_QUAD, 10000, 30000, 1 / 3);
  assert.ok(tall.width <= 16384 && tall.height <= 16384 && tall.width * tall.height <= 50_000_000);
  assert.ok(Math.abs(tall.width - tall.height / 3) <= 0.5);
  assert.throws(() => outputSize(FULL_QUAD, 1, 1, -1), /ratio/);
  assert.throws(() => outputSize(FULL_QUAD, 0, 1), /size/);
});

test('warp validates input before allocation or GPU initialization', async () => {
  await assert.rejects(warpQuad({}, FULL_QUAD, 0, 1), /size/);
  await assert.rejects(warpQuad({}, FULL_QUAD, 10000, 10000), /size/);
  await assert.rejects(warpQuad({}, [], 1, 1), /quad/);
  await assert.rejects(warpQuad({}, FULL_QUAD, 1, 1), /source/);
});
