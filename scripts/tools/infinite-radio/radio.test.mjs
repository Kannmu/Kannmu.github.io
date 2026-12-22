import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { sha256Hex } from '../../../public/tools/shared/sha256.mjs';
import { loadOnnxWasm, verifiedBytes, wasmBytes } from '../../../public/tools/shared/onnx-wasm.mjs';
import { model, createStream, notes, sample } from '../../../public/tools/infinite-radio/stream.mjs';
import { hashSeedCodePoints, mixUint32 } from '../../../public/games/shared/world-hash.mjs';
import { sampleFor } from '../../../public/tools/infinite-radio/audio.mjs';
import instruments from '../../../public/tools/infinite-radio/instruments.mjs';
import samples from '../../../public/tools/infinite-radio/samples.mjs';
import { keyFor } from '../../../public/tools/infinite-radio/waterfall.mjs';
import miniatures from '../../../public/tools/infinite-radio/miniatures.mjs';

const assets = new URL('../../../public/tools/infinite-radio/assets/', import.meta.url);
const parts = model.parts.map(({ file, bytes }) => ({ url: new URL(file, assets), bytes }));

test('only current content-addressed shards ship; wrong length, order and corruption fail before inference', async t => {
  assert.deepEqual((await readdir(assets)).sort(), model.parts.map(p => p.file).sort());
  for (const [i, { url, bytes }] of parts.entries()) {
    const binary = await readFile(url);
    assert.equal(binary.length, bytes);
    assert.ok(bytes <= 25 * 1024**2);
    assert.equal(model.parts[i].file, `jazz-${i}-${(await sha256Hex(binary)).slice(0, 8)}.bin`);
  }
  const small = [{ url: 'ab', bytes: 2 }, { url: 'cd', bytes: 2 }];
  const meta = { bytes: 4, sha256: await sha256Hex(new TextEncoder().encode('abcd')) };
  t.mock.method(globalThis, 'fetch', async url => new Response(url));
  for (const bad of ['c', 'cde', 'ce']) {
    await assert.rejects(verifiedBytes([small[0], { url: bad, bytes: 2 }], meta, 'test'), /length|fingerprint/);
  }
  await assert.rejects(verifiedBytes(small.toReversed(), meta, 'test'), /fingerprint/);
  await assert.rejects(verifiedBytes(small.slice(1), meta, 'test'), /parts/);
});

test('all seven waterfall lanes map MIDI notes to fixed keys or drum surfaces', () => {
  assert.equal(miniatures.length, instruments.length);
  assert.deepEqual([36, 38, 41, 45, 48, 44, 49, 51].map(p => keyFor(0, p)), [0,1,2,3,4,5,6,7]);
  const firstPitch = [null, 24, 52, 52, 53, 41, 53];
  for (const [voice, width] of [8, 24, 25, 25, 24, 24, 24].entries()) {
    for (let pitch = 0; pitch < 128; pitch++) {
      const key = keyFor(voice, pitch);
      assert.ok(key >= 0 && key < width);
      if (voice) assert.equal((firstPitch[voice]+key) % 12, pitch % 12);
    }
  }
});

test('export defaults use nucleus sampling, not a relative probability cutoff', () => {
  const logits = [0, Math.log(.015), Math.log(.01), -10000];
  assert.equal(sample(logits, undefined, undefined, () => .999), 1);
  assert.equal(sample(logits, undefined, undefined, () => .999, 1), 2);
});

test('packaged WASM graph streams past the KV window; fresh sessions replay the same seed', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.credentials, 'omit');
    return new Response(await readFile(url));
  });
  let progress = 0;
  const options = { onBytes: delta => progress += delta };
  const [ort, graph] = await Promise.all([loadOnnxWasm(options), verifiedBytes(parts, model, 'JAZZ', options)]);
  assert.equal(progress, wasmBytes + model.bytes);
  assert.equal(ort.env.wasm.numThreads, 1);
  const velocities = new Set(Array.from({ length: 24 }, (_, v) => Math.floor((2*v+1)*128/48)));
  const holds = new Set(Array.from({ length: 48 }, (_, k) =>
    k < 7 ? k+1 : Math.round(8 * 1500 ** ((k-7)/40))));
  async function generate(seed, count) {
    const session = await createStream(ort, graph);
    assert.equal(session.bytes, 6 * 2 * 2 * 1365 * 64 * 4);
    delete ort.env.wasm.wasmBinary;
    const events = [];
    let word = hashSeedCodePoints(seed), steps = 0;
    const random = () => {
      steps++;
      return mixUint32(word = (word + 0x9e3779b9) >>> 0) / 4294967296;
    };
    let tick = 0, tone = -1;
    try {
      for await (const event of notes(session, undefined, undefined, random)) {
        const { seconds, voice, pitch, velocity, duration } = event;
        const next = Math.round(seconds*200), key = voice*128 + pitch;
        assert.equal(seconds, next*.005);
        if (!events.length) assert.equal(seconds, 0);
        assert.ok(next === tick ? key > tone : next > tick && next-tick <= 1600);
        assert.ok(Number.isInteger(voice) && instruments[voice]);
        assert.ok(Number.isInteger(pitch) && pitch >= 0 && pitch < 128);
        assert.ok(velocities.has(velocity));
        assert.ok(holds.has(Math.round(duration*200)));
        assert.ok(sampleFor(event).rate > 0);
        tick = next;
        tone = key;
        events.push(event);
        if (events.length === count) break;
      }
    } finally { await session.close(); }
    if (count >= 684) assert.ok(steps > 1365 && tick > 0);
    return events;
  }
  const seed = '今夜 🎷 01';
  const stream = await generate(seed, 684);
  assert.deepEqual(await generate(seed, 48), stream.slice(0, 48));
  assert.notDeepEqual(await generate('月光', 48), stream.slice(0, 48));
});

test('one stage registration per voice and contiguous sample reel with silent guards', () => {
  assert.deepEqual(instruments.map(p => p.name), ['drums', 'bass', 'guitar', 'piano', 'electric', 'cello', 'sax']);
  assert.equal(Object.keys(instruments[3].keys).length, 88);
  assert.equal(Object.keys(instruments[4].keys).length, 73);
  assert.equal(Object.keys(instruments[0].heads).length, 8);
  assert.deepEqual([1, 2, 5].map(i => instruments[i].lines.length), [4, 6, 4]);
  let end = 0;
  for (const [voice, layer] of samples.entries()) {
    for (const [pitch, offset, length] of layer) {
      assert.ok(Math.abs(offset - end) < .001);
      assert.deepEqual(sampleFor({ voice, pitch }), { offset, length, rate: 1 });
      end = offset + length + .04;
    }
  }
  assert.equal(sampleFor({ voice: 0, pitch: 36 }).rate, 1);
  assert.equal(sampleFor({ voice: 3, pitch: 61 }).rate, 2**(1/12));
});
