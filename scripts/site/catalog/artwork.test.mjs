import assert from 'node:assert/strict';
import test from 'node:test';
import { directoryIllustration } from '../../../src/lib/catalog-art/index.mjs';
import { bars, columns, sample, sparkline } from '../../../src/lib/catalog-art/svg.mjs';

test('use the section and stable ID; never substitute a generic icon', () => {
  assert.equal(directoryIllustration('tools', 'genplant').preview, 'specimen.webp');
  assert.equal(directoryIllustration('articles', 'genplant').preview, 'seed.webp');
  assert.match(directoryIllustration('gyms', 'wfc-spatial').markup, /<path/);
  assert.throws(() => directoryIllustration('games', 'genplant'), /Missing/);
});

test('sample both ends of a series without changing source order', () => {
  const data = Object.freeze([1, 2, 4, 8, 16]);
  assert.deepEqual(sample(data, 3), [1, 4, 16]);
  assert.deepEqual(sample(data, 1), [1]);
  assert.deepEqual(sample([], 3), []);
  assert.throws(() => sample(data, 0), RangeError);
});

test('charts distinguish missing data from zero and keep a single accent', () => {
  assert.match(sparkline([0, 0], 30, 71, 100, 47), /M30,71L130,71/);
  assert.match(sparkline([-2, 2], 30, 71, 100, 47), /M30,71L130,24/);
  assert.equal(columns([2, 2, 0]).match(/__accent/g).length, 1);
  assert.doesNotMatch(columns([0, 0]), /NaN|Infinity/);
  for (const data of [[], [null, 2], [Infinity, 4]]) {
    assert.throws(() => sparkline(data, 30, 71, 100, 47), RangeError);
    assert.throws(() => columns(data), RangeError);
  }
  assert.throws(() => sparkline([4], 30, 71, 100, 47), RangeError);
  assert.match(bars([50], { percent: true }), /width="46"/);
  assert.match(bars([50]), /width="90"/);
  assert.throws(() => bars([101], { percent: true }), RangeError);
  assert.throws(() => columns(Array(50).fill(1)), RangeError);
});
