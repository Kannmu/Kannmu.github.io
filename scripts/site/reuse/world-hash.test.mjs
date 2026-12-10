import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { FNV32_OFFSET, fnv32Step, hashSeedCodePoints, mixUint32 } from '../../../public/games/shared/world-hash.mjs';
import { hash, seedNumber, waves } from '../../../public/games/infinite-castle/sdf-lattice.js';
import { solveChunk } from '../../../public/games/infinite-castle/sdf-world.js';
import { at, seedWord } from '../../../public/games/strata-courts/world-native-hash.js';
import { generate } from '../../../public/games/strata-courts/district-native-job.js';

// Golden outputs from both games before sharing the primitives. Do not derive
// these vectors from an alternate implementation of the same algorithm.
test('seed hashing keeps code points, game defaults and distinct normalization forms', () => {
  for (const [seed, castle, strata] of [
    ['', 2166136261, 1947474976], ['lantern-court', 1553059065, 2517530123],
    ['天空・庭院', 3175820616, 2402073872], ['court-🪐-水', 1807340908, 72413098],
    ['é', 1812687940, 698179844], ['e\u0301', 2484688179, 1297668565],
  ]) {
    assert.equal(hashSeedCodePoints(seed), castle);
    assert.equal(seedNumber(seed), castle);
    assert.equal(mixUint32(castle), strata);
    assert.equal(seedWord(seed), strata);
  }
  assert.throws(() => seedNumber(0), TypeError);
  for (const seed of [undefined, null, 0]) assert.equal(seedWord(seed), 1684187033);
  assert.equal(seedWord(false), 3226283493);
});

test('one FNV byte step preserves signed 32-bit intermediates', () => {
  const empty = FNV32_OFFSET;
  assert.equal(fnv32Step(empty, 0x61), -468965076); // 0xe40c292c interpreted as signed
  const abc = [0x61, 0x62, 0x63].reduce(fnv32Step, empty);
  assert.equal(abc, 0x1a47e90b);
  assert.equal(fnv32Step(empty, 0xff), 0x7a0b824e | 0);
  assert.equal(fnv32Step(empty, 0), 0x050c5d1f);
});

test('Castle truncates coordinates as its shader does; Strata retains the signed high word', () => {
  const seed = 0xdeadbeef;
  const xs = [0, 2 ** 32, -(2 ** 32)];
  assert.deepEqual(xs.map(x => hash(x, 0, 0, seed)), [0xe628c683, 0xe628c683, 0xe628c683]);
  assert.deepEqual(xs.map(x => at(seed, x, 0, 0, 5)), [0x36f7acbd, 0x44e77794, 0x0d0df3e0]);
});

function digestTiles(words) {
  const bytes = Buffer.alloc(words.byteLength);
  for (let i = 0; i < words.length; i++) bytes.writeUIntLE(words[i], i * words.BYTES_PER_ELEMENT, words.BYTES_PER_ELEMENT);
  return createHash('sha256').update(bytes).digest('hex');
}

test('fixed ASCII and Unicode seeds preserve the published packed game worlds', () => {
  for (const [seed, x, y, z, castle, strata] of [
    ['lantern-court', 0, 0, 0, '5b9541133c47477a43903d42a136951b49d2c49af865f27abed3b025e8800420', '1d46a039d11351995a49aec0e4ab11a056eec8e2e4f41732ce128f4fedbd3984'],
    ['天空・庭院', 1, -1, 2, 'dbc5624ea6bea1795adb5e652e77275b90366a698ab1285f29b18f86af3db23c', '58bb0c6303fa57692144a50c2cf080d8720438b55b973932fd3cc42f8e92c6e7'],
    ['court-🪐-水', 1, -1, 2, 'aa54c70c2f75bea7057877fc971fa4b9b74a31febb74f241cf4f836bdf78c98d', 'c8eba87b4c7e4bbaa84e5dc6c69861f395ac159de47973b255784f4a6f36a869'],
  ]) {
    const word = seedNumber(seed);
    const chunk = solveChunk(word, waves(word), x, y, z);
    assert.equal(digestTiles(chunk), castle, seed);
    const district = generate({ seed, cx: x, cy: y, cz: z, home: false, detail: true });
    assert.equal(digestTiles(district.tiles), strata, seed);
  }
});
