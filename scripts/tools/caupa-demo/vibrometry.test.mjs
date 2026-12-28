import test from 'node:test';
import assert from 'node:assert/strict';
import { board, defaults, tau } from '../../../public/tools/caupa-demo/field.mjs';
import { Capture } from '../../../public/tools/caupa-demo/signal.mjs';
import { vibrationPlan, Vibrometer } from '../../../public/tools/caupa-demo/vibrometry.mjs';

test('measured carrier, distance and steered focus preserve the selected drive', () => {
  assert.equal(defaults().probeLevel, 24);
  for (const carrier of [36000, 40300, 44000]) {
    const b = board();
    b.profile.carrier = carrier;
    for (const distance of [0.5, 2, 5, 10]) {
      const plan = vibrationPlan(b, distance, 24, 0, 0);
      const frame = plan.frame;
      assert.equal(frame.length, 84);
      frame.forEach(([phase, level], j) => {
        const [x, y, z] = b.profile.coordinates[j].map((x) => x / 1e6);
        const delay = Math.hypot(x, y, distance + 0.007 - z) - distance;
        const turns = phase / 256 + delay * carrier / b.speed;
        assert.ok(Math.abs(turns - Math.round(turns)) <= 1 / 512);
        assert.equal(level, 24);
      });
    }
    const steered = vibrationPlan(b, 5, 128, 10, -5);
    assert.ok(steered.frame.some((frame) => frame[1] === 128));
  }
});

test('density packets, overflow and stream gaps cannot feed playback', () => {
  for (const bad of [{flags: 3}, {width: 2}, {overflow: 1}, {first: 7}, {origin: 10}]) {
    const c = new Capture({ continuous: true, baseband: false, width: 4 });
    const good = { flags: 1, count: 1, width: 4, origin: 1, first: 0, data: new Uint8Array(16) };
    let samples = 0;
    c.consume = () => samples++;
    c.append(good);
    assert.throws(() => c.append({ ...good, first: 1, ...bad }), /overflow/);
    c.append({ ...good, first: 1 });
    assert.equal(samples, 1);
    assert.equal(c.rows.length, 0);
  }
});

test('zero signal never blocks playback and arbitrarily small sidebands pass', () => {
  for (const receiver of [-1, 0, 1, 2, 3]) {
    const pcm = [];
    const dsp = new Vibrometer(40300, receiver, (data) => pcm.push(...data));
    for (let k = 0; k < 1024; k++) dsp.push(new Float64Array(8));
    assert.equal(pcm.length, 768);
    assert.ok(pcm.every((x) => x === 0));
    for (let k = 0; k < 2048; k++) {
      const row = new Float64Array(8);
      row[receiver < 0 ? 2 : receiver] = 1e-9 * Math.sin(0.7 * k);
      dsp.push(row);
    }
    assert.ok(pcm.slice(-512).some((x) => Math.abs(x) > 1e-12));
  }
});

// Integrate the *input* signal over the 16 mixer quadrants of each FPGA
// frame independently of the spectral cancellation formula in the receiver.
function playback(carrier, moving) {
  const pcm = [];
  const dsp = new Vibrometer(carrier, 2, (data, rate) => {
    assert.equal(rate, carrier / 4);
    pcm.push(...data);
  });
  const row = new Float64Array(8);
  for (let k = 0; k < 14000; k++) {
    const t = k / dsp.rate;
    const phase = moving ? 0.06 * Math.sin(tau * 917 * t) : 0;
    let i = 120 + 20 * Math.sin(phase), q = 20 * Math.cos(phase);
    for (let m = 0; m < 16; m++) {
      const a = tau * 2310 * (t + m / (4 * carrier));
      const b = a + tau * 2310 / (4 * carrier);
      const audible = 12 * (Math.cos(a) - Math.cos(b)) / (b - a);
      i += [1, -1, -1, 1][m % 4] * audible;
      q += m % 4 < 2 ? audible : -audible;
    }
    row[2] = i;
    row[6] = q;
    dsp.push(row);
  }
  assert.ok(pcm.every((x) => Number.isFinite(x) && Math.abs(x) <= 1));
  const tail = pcm.slice(-8000);
  const amplitude = (hz) => Math.hypot(...[Math.cos, Math.sin].map((fn) =>
    tail.reduce((s, v, k) => s + v * fn(tau * hz * k / dsp.rate), 0))) * 2 / tail.length;
  return { active: amplitude(917), passive: amplitude(2310), rms: Math.hypot(...tail) / Math.sqrt(tail.length) };
}
test('independent phase modulation survives a strong audible input, static reflector stays quiet', () => {
  for (const carrier of [36000, 40300, 44000]) {
    const live = playback(carrier, true);
    assert.ok(live.active > 0.1 && live.passive < live.active * 0.01, JSON.stringify(live));
    const off = playback(carrier, false);
    assert.ok(off.rms < 0.001, JSON.stringify(off));
  }
});
