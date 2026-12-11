import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {search, suggestAuto} from '../../../public/tools/livecrop/auto-search.mjs';
import {SIDE} from '../../../public/tools/livecrop/engine.mjs';
import {FULL_QUAD, outputSize, quadHomography, validQuad} from '../../../public/tools/livecrop/quad.mjs';

const viewSide = 16;
const pixels = new Uint8ClampedArray(4 * SIDE ** 2);
for (let y = 0; y < SIDE; y++) {
  for (let x = 0; x < SIDE; x++) {
    pixels.set([Math.round(255 * (x + .5) / SIDE), Math.round(255 * (y + .5) / SIDE), 121, 255], 4 * (y * SIDE + x));
  }
}

function frameScore(target, aspect) {
  const m = quadHomography(target), samples = [];
  for (const y of [0, 5, 10, viewSide - 1]) {
    for (const x of [0, 5, 10, viewSide - 1]) {
      const u = (x + .5) / viewSide, v = (y + .5) / viewSide, z = m[6] * u + m[7] * v + 1;
      samples.push([3 * (y * viewSide + x), 255 * (m[0] * u + m[1] * v + m[2]) / z, 255 * (m[3] * u + m[4] * v + m[5]) / z]);
    }
  }
  return (rgb, ratio) => {
    const error = samples.reduce((sum, [i, r, g]) => sum + (rgb[i] - r) ** 2 + (rgb[i + 1] - g) ** 2, 0);
    return -Math.sqrt(error / (2 * samples.length)) - (aspect ? 30 * Math.abs(Math.log(ratio / aspect)) : 0);
  };
}

const distance = (a, b) => Math.sqrt(a.reduce((sum, n, i) => sum + (n - b[i]) ** 2, 0) / a.length);
const perspective = q => Math.hypot(q[0] + q[4] - q[2] - q[6], q[1] + q[5] - q[3] - q[7]);

function verify(result, w, h) {
  assert.ok(result.choices.length >= 1 && result.choices.length <= 3);
  assert.ok(result.candidates >= result.choices.length && result.candidates <= 390);
  for (const [i, choice] of result.choices.entries()) {
    const {quad, ratio, width, height, score} = choice;
    assert.ok(validQuad(quad));
    assert.ok(Number.isFinite(ratio) && ratio > 0 && Number.isFinite(score));
    assert.deepEqual({width, height}, outputSize(quad, w, h, ratio));
    if (i) assert.ok(score <= result.choices[i - 1].score);
  }
}

test('identity competes with the full search and RGB is rendered/scored once per candidate', () => {
  let seen, calls = 0;
  const rank = frameScore(FULL_QUAD, 4 / 3);
  const result = search(pixels, 1600, 1200, {viewSide, score(rgb, ratio) {
    if (!seen) seen = rgb;
    assert.equal(rgb, seen);
    assert.equal(rgb.length, 3 * viewSide ** 2);
    assert.equal(rgb[2], 121);
    calls++;
    return rank(rgb, ratio);
  }});
  verify(result, 1600, 1200);
  assert.equal(result.candidates, calls);
  assert.ok(calls > 150);
  assert.deepEqual(result.choices[0].quad, FULL_QUAD);
  assert.deepEqual([result.choices[0].width, result.choices[0].height], [1600, 1200]);
});

test('the scorer can favor a translated crop at a common non-native aspect', () => {
  const left = 1 - .7 * 9 / 16;
  const target = [left, .15, 1, .15, 1, .85, left, .85];
  const result = search(pixels, 1600, 900, {viewSide, score:frameScore(target, 1)});
  verify(result, 1600, 900);
  const {quad, ratio} = result.choices[0];
  assert.ok(Math.abs(ratio - 1) < .02);
  assert.ok(distance(quad, target) < .006, quad.toString());
});

test('the scorer can favor a physically rolled frame', () => {
  const target = [.099, .024, .976, .099, .901, .976, .024, .901];
  const result = search(pixels, 1000, 1000, {viewSide, score:frameScore(target, 1)});
  verify(result, 1000, 1000);
  const {quad} = result.choices[0];
  assert.ok(distance(quad, target) < .015, quad.toString());
  assert.ok(quad[3] - quad[1] > .04 && quad[0] - quad[6] > .04, quad.toString());
});

test('four-corner refinement can favor a joint perspective and off-center crop without a seed', () => {
  const target = [.17, .22, .83, .14, .89, .79, .085, .91];
  const result = search(pixels, 1000, 1000, {viewSide, score:frameScore(target)});
  verify(result, 1000, 1000);
  const {quad} = result.choices[0];
  assert.ok(distance(quad, target) < .026, quad.toString());
  assert.ok(perspective(quad) > .09, quad.toString());
  assert.ok(quad[1] - quad[3] > .04, quad.toString());
});

test('a supplied projective proposal is considered but receives no ranking privilege', () => {
  const proposal = [.16, .17, .86, .21, .93, .85, .09, .88];
  assert.ok(perspective(proposal) > .1);
  const options = {viewSide, seeds:[proposal]};
  const accepted = search(pixels, 1000, 1000, {...options, score:frameScore(proposal)});
  assert.deepEqual(accepted.choices[0].quad, proposal);
  const rejected = search(pixels, 1000, 1000, {...options, score:frameScore(FULL_QUAD)});
  assert.deepEqual(rejected.choices[0].quad, FULL_QUAD);
});

test('diversity suppresses tiny variations and geometrically distant copies of the same view', () => {
  const target = [.1, .18, .8, .18, .8, .88, .1, .88], near = target.map(n => n + .001);
  const result = search(pixels, 1000, 1000, {viewSide, score:frameScore(target), seeds:[target, near]});
  assert.deepEqual(result.choices[0].quad, target);
  assert.ok(result.choices.length > 1);
  assert.ok(result.choices.slice(1).every(({quad, ratio}) => distance(quad, target) >= .052 || Math.abs(Math.log(ratio)) >= .11));
  const invisible = new Uint8Array(pixels.length); // RGB must composite onto white before scoring.
  const flat = search(invisible, 1000, 1200, {viewSide, score(rgb, ratio) {
    assert.equal(rgb[0], 255);
    return ratio;
  }});
  assert.equal(flat.choices.length, 1);
});

test('degenerate, skinny and large dimensions remain finite; invalid inputs fail before loading', async () => {
  const options = {viewSide:8, score:(rgb, ratio) => rgb[0] - Math.abs(Math.log(ratio))};
  for (const [w, h] of [[1, 1], [1, 9830], [8147, 1], [4000, 5173], [Number.MAX_SAFE_INTEGER, 1]]) {
    const result = search(pixels, w, h, options);
    verify(result, w, h);
    assert.deepEqual(result, search(pixels, w, h, options));
  }
  for (const w of [0, -1, Infinity, NaN, .25, 2 ** 53]) {
    assert.throws(() => search(pixels, w, 1200, options), /dimensions/);
    await assert.rejects(suggestAuto(pixels, 1200, w), /dimensions/);
  }
  assert.throws(() => search(pixels.subarray(4), 1200, 800, options), /RGBA bytes/);
  assert.throws(() => search(pixels, 1200, 800, {...options, score:() => NaN}), /no finite critic scores/);
  assert.throws(() => search(pixels, 1200, 800, {...options, viewSide:0}), /view size/);
});

test('critic failures reject; retry runs the trained model without requesting old models', async t => {
  const original = globalThis.fetch, requests = [];
  const modelFile = 'auto-model.json', site = new URL('../../../public/tools/livecrop/', import.meta.url);
  const {artifact} = JSON.parse(await readFile(new URL(modelFile, site), 'utf8'));
  let step = 0;
  t.after(() => { globalThis.fetch = original; });
  globalThis.fetch = async url => {
    const name = new URL(url).pathname.split('/').at(-1);
    requests.push(name);
    if (!step || (step === 1 && name === artifact)) return new Response(null, {status:503});
    return new Response(await readFile(new URL(name, site)));
  };
  await assert.rejects(suggestAuto(pixels, 1200, 800), /composition manifest unavailable/i);
  step++;
  await assert.rejects(suggestAuto(pixels, 1200, 800), /composition weights unavailable/i);
  step++;
  const result = await suggestAuto(pixels, 1200, 800);
  verify(result, 1200, 800);
  assert.equal(result.backend, 'cpu');
  assert.deepEqual(result, await suggestAuto(pixels, 1200, 800));
  assert.deepEqual(requests, [modelFile, modelFile, artifact, modelFile, artifact]);
});
