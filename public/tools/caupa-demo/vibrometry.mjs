import { phase, tau, wavelength } from './field.mjs';
import { fft } from '../shared/fft.mjs';

// Board-local focus. All phases are delays, the firmware applies EEPROM trims once.
export function vibrationPlan(b, distance, level) {
  if (!(distance >= 0.5 && distance <= 10 && level >= 1 && level <= 64 &&
      b.speed >= 200 && b.speed <= 500)) throw RangeError('Z / TX / m/s');
  const { carrier, coordinates } = b.profile;
  const lambda = wavelength(b.speed, carrier), z = distance * 1000;
  const frame = (offset) => coordinates.map(([x, y, h]) => {
    const path = Math.hypot(x / 1000, y / 1000, z + 7 - h / 1000);
    return [phase(offset - 256 * (path - z) / lambda), level];
  });
  const width = 24, pulse = 2 * width, count = 56;
  const metres = lambda / 2000, lag = pulse / 2 + 95e-6 * carrier;
  const start = Math.round(lag + (Math.max(0.35, distance - 28 * width * metres) + 0.0035) / metres - width / 2);
  const gates = { start, step: width, width, count, pulse, calibrated: true, linear: false,
    continuous: false, baseband: false, wait: false };
  const ranges = Array.from({ length: count }, (_, i) =>
    (start + (i + 0.5) * width - lag) * metres - 0.0035);
  return { frame, gates, ranges, distance, carrier, shots: 32 };
}

// ABBA cancels a steady background and linear drift. Require the same complex
// echo in two independent half scans. Use the pulse, never the CW leakage,
// to define the tangent of the phase circle at the chosen reflector.
export const polarity = (n) => [1, -1, -1, 1][n % 4];
export function echoReference(plan, scans) {
  const n = plan.shots;
  if (scans.length !== n) throw Error('RX');
  const profile = plan.ranges.map((range, gate) => {
    const channels = Array.from({ length: 4 }, (_, j) => {
      let i = 0, q = 0, power = 0, ai = 0, aq = 0;
      scans.forEach((rows, k) => {
        const a = rows[gate][j] * polarity(k), b = rows[gate][j + 4] * polarity(k);
        i += a;
        q += b;
        power += a * a + b * b;
        if (k < n / 2) { ai += a; aq += b; }
      });
      const energy = i * i + q * q;
      const noise = Math.max(n, (power * n - energy) / (n - 1));
      const stable = ai * (i - ai) + aq * (q - aq) > energy / 8;
      return { i, q, noise, score: stable ? energy / noise : 0 };
    });
    const score = channels.reduce((s, c) => s + c.score, 0) / 4;
    return { range, channels, db: 10 * Math.log10(Math.max(1, score)) };
  });
  const peak = profile.filter((p) => Math.abs(p.range - plan.distance) <= 0.2)
    .sort((a, b) => b.db - a.db)[0];
  const useful = peak.channels.map((c) => c.score >= 6);
  // A quarter-turn of TX swaps I and Q (up to sign). Put the strongest
  // displacement component on I, whose mixer rejects audible leakage best.
  const norm = (k) => peak.channels.reduce((s, c, j) => s + (useful[j] ? c[k] ** 2 / c.noise : 0), 0);
  const offset = norm('i') > norm('q') ? 64 : 0;
  const w = peak.channels.map((c, j) => useful[j] ? c[offset ? 'i' : 'q'] / c.noise : 0);
  const length = Math.hypot(...w);
  return { profile, peak, offset, weights: w.map((v) => v / (length || 1)), locked: length > 0 && peak.db >= 9 };
}

const N = 256, hop = N / 2;
const window = Float64Array.from({ length: N }, (_, k) => Math.sin(Math.PI * (k + 0.5) / N));
const zeros = () => new Float64Array(N);

// 50% overlap, sine analysis/synthesis windows. The four PDM quadrants
// in the FPGA use I=+--+, Q=++--. For a low-frequency input the ratio
// I/Q = (1-z)/(1+z) = -j tan(pi f / (4 fc)), z=exp(j 2pi f / (4 fc)).
// Null that response before noise reduction. This is an ideal mixer model.
export class Vibrometer {
  i = zeros();
  q = zeros();
  tail = zeros();
  floor = zeros();
  power = zeros();
  noise = zeros();
  levels = zeros();
  index = 0;
  learned = 0;
  gain = 0;
  constructor(carrier, weights, output) {
    this.carrier = carrier;
    this.rate = carrier / 4;
    this.weights = weights;
    this.output = output;
  }
  start() {
    if (this.learned < 16) throw Error('I/Q baseline');
    this.index = 0;
    this.noise.set(this.floor);
    this.live = true;
    this.skip = Math.ceil(this.rate * 0.12);
  }
  push(row) {
    if (this.skip > 0) { this.skip--; return; }
    let i = 0, q = 0;
    for (let j = 0; j < 4; j++) {
      i += row[j] * this.weights[j];
      q += row[j + 4] * this.weights[j];
    }
    this.i[this.index] = i;
    this.q[this.index++] = q;
    if (this.index < N) return;
    this.process();
    this.i.copyWithin(0, hop);
    this.q.copyWithin(0, hop);
    this.index = hop;
  }
  process() {
    const transform = (a) => {
      const mean = a.reduce((x, y) => x + y, 0) / N;
      return fft(a.map((x, k) => (x - mean) * window[k]));
    };
    const { re, im } = transform(this.i), q = transform(this.q);
    const clean = zeros(), conjugate = zeros();
    for (let k = 1; k < hop; k++) {
      const f = k * this.rate / N;
      if (f < 120 || f > 3600) continue;
      const a = Math.tan(Math.PI * f / (4 * this.carrier));
      const x = re[k] - a * q.im[k], y = im[k] + a * q.re[k];
      const p = x * x + y * y;
      if (!this.live) {
        this.floor[k] += (p - this.floor[k]) / (this.learned + 1);
        continue;
      }
      // Track the median of stationary TX-on noise slowly enough to preserve
      // syllables. An exponential power distribution has median mean * ln(2).
      const floor = Math.max(1, this.noise[k]);
      this.noise[k] = Math.max(this.floor[k], floor * (p > floor * Math.LN2 ? 1.012 : 0.988));
      this.power[k] = 0.72 * this.power[k] + 0.28 * p;
      const ratio = this.power[k] / floor;
      this.levels[k] = Math.max(0, 10 * Math.log10(ratio));
      re[k] = x;
      im[k] = y;
    }
    if (!this.live) { this.learned++; return; }
    // A soft neighbourhood gate reduces isolated random peaks after AGC.
    for (let k = 1; k < hop; k++) {
      const db = this.levels[k];
      const support = db + 0.5 * (this.levels[k - 1] + this.levels[k + 1]);
      const mask = (1 - 10 ** (-db / 10)) * Math.min(1, Math.max(0, (support - 5) / 7)) ** 2;
      clean[k] = clean[N - k] = re[k] * mask;
      conjugate[k] = -(conjugate[N - k] = im[k] * mask);
    }
    const block = fft(clean, conjugate).re;
    const pcm = new Float32Array(hop);
    let sum = 0;
    for (let k = 0; k < hop; k++) {
      pcm[k] = this.tail[k] + block[k] * window[k] / N;
      this.tail[k] = block[k + hop] * window[k + hop] / N;
      sum += pcm[k] ** 2;
    }
    const noiseRms = Math.sqrt(2 * this.noise.reduce((a, b) => a + b, 0)) / N;
    const target = 0.2 / Math.max(0.035, 0.4 * noiseRms, Math.sqrt(sum / hop));
    this.gain += (target - this.gain) * (target < this.gain ? 0.85 : 0.04);
    this.output(pcm.map((x) => Math.tanh(x * this.gain)), this.rate);
  }
}

// Start/resume directly in the button gesture. Keep a little USB jitter
// headroom and bound latency even after the tab or audio clock stalls.
export class EchoPlayer {
  context = new AudioContext({ latencyHint: 'interactive' });
  next = 0;
  constructor(volume) {
    this.gain = this.context.createGain();
    this.gain.connect(this.context.destination);
    this.gain.gain.value = (volume / 100) ** 2;
  }
  volume(value) {
    const param = this.gain.gain, now = this.context.currentTime;
    param.cancelScheduledValues(now);
    if (!value) param.setValueAtTime(0, now);
    else param.setTargetAtTime((value / 100) ** 2, now, 0.01);
  }
  play(samples, rate) {
    const ctx = this.context;
    if (ctx.state !== 'running') throw Error('AudioContext: ' + ctx.state);
    if (this.next > ctx.currentTime + 0.24) return;
    if (this.next < ctx.currentTime + 0.008) this.next = ctx.currentTime + 0.075;
    const source = ctx.createBufferSource();
    source.buffer = ctx.createBuffer(1, samples.length, Math.round(rate));
    source.buffer.copyToChannel(samples, 0);
    source.playbackRate.value = rate / source.buffer.sampleRate;
    source.connect(this.gain);
    source.start(this.next);
    this.next += samples.length / rate;
  }
  close() {
    this.gain.disconnect();
    void this.context.close();
  }
}
