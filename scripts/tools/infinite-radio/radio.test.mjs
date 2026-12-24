import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { sha256Hex } from '../../../public/tools/shared/sha256.mjs';
import { verifiedBytes } from '../../../public/tools/shared/verified-bytes.mjs';
import jazz from '../../../public/tools/infinite-jazz/model.mjs';
import * as decoder from '../../../public/tools/infinite-jazz/stream.mjs';
import model from '../../../public/tools/infinite-radio/model.mjs';
import { unpack, engine, createStream } from '../../../public/tools/infinite-radio/stream.mjs';
import { sampleFor } from '../../../public/tools/infinite-radio/audio.mjs';
import instruments from '../../../public/tools/infinite-radio/instruments.mjs';
import samples, { bank } from '../../../public/tools/infinite-radio/samples.mjs';
import { keyFor } from '../../../public/tools/infinite-radio/waterfall.mjs';
import miniatures from '../../../public/tools/infinite-radio/miniatures.mjs';

const assets = new URL('../../../public/tools/infinite-radio/assets/', import.meta.url);

test('only the current Continuo model and kernel ship, with verified content addresses', async () => {
  assert.deepEqual((await readdir(assets)).sort(), [model.file, model.wasm.file].sort());
  for (const [meta, extension] of [[model, 'bin'], [model.wasm, 'wasm']]) {
    const data = await readFile(new URL(meta.file, assets));
    assert.equal(data.length, meta.bytes);
    assert.ok(meta.bytes < 25 * 1024**2);
    assert.equal(await sha256Hex(data), meta.sha256);
    assert.equal(meta.file, 'continuo-' + meta.sha256.slice(0,8) + '.' + extension);
  }
  assert.equal(bank.sha256, model.studio);
});

test('Jazz uses the same bank, replays its seed and skips cello without renumbering sax', async () => {
  const dir = new URL('../../infinite-jazz/assets/', assets);
  assert.deepEqual((await readdir(dir)).sort(), [jazz.file, jazz.wasm.file].sort());
  async function load(meta) {
    const bytes = await readFile(new URL(meta.file, dir));
    assert.equal(bytes.length, meta.bytes);
    assert.equal(await sha256Hex(bytes), meta.sha256);
    return Uint8Array.from(bytes).buffer;
  }
  const weights = decoder.unpack(await load(jazz));
  assert.equal(weights.meta.variant, 'jazz');
  assert.equal(weights.meta.studio, bank.sha256);
  assert.equal(weights.meta.step, jazz.step);
  const net = await decoder.engine(await WebAssembly.compile(await load(jazz.wasm)), weights);
  const opening = () => {
    const stream = decoder.createStream(net, '月光');
    return Array.from({ length: 64 }, () => stream.note());
  };
  const notes = opening();
  assert.deepEqual(opening(), notes);
  assert.ok(notes.every(n => instruments[n.voice] && n.voice !== 5));
  // Force the excluded tone to outrank the first sax key.
  const { first, low } = net.meta;
  const forced = decoder.createStream({ ...net, pitch() {
    net.output.fill(-Infinity);
    net.output[first[5]] = 100;
    net.output[first[6]] = 0;
  } }, 'sax').note();
  assert.equal(forced.voice, 6);
  assert.equal(forced.pitch, low[6]);
});

test('wrong length, order and corruption fail before inference', async t => {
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

test('Continuo reuses the heap across stations, preserves live state during previews and changes scenes', async t => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.credentials, 'omit');
    return new Response(await readFile(url));
  });
  let bytes = 0;
  const load = meta => verifiedBytes(new URL(meta.file, assets), meta, 'Continuo', { onBytes: n => bytes += n });
  const [binary, wasm] = await Promise.all([load(model), load(model.wasm)]);
  assert.equal(bytes, model.bytes + model.wasm.bytes);
  const module = await WebAssembly.compile(wasm);
  const weights = unpack(binary.buffer);
  assert.equal(weights.meta.studio, bank.sha256);
  assert.equal(weights.meta.step, model.step);
  assert.equal(weights.payload.length, model.payload);
  assert.throws(() => unpack(binary.buffer.slice(0, model.header)), /length/);
  const primary = await engine(module, weights);
  const seed = '今夜 🎷 01';
  const live = createStream(primary, seed), first = live.scene.id;
  const opening = stream => Array.from({length: 48}, () => stream.note());
  const start = opening(live);
  const preview = createStream(await engine(module, primary), seed);
  assert.deepEqual(opening(preview), start);
  assert.deepEqual(opening(preview), opening(live));
  let last = 0;
  const begin = performance.now();
  for (let i = 0; i < 1500; i++) {
    const event = live.note();
    const {seconds, voice, pitch, velocity, duration} = event;
    assert.ok(Number.isFinite(seconds) && seconds >= last);
    assert.ok(Number.isInteger(voice) && instruments[voice]);
    assert.ok(Number.isInteger(pitch) && pitch >= 0 && pitch < 128);
    assert.ok(Number.isInteger(velocity) && velocity >= 1 && velocity <= 127);
    assert.ok(duration > 0 && duration < 10 && sampleFor(event).rate > 0);
    last = seconds;
  }
  t.diagnostic('Generated 1500 more events in ' + Math.round(performance.now()-begin) + ' ms');
  assert.notEqual(live.scene.id, first);
  assert.equal(start[0].seconds, 0);
  assert.notDeepEqual(opening(createStream(primary, '月光')), start);
  assert.deepEqual(opening(createStream(primary, seed)), start);
});

test('one stage registration per voice and indexed MP3 clips with a verified bank', async () => {
  assert.deepEqual(instruments.map(p => p.name), ['drums', 'bass', 'guitar', 'piano', 'electric', 'cello', 'sax']);
  assert.equal(Object.keys(instruments[3].keys).length, 88);
  assert.equal(Object.keys(instruments[4].keys).length, 73);
  assert.equal(Object.keys(instruments[0].heads).length, 8);
  assert.deepEqual([1, 2, 5].map(i => instruments[i].lines.length), [4, 6, 4]);
  const folder = new URL('../recordings/', assets);
  assert.deepEqual((await readdir(folder)).sort(), bank.parts.map(p => p.file).sort());
  let offset = 0;
  const slices = [];
  for (const part of bank.parts) {
    const data = await readFile(new URL(part.file, folder));
    assert.equal(part.file, part.sha256.slice(0, 16) + '.bin');
    assert.equal(await sha256Hex(data), part.sha256);
    assert.equal(part.offset, offset);
    assert.equal(part.bytes, data.length);
    assert.ok(part.bytes < 512 * 1024);
    slices.push(data);
    offset += data.length;
  }
  const bytes = Buffer.concat(slices);
  assert.equal(bytes.length, bank.bytes);
  assert.equal(await sha256Hex(bytes), bank.sha256);
  assert.ok(bytes.length < 25 * 1024**2);
  assert.equal(samples.length, 7);
  let end = 0;
  for (const [voice, layer] of samples.entries()) {
    const turns = new Map();
    for (const [pitch, velocity, short, offset, length, start, stop] of layer) {
      assert.equal(offset, end);
      const part = bank.parts.findLast(p => p.offset <= offset);
      assert.ok(offset + length <= part.offset + part.bytes);
      assert.equal(bytes.toString('ascii', offset, offset + 3), 'ID3');
      assert.ok(stop > start && start > 0 || !stop && !start && (!voice || short || pitch >= 96));
      const clip = sampleFor({ voice, pitch, velocity, duration: short ? .1 : .5 }, turns);
      assert.deepEqual([clip.key, clip.rate, clip.offset, clip.length], [pitch, 1, offset, length]);
      end = offset + length;
    }
  }
  assert.equal(end, bytes.length);
  for (let pitch = 35; pitch <= 81; pitch++) {
    const hit = sampleFor({ voice: 0, pitch });
    assert.equal(hit.key, pitch);
    assert.equal(hit.rate, 1);
  }
  assert.equal(sampleFor({ voice: 3, pitch: 61 }).rate, 2**(1/12));
});

test('recorded dynamics, bow length and round robins are deterministic per station', () => {
  for (const [voice, pitch] of [38, 36, 52, 60, 59, 48, 65].entries()) {
    const note = { voice, pitch, velocity: 62, duration: .6 };
    const first = sampleFor(note);
    assert.notEqual(sampleFor({ ...note, velocity: 110 }).offset, first.offset);
    if (voice === 5) assert.equal(sampleFor({ ...note, duration: .15 }).short, 1);
    if ([0, 1, 6].includes(voice)) {
      const turns = new Map();
      assert.deepEqual(sampleFor(note, turns), first);
      assert.notEqual(sampleFor(note, turns).offset, first.offset);
      assert.deepEqual(sampleFor(note, turns), first);
      assert.deepEqual(sampleFor(note, new Map()), first);
    }
  }
});
