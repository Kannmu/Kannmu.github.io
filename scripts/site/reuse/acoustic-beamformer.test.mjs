import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDelayAndSum } from '../../../public/tools/shared/acoustic-beamformer.mjs';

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
