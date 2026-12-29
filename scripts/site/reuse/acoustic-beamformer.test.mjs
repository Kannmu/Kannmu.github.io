import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAcousticZoom, createDelayAndSum, defaultArray, maxZoomGainDb } from '../../../public/tools/shared/acoustic-beamformer.mjs';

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

// Measure the projection onto the known clean waveform. SI-SDR counts both
// noise and signal distortion as error and cannot improve just by turning up.
function projection() {
  let xx = 0, xy = 0, yy = 0;
  return {
    add(x, y) { xx += x * x; xy += x * y; yy += y * y; },
    get amplitude() { return xy / xx; },
    get db() { return 10 * Math.log10(xy * xy / (xx * yy - xy * xy)); },
    get snr() { return 10 * Math.log10(xx / (xx + yy - 2 * xy)); },
  };
}

const rate = 40000;
const delays = (az) => defaultArray.map(([x]) => x * Math.sin(az * Math.PI / 180) / 343000);
const wave = (t, frequencies) => frequencies.reduce((s, f, i) =>
  s + Math.sin(2 * Math.PI * f * t + 0.74 * i + 0.8 * Math.sin(2 * Math.PI * (i + 3) * t)), 0);
const target = (t) => 0.0004 * (0.6 + 0.4 * Math.cos(2 * Math.PI * 3 * t)) * wave(t, [310, 620, 930, 1240, 1860, 2790, 3720]);
const lateral = (t) => 0.001 * (0.8 + 0.2 * Math.sin(2 * Math.PI * 4 * t)) * wave(t, [230, 460, 690, 1150, 1610, 2530, 3910]);

for (const [direction, aim, side, minimum] of [[0, 0, false, 11], [0, 0, true, 4], [25, 20, true, 5]]) {
  test(`Weak target at ${direction}°, aim ${aim}°, independent noise${side ? ' + lateral interference' : ''}`, (t) => {
    const beam = createAcousticZoom({ azimuth: aim, gainDb: 0 });
    const a = delays(direction), b = delays(-52), frame = new Float32Array(4);
    const input = projection(), output = projection(), rx2 = new Float32Array(2 * rate);
    let seed = 12345678;
    for (let i = 0; i < 2 * rate; i++) {
      for (let ch = 0; ch < frame.length; ch++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const noise = 0.003 * (seed / 2 ** 32 - 0.5);
        const mix = target(i / rate + a[ch]) + (side ? lateral(i / rate + b[ch]) : 0) + noise;
        frame[ch] = Math.round(32768 * mix) / 32768;
      }
      rx2[i] = frame[2];
      const pcm = beam.process(frame);
      if (!pcm || i < rate / 2) continue;
      for (let j = 0; j < pcm.length; j++) {
        const n = i - 511 + j, clean = target(n / rate);
        input.add(clean, rx2[n]);
        output.add(clean, pcm[j]);
      }
    }
    t.diagnostic(`Unity-gain SNR: RX2 ${input.snr.toFixed(2)} dB, enhanced ${output.snr.toFixed(2)} dB`);
    t.diagnostic(`SI-SDR: RX2 ${input.db.toFixed(2)} dB, enhanced ${output.db.toFixed(2)} dB`);
    assert.ok(output.snr > input.snr + 14);
    assert.ok(output.db > minimum && output.db > input.db + 14);
    assert.ok(output.amplitude > 0.7 && output.amplitude < 1.1);
  });
}

test('A silent lane and a hot interfering lane do not set the gain of the two remaining mics', () => {
  const beam = createAcousticZoom({ gainDb: 0 }), output = projection();
  const signal = (i) => 0.0007 * Math.sin(2 * Math.PI * 1120 * i / rate);
  for (let i = 0; i < rate / 2; i++) {
    const x = signal(i);
    const pcm = beam.process([0, x, 0.12 * Math.sin(2 * Math.PI * 640 * i / rate), x]);
    if (!pcm || i < rate / 4) continue;
    for (let j = 0; j < pcm.length; j++) output.add(signal(i - 511 + j), pcm[j]);
  }
  assert.ok(output.snr > 25 && Math.abs(1 - output.amplitude) < 0.03);
});

test('Learning a coherent background lowers it without gating a new source; steering clears the profile', () => {
  const beam = createAcousticZoom({ gainDb: 0 }), frame = new Float32Array(4);
  const hum = (i) => 0.003 * Math.sin(2 * Math.PI * 480 * i / rate);
  const voice = (i) => 0.002 * Math.sin(2 * Math.PI * 1380 * i / rate);
  const noise = projection(), source = projection(), bypass = projection();
  beam.learnNoise();
  assert.equal(beam.noiseProfile, 'learning');
  for (let i = 0; i < 3 * rate; i++) {
    if (i === 2.5 * rate) {
      assert.equal(beam.noiseProfile, 'active');
      beam.setSuppression(0);
    }
    frame.fill(hum(i) + (i >= 2 * rate ? voice(i) : 0));
    const pcm = beam.process(frame);
    if (!pcm) continue;
    for (let j = 0; j < pcm.length; j++) {
      const n = i - 511 + j;
      if (n > 1.7 * rate && n < 2 * rate) noise.add(hum(n), pcm[j]);
      if (n > 2.1 * rate && i < 2.5 * rate) source.add(voice(n), pcm[j]);
      if (n > 2.6 * rate) bypass.add(hum(n), pcm[j]);
    }
  }
  assert.ok(Math.abs(noise.amplitude) < 0.08 && source.db > 17 && source.amplitude > 0.9);
  assert.ok(bypass.amplitude > 0.95);
  beam.setDirection(20);
  assert.equal(beam.noiseProfile, 'off');
  beam.learnNoise();
  beam.clearNoise();
  assert.equal(beam.noiseProfile, 'off');
});

test('84 dB is available to weak inputs; full-scale bursts and sustained tones are limited without squaring off', () => {
  assert.equal(maxZoomGainDb, 84);
  const beam = createAcousticZoom({ gainDb: 0 }), frame = new Float32Array(4);
  const weak = projection(), loud = projection();
  const tone = (i) => Math.sin(2 * Math.PI * 1250 * i / rate);
  beam.setGain(100);
  for (let i = 0; i < rate; i++) {
    frame.fill(i === 14001 ? 1 : (i < 14000 ? 1e-6 : 0.75) * tone(i));
    const pcm = beam.process(frame);
    if (!pcm) continue;
    let sum = 0;
    for (let j = 0; j < pcm.length; j++) {
      const n = i - 511 + j;
      assert.ok(Math.abs(pcm[j]) < 0.721);
      sum += pcm[j] ** 2;
      if (n >= 10000 && n < 13000) weak.add(1e-6 * tone(n), pcm[j]);
      if (n >= 28000) loud.add(tone(n), pcm[j]);
    }
    assert.ok(sum / pcm.length <= 0.161 ** 2);
  }
  assert.ok(Math.abs(20 * Math.log10(weak.amplitude) - 84) < 0.1);
  assert.ok(beam.reductionDb > 80 && loud.amplitude > 0.2 && loud.db > 30);
  assert.throws(() => beam.setGain(NaN), RangeError);
  assert.throws(() => beam.setSuppression(Infinity), RangeError);
});
