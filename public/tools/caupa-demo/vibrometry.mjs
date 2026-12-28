import { phase, wavelength } from './field.mjs';
import { fft } from '../shared/fft.mjs';

// Board-local focus. All phases are delays, the firmware applies EEPROM trims once.
export function vibrationPlan(b, distance, level) {
  if (!(distance >= 0.5 && distance <= 10 && level >= 1 && level <= 128 &&
      b.speed >= 200 && b.speed <= 500)) throw RangeError('Z / TX / m/s');
  const { carrier, coordinates } = b.profile;
  const lambda = wavelength(b.speed, carrier), z = distance * 1000;
  const frame = coordinates.map(([x, y, h]) => {
    const path = Math.hypot(x / 1000, y / 1000, z + 7 - h / 1000);
    return [phase(-256 * (path - z) / lambda), level];
  });
  return { frame, carrier };
}

const N = 256, hop = N / 2;
const window = Float64Array.from({ length: N }, (_, k) => Math.sin(Math.PI * (k + 0.5) / N));
const zeros = () => new Float64Array(N);

// 50% overlap, sine analysis/synthesis windows. The four PDM quadrants
// in the FPGA use I=+--+, Q=++--. For a low-frequency input the ratio
// I/Q = (1-z)/(1+z) = -j tan(pi f / (4 fc)), z=exp(j 2pi f / (4 fc)).
// Null that response before playback. This is an ideal mixer model.
export class Vibrometer {
  i = zeros();
  q = zeros();
  tail = zeros();
  trace = new Float32Array(512);
  levels = zeros();
  index = 0;
  gain = 0;
  constructor(carrier, receiver, output) {
    this.carrier = carrier;
    this.rate = carrier / 4;
    this.receiver = receiver;
    this.output = output;
  }
  push(row) {
    const ch = this.receiver;
    this.i[this.index] = ch < 0 ? (row[0] + row[1] + row[2] + row[3]) / 4 : row[ch];
    this.q[this.index++] = ch < 0 ? (row[4] + row[5] + row[6] + row[7]) / 4 : row[ch + 4];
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
      clean[k] = clean[N - k] = x;
      conjugate[k] = -y;
      conjugate[N - k] = y;
      this.levels[k] = 0.8 * this.levels[k] + 0.2 * Math.hypot(x, y) / N;
    }
    const block = fft(clean, conjugate).re;
    const pcm = new Float32Array(hop);
    let sum = 0;
    for (let k = 0; k < hop; k++) {
      pcm[k] = this.tail[k] + block[k] * window[k] / N;
      this.tail[k] = block[k + hop] * window[k + hop] / N;
      sum += pcm[k] ** 2;
    }
    // Continuous gain with a smooth upper bound. Even the smallest sample
    // passes through, without a noise estimate, spectral mask or squelch.
    const target = 0.2 / Math.sqrt(0.001 + sum / hop);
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
