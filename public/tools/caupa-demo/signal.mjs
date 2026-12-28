import { fft } from '../shared/fft.mjs';
import { amplitude, tau, byte, wrap, nominalHz, wavelength, microphones, centerMic } from './field.mjs';

// Audio clock and filter history persist across ENV_FEED packet boundaries.
export class AudioSource {
  constructor() {
    this.reset();
  }
  reset(at = 0) {
    this.time = at;
    this.previous = 0;
    this.low = 0;
    this.high = 0;
    this.pink = 0;
    this.history = new Float64Array(31);
    this.cursor = 0;
    this.scope = new Float32Array(1024);
    this.env = new Float32Array(1024);
    this.done = false;
  }
  async file(file) {
    const context = new AudioContext();
    try {
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      this.samples = buffer.getChannelData(0);
      this.sampleRate = buffer.sampleRate;
      return buffer.duration;
    } finally {
      await context.close();
    }
  }
  async microphone() {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { autoGainControl: false, echoCancellation: false, noiseSuppression: false },
    });
    this.stream = stream;
    const context = (this.context = new AudioContext());
    await context.resume();
    const url = URL.createObjectURL(
      new Blob(
        [
          `class Capture extends AudioWorkletProcessor {
      process(inputs) { const input=inputs[0][0]; if(input) this.port.postMessage(input); return true; }
    } registerProcessor('caupa-capture',Capture);`,
        ],
        { type: 'text/javascript' },
      ),
    );
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const node = new AudioWorkletNode(context, 'caupa-capture');
    this.ring = new Float32Array(65536);
    this.written = this.read = 0;
    node.port.onmessage = ({ data }) => {
      for (const x of data) this.ring[this.written++ & 65535] = x;
    };
    context.createMediaStreamSource(stream).connect(node).connect(context.destination);
  }
  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.context?.close();
    this.context = null;
  }
  input(s, t) {
    const a = t * s.tone,
      b = t * s.tone2;
    switch (s.signal) {
      case 'file': {
        if (!this.samples) return 0;
        const end = Math.min(this.samples.length / this.sampleRate, s.end || Infinity);
        if (this.time >= end) {
          if (!s.loop || s.seek >= end) {
            this.done = true;
            return 0;
          }
          this.time = s.seek;
        }
        const i = this.time * this.sampleRate;
        return (
          (this.samples[Math.floor(i)] || 0) * (1 - wrap(i)) + (this.samples[Math.floor(i) + 1] || 0) * wrap(i)
        );
      }
      case 'mic': {
        if (!this.context || this.read >= this.written) return 0;
        if (this.written - this.read > 65536) this.read = this.written - 1024;
        const x = this.ring[Math.floor(this.read) & 65535];
        this.read += this.context.sampleRate / s.input;
        return x;
      }
      case 'dual':
        return 0.5 * (Math.sin(tau * a) + Math.sin(tau * b));
      case 'chord':
        return (Math.sin(tau * a) + Math.sin(tau * a * 1.25) + Math.sin(tau * a * 1.5)) / 3;
      case 'chirp':
      case 'log': {
        const u = t % s.duration,
          k = Math.log(s.tone2 / s.tone) / s.duration;
        return Math.sin(
          tau *
            (s.signal === 'log' && k
              ? (s.tone * Math.expm1(k * u)) / k
              : u * (s.tone + (0.5 * (s.tone2 - s.tone) * u) / s.duration)),
        );
      }
      case 'white':
        return Math.random() * 2 - 1;
      case 'pink':
        return (this.pink = 0.96 * this.pink + 0.32 * (Math.random() * 2 - 1));
      case 'square':
        return wrap(a) < 0.5 ? 1 : -1;
      case 'triangle':
        return 1 - 4 * Math.abs(wrap(a) - 0.5);
      case 'pulse':
        return +(wrap(a) < s.duty / 100);
      default:
        return Math.sin(tau * a);
    }
  }
  render(s, count) {
    const buf = new Uint8Array(count),
      hi = Math.exp((-tau * s.hp) / s.input),
      lo = 1 - Math.exp((-tau * s.lp) / s.input),
      gain = 10 ** (s.preGain / 20);
    for (let j = 0; j < count; j++) {
      const i = this.cursor++,
        t = this.time,
        original = this.input(s, t);
      this.scope[i & 1023] = original;
      this.high = hi * (this.high + original - this.previous);
      this.previous = original;
      this.low += lo * (this.high - this.low);
      let x = this.low * gain;
      if (Math.abs(x) > 0.5) x = Math.sign(x) * (0.5 + (Math.abs(x) - 0.5) / s.ratio);
      if (s.soft) x = Math.tanh(x);
      const m = s.index / 100;
      let y = 1 + m * x;
      this.history[i % 31] = x;
      if (s.mod === 'sr') y = Math.sqrt(Math.max(0, y));
      if (s.mod === 'ssb') {
        let q = 0;
        for (let k = -15; k <= 15; k += 2)
          q +=
            ((this.history[(i + 16 - k) % 31] * 2) / (Math.PI * k)) * (0.54 + 0.46 * Math.cos((Math.PI * k) / 15));
        y = Math.hypot(1 + m * this.history[(i + 16) % 31], m * q);
      }
      if (s.mod === 'pass') y = Math.abs(x);
      const v = s.mode === 'audio' ? (this.done ? 0 : s.bias * y) : s.level * amplitude(s, t);
      buf[j] = byte(v, 128);
      this.env[i & 1023] = buf[j] / 128;
      this.time += 1 / s.input;
    }
    return buf;
  }
  trace() {
    const ordered = (a) => Array.from(a, (_, i) => a[(this.cursor + i) & 1023]);
    const wave = ordered(this.scope);
    return [wave, ordered(this.env), spectrum(wave).slice(0, 512)];
  }
}
export function spectrum(xs, ys) {
  const window = (x, i) => x * (0.5 - 0.5 * Math.cos((tau * i) / (xs.length - 1)));
  const { re, im } = fft(xs.map(window), ys?.map(window));
  return Array.from(re, (v, i) => Math.hypot(v, im[i]));
}
export function unpack(b, baseband) {
  const d = new DataView(b.buffer, b.byteOffset, b.length),
    stride = baseband ? 8 : 16;
  if (b.length % stride) throw Error('I/Q');
  return Array.from({ length: b.length / stride }, (_, i) =>
    Array.from({ length: stride / 2 }, (_, j) => d.getInt16(i * stride + 2 * j, true)),
  );
}
export class Capture {
  constructor(s, carrier = nominalHz) {
    this.carrier = carrier;
    this.config = {
      start: s.start,
      step: s.step,
      width: s.width,
      count: s.count,
      continuous: s.continuous,
      baseband: s.baseband,
      enhanced: !!s.enhanced,
    };
    this.rows = [];
    this.total = 0;
    this.first = 0;
    this.origin = null;
  }
  append(packet) {
    const { first, origin, data, flags, count, width, overflow } = packet;
    if (this.broken) return;
    if (
      overflow ||
      first !== this.total >>> 0 ||
      (this.origin !== null && this.origin !== origin) ||
      width !== this.config.width ||
      flags !== 1 + 2 * this.config.baseband + 8 * this.config.enhanced ||
      data.length !== count * (this.config.baseband ? 8 : 16)
    ) {
      this.broken = true;
      throw Error('MIC_DATA: overflow / gap');
    }
    this.origin = origin;
    this.total += count;
    const rows = unpack(data, this.config.baseband);
    if (this.consume) {
      for (const row of rows) this.consume(row);
      return;
    }
    this.rows.push(...rows);
    if (this.rows.length > 73728) {
      this.rows.splice(0, 8192);
      this.first += 8192;
    }
  }
  csv() {
    const { continuous, width, start, step, baseband } = this.config;
    return [
      [
        'first',
        'origin_us',
        'window_us',
        'width',
        'gap',
        ...(baseband ? ['D0', 'D1', 'D2', 'D3'] : ['I0', 'I1', 'I2', 'I3', 'Q0', 'Q1', 'Q2', 'Q3']),
        'carrier_hz',
      ],
      ...this.rows.map((row, i) => [
        this.first + i,
        this.origin,
        this.origin + (1e6 / this.carrier) * (continuous ? (this.first + i) * width : start + i * step),
        width,
        +!!this.broken,
        ...row,
        this.carrier,
      ]),
    ];
  }
}
// Four coplanar receivers. Approximate the outgoing range by the ray from
// the face centre. Reject inconsistent arrivals rather than inventing a depth.
export function locate(paths) {
  const L = paths[centerMic];
  if (!(L > 7)) return null;
  let x,
    y,
    z = (L - 7) / 2;
  for (let k = 0; k < 6; k++) {
    const d0 = (L * L + 49 + 14 * z) / (2 * L);
    let xx = 0,
      yy = 0,
      xy = 0,
      xr = 0,
      yr = 0;
    for (let j = 0; j < 4; j++) {
      if (j === centerMic || !(paths[j] > 0)) continue;
      const [a, b] = microphones[j],
        delta = paths[j] - L;
      if (Math.abs(delta) > Math.hypot(a, b)) return null;
      const rhs = (a * a + b * b - 2 * d0 * delta - delta * delta) / 2;
      xx += a * a;
      xy += a * b;
      yy += b * b;
      xr += a * rhs;
      yr += b * rhs;
    }
    const det = xx * yy - xy * xy;
    if (det < 1) return null;
    x = (yy * xr - xy * yr) / det;
    y = (xx * yr - xy * xr) / det;
    z = Math.sqrt(d0 * d0 - x * x - y * y) - 7;
    if (!(z >= 0)) return null;
  }
  return [x, y, z];
}
function arrivals(rows, traces, peaks, config, lambda, coherent) {
  const { width, start, step } = config;
  // Do not turn the peak of an unresponsive receiver into a range.
  const floor = Math.max(...peaks) * 0.05;
  const phases = [];
  const ranges = traces.map((values, j) => {
    const peak = peaks[j],
      i = values.indexOf(peak);
    if (peak <= floor) return NaN;
    const l = values[i - 1] || 0,
      r = values[i + 1] || 0;
    const offset = i > 0 && i + 1 < values.length ? (l - r) / (2 * (l - 2 * peak + r) || 1) : 0;
    phases[j] = Math.atan2(rows[i][j + 4], rows[i][j]);
    return (start + (i + offset) * step + width / 2) * lambda;
  });
  const ref = ranges[centerMic];
  if (coherent && Number.isFinite(ref))
    for (let j = 0; j < 4; j++) {
      if (!Number.isFinite(ranges[j]) || j === centerMic) continue;
      const fine = (lambda * (phases[j] - phases[centerMic])) / tau;
      ranges[j] = ref + fine + lambda * Math.round((ranges[j] - ref - fine) / lambda);
    }
  return ranges;
}
// For a single TX facing a parallel plane, each RX sees the image of that TX.
// Use the leading half-height crossing, not the pulse-duration-dependent peak.
function mirrorRange({ tx, carrier, config: { start, step, width } }, traces, peaks, speed) {
  const heights = [];
  const floor = Math.max(4, Math.max(...peaks) * 0.1);
  for (const [j, a] of traces.entries()) {
    if (peaks[j] < floor) continue;
    const half = peaks[j] / 2;
    const i = a.findIndex((v) => v >= half);
    if (i < 1 || i === a.length - 1) continue;
    const g = i - 1 + (half - a[i - 1]) / (a[i] - a[i - 1]);
    // Firmware's 95 µs t50 lag refers to the start of a one-cycle gate.
    const us = (start + g * step + (width - 1) / 2) * (1e6 / carrier) - 95;
    const [x, y] = microphones[j];
    const lateral = Math.hypot(tx[0] / 1000 - x, tx[1] / 1000 - y);
    const path = us * speed / 1000;
    if (path > lateral) heights.push((Math.sqrt(path * path - lateral * lateral) - tx[2] / 1000) / 2);
  }
  if (heights.length < 3) return;
  heights.sort((a, b) => a - b);
  const middle = (heights.length - 1) / 2;
  return (heights[Math.floor(middle)] + heights[Math.ceil(middle)]) / 2;
}
export function analyze(c, speed, N = 512, ch = 0, coherent = false, background) {
  const { baseband, continuous, width } = c.config;
  const rows = c.rows.slice(-N),
    n = rows.length;
  if (!continuous && background?.length === n)
    for (let i = 0; i < n; i++) {
      if (background[i].length === rows[i].length) rows[i] = rows[i].map((v, j) => v - background[i][j]);
    }
  if (!n) return null;
  const traces = Array.from({ length: 4 }, (_, i) =>
    rows.map((r) => (baseband ? r[i] : Math.hypot(r[i], r[i + 4]))),
  );
  const result = { traces };
  if (baseband) return result;
  const iq = rows.map((r) => [r[ch], r[ch + 4]]);
  const phases = iq.map(([i, q]) => Math.atan2(q, i));
  const lambda = wavelength(speed, c.carrier);
  let unwrap = 0;
  const displacement = phases.map((a, i) => {
    const d = i ? a - phases[i - 1] : 0;
    unwrap += Math.atan2(Math.sin(d), Math.cos(d));
    return (unwrap * lambda) / (2 * tau);
  });
  Object.assign(result, { phases, displacement, iq });
  if (!continuous) {
    const strength = rows.map((_, i) => traces.reduce((sum, y) => sum + y[i], 0));
    const peak = strength.indexOf(Math.max(...strength));
    if (strength[peak] > 0) {
      const peaks = traces.map((a) => Math.max(...a));
      result.paths = arrivals(rows, traces, peaks, c.config, lambda, coherent);
      const path = result.paths[centerMic];
      if (Number.isFinite(path)) result.tof = (1000 * path) / speed;
      if (c.tx) result.distance = mirrorRange(c, traces, peaks, speed);
      else {
        result.position = locate(result.paths);
        if (Number.isFinite(path)) result.distance = (path - 7) / 2;
      }
      result.strength = strength[peak];
    }
  } else if (n === N) {
    const power = spectrum(
      iq.map((v) => v[0]),
      iq.map((v) => v[1]),
    );
    const peak = power.indexOf(Math.max(...power));
    result.power = [...power.slice(N / 2), ...power.slice(0, N / 2)];
    result.doppler = ((peak >= N / 2 ? peak - N : peak) * c.carrier) / (width * N);
    result.velocity = (result.doppler * lambda) / 2000;
  }
  return result;
}
export function simulatedCapture(s, b, t) {
  const cap = new Capture(s, b.profile.carrier),
    n = s.continuous ? s.fft : s.count,
    distance = s.layout === 'down' ? s.height : s.center[2];
  const [x, y] = s.layout === 'down' ? [0, 0] : s.center;
  const lambda = wavelength(b.speed, b.profile.carrier);
  const delays = microphones.map(
    ([a, d]) => (Math.hypot(x, y, distance) + Math.hypot(x - a, y - d, distance + 7)) / lambda,
  );
  const gain = s.gridPoint ? Math.exp(-((x * x + y * y) / Math.max(1, s.extent ** 2))) : 1;
  for (let i = 0; i < n; i++) {
    const time = t + (i * s.width) / cap.carrier;
    cap.rows.push(
      Array.from({ length: s.baseband ? 4 : 8 }, (_, j) => {
        const delay = delays[j % 4];
        const power = s.continuous
          ? 70
          : 80 *
            gain *
            Math.exp(-(((s.start + i * s.step + s.width / 2 - delay) / Math.max(s.step, s.width)) ** 2));
        const angle = tau * (s.continuous ? 22 * time + 0.08 * Math.sin(12 * time) : delay);
        return Math.round(s.width * power * Math.cos(angle - (j > 3 ? Math.PI / 2 : 0)));
      }),
    );
  }
  cap.origin = 0;
  cap.simulated = true;
  return cap;
}
