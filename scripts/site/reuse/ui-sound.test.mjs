import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, synthesize } from '../../../public/tools/shared/tactile-voices.mjs';

test('touch materials have distinct, finite, bounded mono transients', () => {
  const context = { sampleRate: 48000, createBuffer(channels, length, rate) {
    assert.equal(channels, 1); assert.equal(rate, 48000);
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  } };
  const signatures = new Set();
  for (const preset of Object.values(PRESETS)) {
    const samples = synthesize(context, preset, 123, 1, 1).getChannelData(0);
    assert.ok(samples.every(x => Number.isFinite(x) && Math.abs(x) <= .901));
    assert.ok(samples.some(x => Math.abs(x) > .8));
    assert.ok(samples[0] === 0 && samples.at(-1) === 0);
    signatures.add(samples.slice(8, 16).join(','));
  }
  assert.equal(signatures.size, 10);
});
