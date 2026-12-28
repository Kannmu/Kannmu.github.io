import { phase, rad, wavelength } from './field.mjs';
import { fft } from '../shared/fft.mjs';

const dot = (a, b) => a.reduce((s, v, j) => s + v * b[j], 0);

// All settings are relative to the selected board. Keep the unshaped
// aperture available for an actual A/B measurement using the same DSP.
export function vibrationPlan(b, distance, level, azimuth = 0, elevation = 0) {
  if (!(distance >= 0.5 && distance <= 10 && level >= 1 && level <= 128 &&
      Math.abs(azimuth) <= 30 && Math.abs(elevation) <= 30 &&
      b.speed >= 200 && b.speed <= 500)) throw RangeError('Z / TX / ° / m/s');
  const { carrier, coordinates } = b.profile;
  const lambda = wavelength(b.speed, carrier), z = distance;
  const a = azimuth * rad, e = elevation * rad;
  const frame = coordinates.map(([x, y, h]) => {
    const path = Math.hypot(x / 1000 - z * Math.sin(a) * Math.cos(e), y / 1000 - z * Math.sin(e),
      z * Math.cos(a) * Math.cos(e) + 0.007 - h / 1000);
    return [phase(-256 * (path - z) / lambda), level];
  });
  return { frame, carrier };
}

const N = 512, hop = N / 2;
const window = Float64Array.from({ length: N }, (_, k) => Math.sin(Math.PI * (k + 0.5) / N));
const zeros = () => new Float64Array(N);
const vector = () => new Float64Array(8);

// Track the dominant shared *signed* sideband motion across all I/Q axes.
// The real principal vector handles opposite phases as well as quadrature.
// Never use the unfiltered Q axis as a second audible microphone.
class Motion {
  cov = Array.from({ length: 8 }, vector);
  axis = Float64Array.of(0.13, -0.07, 1, 0.15, 0.06, 0.08, 0.18, -0.08);
  weights = Float64Array.of(0, 0, 1, 0);
  update(spectra, rate, receiver) {
    const cov = this.cov;
    const block = Array.from({ length: 8 }, vector);
    // Cap the leverage of clicks and individual spectral lines on steering.
    for (let k = Math.ceil(180 * N / rate); k * rate / N <= 3300; k++) {
      let total = 0;
      for (const { re, im } of spectra) total += re[k] ** 2 + im[k] ** 2;
      const scale = 1 / (N + total);
      for (let i = 0; i < 8; i++) {
        const a = spectra[i];
        for (let j = 0; j <= i; j++) {
          const b = spectra[j];
          block[i][j] += (a.re[k] * b.re[k] + a.im[k] * b.im[k]) * scale;
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j <= i; j++) {
        const active = receiver < 0 || (i % 4 === receiver && j % 4 === receiver);
        cov[j][i] = cov[i][j] = 0.89 * cov[i][j] + (active ? 0.11 * block[i][j] : 0);
      }
    }
    // Sign continuity prevents polarity flips at adjacent overlap frames.
    const old = this.axis;
    let v = old;
    for (let n = 0; n < 4; n++) {
      const w = Float64Array.from(cov, (row, i) => dot(row, v) + 1e-8 * v[i]);
      const norm = Math.hypot(...w);
      v = w.map((x) => x / norm);
    }
    if (dot(old, v) < 0) v = v.map((x) => -x);
    this.axis = v;
    let xx = 0, total = 0;
    for (let j = 0; j < 4; j++) {
      xx += v[j] ** 2;
      total += cov[j][j] + cov[j + 4][j + 4];
    }
    const principal = cov.reduce((s, row, j) => s + v[j] * dot(row, v), 0);
    const excess = Math.max(0, principal * (receiver < 0 ? 8 : 2) / (total + 1e-9) - 1);
    const confidence = excess ** 2 / (excess ** 2 + 0.12);
    if (receiver >= 0) {
      this.weights.fill(0);
      this.weights[receiver] = 1;
    } else {
      const sign = dot(this.weights, v) < 0 ? -1 : 1;
      const alpha = confidence * 0.5;
      const w = this.weights.map((x, j) => x * (1 - alpha) + alpha * sign * v[j] / Math.sqrt(xx + 1e-8));
      const norm = Math.hypot(...w);
      this.weights = w.map((x) => x / norm);
    }
  }
}

export class Vibrometer {
  rows = Array.from({ length: 8 }, zeros);
  trace = new Float32Array(512);
  levels = zeros();
  noise = zeros();
  power = zeros();
  tail = zeros();
  motion = new Motion();
  mean = vector();
  index = 0;
  gain = 0;
  constructor(carrier, receiver, output) {
    this.carrier = carrier;
    this.rate = carrier / 4;
    this.receiver = receiver;
    this.output = output;
  }
  push(row) {
    for (let j = 0; j < 8; j++) {
      this.mean[j] += (row[j] - this.mean[j]) * (20 / this.rate);
      this.rows[j][this.index] = row[j];
    }
    if (++this.index < N) return;
    this.process();
    for (const row of this.rows) row.copyWithin(0, hop);
    this.index = hop;
  }
  process() {
    const spectra = this.rows.map((row) => {
      const mean = row.reduce((x, y) => x + y, 0) / N;
      return fft(row.map((x, k) => (x - mean) * window[k]));
    });
    this.motion.update(spectra, this.rate, this.receiver);
    const clean = zeros(), conjugate = zeros();
    for (let k = 1; k < hop; k++) {
      const f = k * this.rate / N;
      if (f < 120 || f > 3600) continue;
      // FPGA I=+--+, Q=++--. Reject the ideal low-frequency response
      // I/Q = -j tan(pi f / (4 fc)) independently for each receiver.
      const a = Math.tan(Math.PI * f / (4 * this.carrier));
      let x = 0, y = 0;
      for (let j = 0; j < 4; j++) {
        const i = spectra[j], q = spectra[j + 4], w = this.motion.weights[j];
        x += w * (i.re[k] - a * q.im[k]);
        y += w * (i.im[k] + a * q.re[k]);
      }
      clean[k] = x;
      conjugate[k] = -y;
      const p = (x * x + y * y) / N;
      this.power[k] = 0.72 * this.power[k] + 0.28 * p;
      this.levels[k] = Math.sqrt(this.power[k] / N);
      const old = this.noise[k];
      this.noise[k] = old + (this.power[k] - old) * (this.power[k] < old ? 0.16 : 0.008);
    }
    let noise = 0;
    for (let k = 1; k < hop; k++) {
      // Smooth broadband Wiener-like attenuation with nonzero gain at
      // every in-band bin. No silence detector or preferred tone.
      const p = this.power[k], floor = this.noise[k];
      const ratio = p / (p + 2 * floor + 1e-15);
      const mask = 0.1 + 0.9 * ratio * ratio;
      clean[N - k] = clean[k] *= mask;
      conjugate[k] *= mask;
      conjugate[N - k] = -conjugate[k];
      noise += floor;
    }
    const block = fft(clean, conjugate).re;
    const pcm = new Float32Array(hop);
    let sum = 0;
    for (let k = 0; k < hop; k++) {
      pcm[k] = this.tail[k] + block[k] * window[k] / N;
      this.tail[k] = block[k + hop] * window[k + hop] / N;
      sum += pcm[k] ** 2;
    }
    // Use the pre-mask noise power to avoid undoing noise reduction.
    const target = 0.2 / Math.sqrt(0.001 + sum / hop + noise / N);
    this.gain += (target - this.gain) * (target < this.gain ? 0.85 : 0.04);
    for (let k = 0; k < hop; k++) pcm[k] = Math.tanh(pcm[k] * this.gain);
    this.trace.copyWithin(0, hop);
    this.trace.set(pcm, this.trace.length - hop);
    this.output(pcm, this.rate);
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
