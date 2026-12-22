import test from 'node:test';
import assert from 'node:assert/strict';
import { radiosity } from '../../../public/games/shared/quad-radiosity.mjs';

const dark = [0, 0, 0];
const lit = [1, 1, 1];
const options = { sky: dark, sun: dark, direction: [0, 1, 0], pitch: .5, rays: 48 };
const panel = (y, sign, albedo = dark, emission) => ({
  v: [[-1,y,-1], [1,y,-1], [1,y,1], [-1,y,1]], n: [0, sign, 0], albedo, emission,
});

test('flat receiver sees the sky; direct sun is reserved for the renderer', () => {
  const sky = [.25, .5, 1];
  const { grids, rgb } = radiosity([panel(0, 1)], { ...options, sky, sun: lit });
  assert.deepEqual(grids, [{ start: 0, width: 4, height: 4 }]);
  assert.deepEqual([...rgb], Array(16).fill(sky).flat());
  assert.deepEqual([...radiosity([panel(0, -1)], { ...options, sky }).rgb], Array(48).fill(0));
});

test('reciprocal finite surfaces exchange light, with colour bleed only after reflection', () => {
  const lamp = panel(1, -1, dark, lit);
  const floor = panel(0, 1, [1, .5, 0]);
  const solve = (bounces, ...extra) => radiosity([floor, lamp, ...extra], { ...options, bounces }).rgb;
  const first = solve(1);
  assert.ok(first[0] > 0 && first[0] < 1);
  assert.ok(first.slice(48).every(v => v === 0));
  const second = solve(2);
  assert.ok(second[48] > 0);
  assert.equal(second[49], second[48] / 2);
  assert.equal(second[50], 0);
  assert.ok(solve(4, panel(.5, 1)).slice(0, 48).every(v => v === 0));
});

test('solar energy bounces from a partially lit floor into a shaded soffit', () => {
  const opts = { ...options, sun: [2, 1, 0], direction: [1, 1, 0] };
  const geometry = [panel(0, 1, lit), panel(1, -1)];
  const { rgb } = radiosity(geometry, opts);
  assert.ok(rgb.slice(0, 48).every(v => v === 0));
  assert.ok(rgb[48] > 0 && rgb[48] === 2 * rgb[49] && rgb[50] === 0);
  assert.deepEqual(radiosity(geometry, opts).rgb, rgb);
});

test('directly sampled small sources illuminate their receiver and its neighbours', () => {
  const floor = panel(0, 1, lit), lid = panel(1, -1);
  const irradiance = (q,u,v) => q === floor ? [u, 0, v] : dark;
  const { rgb } = radiosity([floor,lid], { ...options, irradiance, bounces: 1 });
  assert.deepEqual([...rgb.slice(0,6)], [.125,0,.125,.375,0,.125]);
  assert.ok(rgb[48] > 0 && rgb[49] === 0 && rgb[50] > 0);
});
