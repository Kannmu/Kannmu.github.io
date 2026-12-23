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
