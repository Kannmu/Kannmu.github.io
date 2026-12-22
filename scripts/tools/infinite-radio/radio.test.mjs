import assert from 'node:assert/strict';
import test from 'node:test';
import { openStream } from '../../../public/tools/infinite-radio/score.mjs';
import { sampleFor } from '../../../public/tools/infinite-radio/audio.mjs';
import instruments from '../../../public/tools/infinite-radio/instruments.mjs';
import samples from '../../../public/tools/infinite-radio/samples.mjs';
import { keyFor } from '../../../public/tools/infinite-radio/waterfall.mjs';
import miniatures from '../../../public/tools/infinite-radio/miniatures.mjs';

const pull = (iterator, length) => Array.from({ length }, () => iterator.next().value);

test('one seed reproduces the same score regardless of pull boundaries', () => {
  const seed = '今夜 🎷 01';
  const live = openStream(seed), preview = pull(openStream(seed), 512);
  assert.deepEqual([...pull(live, 1), ...pull(live, 23), ...pull(live, 488)], preview);
  assert.notDeepEqual(pull(openStream(seed+'2'), 512), preview);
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

test('long rehearsal: ordered voices, clock, dynamics and quantized holds', () => {
  const holds = new Set(Array.from({ length: 256 }, (_, k) =>
    (k < 128 ? k+1 : Math.round(129*(12000/129)**((k-128)/127)))/200));
  for (const seed of ['0', '夜', 'radio']) {
    const stream = openStream(seed), band = new Set();
    let tick = 0, tone = -1;
    for (let n = 0; n < 18000; n++) {
      const { seconds, voice, pitch, velocity, duration } = stream.next().value;
      const next = Math.round(seconds*200), key = voice*128 + pitch;
      assert.equal(seconds, next/200);
      if (!n) assert.equal(seconds, 0);
      assert.ok(next === tick ? key > tone : next > tick && next-tick <= 1600);
      assert.ok(Number.isInteger(voice) && instruments[voice]);
      assert.ok(Number.isInteger(pitch) && pitch >= 0 && pitch < 128);
      assert.ok(velocity % 4 === 2 && velocity < 128);
      assert.ok(holds.has(duration));
      if (!voice) assert.ok(samples[0].some(([p]) => pitch === p));
      if (instruments[voice].keys) assert.ok(instruments[voice].keys[pitch]);
      band.add(voice);
      tick = next;
      tone = key;
    }
    assert.equal(band.size, 7);
    assert.ok(tick > 200*900);
  }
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
