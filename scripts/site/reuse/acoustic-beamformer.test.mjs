import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAcousticZoom, createDelayAndSum, defaultArray } from '../../../public/tools/shared/acoustic-beamformer.mjs';

test('delay-and-sum stays finite and supports live direction changes', () => {
  const beam = createDelayAndSum({ sampleRate: 40000 });
  assert.equal(beam.delays.length, 4);
  assert.ok(beam.delays.every((x) => Number.isFinite(x) && x >= 0));
  const a = beam.process([0.1, -0.2, 0.3, -0.4]);
  assert.ok(Number.isFinite(a));
  beam.setDirection(30, -10);
  assert.ok(beam.delays.some((x) => x > 0));
  assert.throws(() => beam.setDirection(91, 0), RangeError);
  beam.reset();
  assert.equal(beam.process([0, 0, 0, 0]), 0);
});

test('coherent delayed plane wave adds more strongly in the selected direction', () => {
  const positions = [[-40, 0], [-13, 0], [14, 0], [41, 0]], rate = 48000, speed = 343;
  const beam = createDelayAndSum({ positions, sampleRate: rate, speed, azimuth: 20 });
  const az = 20 * Math.PI / 180, frequency = 1500;
  const samples = positions.map(([x]) => Math.sin(2 * Math.PI * frequency * (0.002 + x * Math.sin(az) / (speed * 1000))));
  const target = beam.process(samples);
  beam.reset(); beam.setDirection(-20, 0);
  const offAxis = beam.process(samples);
  assert.ok(Math.abs(target) > Math.abs(offAxis));
});

test('Acoustic Zoom retains the steered signal and rejects a concurrent lateral source', () => {
  const sampleRate = 40000, speed = 343;
  const input = new Float32Array(4);
  const delays = defaultArray.map(([x]) => x * Math.sin(Math.PI / 4) / (speed * 1000));
  const signal = (t) => [690, 1090, 1530, 2370, 3210].reduce((sum, frequency, i) =>
    sum + 0.013 * Math.sin(2 * Math.PI * frequency * t + 0.9 * i), 0);
  const aligned = createAcousticZoom({ sampleRate, speed, azimuth: 45, gainDb: 0 });
  const offAxis = createAcousticZoom({ sampleRate, speed, azimuth: -45, gainDb: 0 });
  let target = 0, error = 0, lateral = 0;
  for (let i = 0; i < sampleRate / 2; i++) {
    for (let ch = 0; ch < 4; ch++)
      input[ch] = signal(i / sampleRate + delays[ch]) + 0.04 * Math.sin(2 * Math.PI * 2010 * (i / sampleRate - delays[ch]));
    const output = aligned.process(input);
    for (let ch = 0; ch < 4; ch++) input[ch] = signal(i / sampleRate + delays[ch]);
    const rejected = offAxis.process(input);
    if (!output || i < 10000) continue;
    for (let j = 0; j < output.length; j++) {
      const expected = signal((i - 511 + j) / sampleRate);
      target += expected ** 2;
      error += (output[j] - expected) ** 2;
      lateral += rejected[j] ** 2;
    }
  }
  assert.ok(error / target < 0.025);
  assert.ok(lateral / target < 0.05);
});

test('Acoustic Zoom suppresses DC and preserves a coherent short impulse', () => {
  const beam = createAcousticZoom({ gainDb: 12 });
  const frame = new Float32Array(4);
  const output = [];
  for (let i = 0; i < 4096; i++) {
    frame.fill(i === 1800 ? 0.17 : 0.02);
    const pcm = beam.process(frame);
    if (pcm) output.push(...pcm);
  }
  assert.ok(Math.max(...output.slice(900, 1700).map(Math.abs)) < 0.001);
  assert.ok(Math.max(...output.slice(1800, 2300).map(Math.abs)) > 0.18);
  assert.ok(output.every((v) => Math.abs(v) <= 0.9));
});
