import assert from 'node:assert/strict';
import test from 'node:test';
import { audioClipCache } from '../../../public/tools/shared/audio-clip-cache.mjs';

test('packed clips share decoding, retain recent PCM by byte cost and retry failures', async () => {
  const bytes = Uint8Array.of(1, 2, 3, 4);
  let jobs = 0;
  const decode = audioClipCache({
    async decodeAudioData(data) {
      jobs++;
      const [id] = new Uint8Array(data.transfer());
      if (id === 4) throw Error('bad clip');
      return { id, numberOfChannels: 2, length: 10 };
    },
  }, bytes, 160);
  const [a, b] = await Promise.all([decode(0, 1), decode(0, 1)]);
  assert.equal(a, b);
  assert.equal(jobs, 1);
  const second = await decode(1, 1);
  assert.equal(await decode(0, 1), a);
  assert.equal((await decode(2, 1)).id, 3);
  assert.equal(await decode(0, 1), a);
  assert.notEqual(await decode(1, 1), second);
  await assert.rejects(decode(3, 1), /bad clip/);
  await assert.rejects(decode(3, 1), /bad clip/);
  await assert.rejects(decode(2, 3), RangeError);
  assert.equal(jobs, 6);
  assert.equal(bytes.length, 4);
});

test('async readers share the range request, preserve its storage and retry short reads', async () => {
  let reads = 0;
  const bytes = Uint8Array.of(9, 8, 7, 6);
  const decode = audioClipCache({
    async decodeAudioData(data) {
      assert.deepEqual([...new Uint8Array(data.transfer())], [8, 7]);
      return { numberOfChannels: 1, length: 10 };
    },
  }, {
    length: bytes.length,
    async read(start, length) {
      reads++;
      return bytes.subarray(start, start + length - Number(reads === 1));
    },
  }, 80);
  await assert.rejects(decode(1, 2), RangeError);
  const [a, b] = await Promise.all([decode(1, 2), decode(1, 2)]);
  assert.equal(a, b);
  assert.equal(await decode(1, 2), a);
  await assert.rejects(decode(3, 2), RangeError);
  assert.equal(reads, 2);
  assert.equal(bytes.length, 4);
});
