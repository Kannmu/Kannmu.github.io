import { fft } from './fft.mjs';

export const defaultArray = [
  [-43.305, 24.994],
  [43.298, 24.994],
  [0, 0],
  [-0.004, -49.994],
];

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createDelayAndSum({ positions = defaultArray, sampleRate = 40000, speed = 343, azimuth = 0, elevation = 0 } = {}) {
  if (!Array.isArray(positions) || positions.length < 2 || !positions.every((p) => p.length === 2 && p.every(Number.isFinite)))
    throw new TypeError('positions must contain at least two finite 2D microphone coordinates');
  if (!(sampleRate > 0) || !(speed > 0)) throw new RangeError('sampleRate and speed must be positive');
  const size = 64;
  const history = positions.map(() => new Float32Array(size));
  let cursor = 0, dcIn = new Float64Array(positions.length), dcOut = new Float64Array(positions.length);
  let delays = [];
  const setDirection = (az, el = 0) => {
    if (![az, el].every(Number.isFinite) || Math.abs(az) > 90 || Math.abs(el) > 90) throw new RangeError('direction must be within ±90°');
    const ar = az * Math.PI / 180, er = el * Math.PI / 180;
    const x = Math.sin(ar) * Math.cos(er), y = Math.sin(er);
    const raw = positions.map(([px, py]) => ((px * x + py * y) / (speed * 1000)) * sampleRate);
    const peak = Math.max(...raw);
    delays = raw.map((d) => peak - d);
  };
  setDirection(azimuth, elevation);
  return {
    sampleRate,
    get delays() { return [...delays]; },
    setDirection,
    reset() { history.forEach((h) => h.fill(0)); dcIn.fill(0); dcOut.fill(0); cursor = 0; },
    process(frame) {
      if (!frame || frame.length !== positions.length || !Array.from(frame).every(Number.isFinite)) throw new TypeError('frame must contain one finite sample per microphone');
      let sum = 0;
      for (let ch = 0; ch < history.length; ch++) {
        const x = frame[ch];
        // A one-pole DC blocker removes board offset while keeping speech-band phase intact.
        const y = x - dcIn[ch] + 0.995 * dcOut[ch];
        dcIn[ch] = x; dcOut[ch] = y;
        history[ch][cursor] = y;
        const position = (cursor - delays[ch] + size) % size;
        const i0 = Math.floor(position), f = position - i0;
        const a = history[ch][i0], b = history[ch][(i0 + 1) % size];
        sum += a + (b - a) * f;
      }
      cursor = (cursor + 1) % size;
      return sum / history.length;
    },
    processBlock(frames) {
      const out = new Float32Array(frames.length);
      for (let i = 0; i < frames.length; i++) out[i] = this.process(frames[i]);
      return out;
    },
  };
}

// Half-overlapped short-time beamformer. Steering aligns phase before
// estimating directional signal and using differences as noise references.
export function createAcousticZoom({ positions = defaultArray, sampleRate = 40000, speed = 343,
  azimuth = 0, elevation = 0, gainDb = 30 } = {}) {
  const size = 512, hop = size / 2, bins = hop + 1, channels = positions.length;
  if (channels < 2 || !positions.every((p) => p.length === 2 && p.every(Number.isFinite)))
    throw new TypeError('Expected microphone coordinates in millimetres');
  if (!(sampleRate > 0 && speed > 0)) throw new RangeError('Invalid sampling rate or speed');

  const bank = (n) => positions.map(() => new Float64Array(n));
  const input = bank(size), cos = bank(bins), sin = bank(bins), wr = bank(bins), wi = bank(bins);
  const window = Float64Array.from({ length: size }, (_, i) => Math.sin(Math.PI * (i + 0.5) / size));
  const frequency = Float64Array.from({ length: bins }, (_, k) => k * sampleRate / size);
  const band = frequency.map((hz) => {
    const edge = Math.min(16000, sampleRate * 0.46);
    const low = 1 / Math.sqrt(1 + (100 / Math.max(1, hz)) ** 4);
    const high = clamp((edge - hz) / (edge * 0.23), 0, 1);
    return low * high;
  });
  const tail = new Float64Array(hop), power = new Float64Array(bins), floor = new Float64Array(bins);
  const coherence = new Float64Array(bins), xr = new Float64Array(channels), xi = new Float64Array(channels);
  const re = new Float64Array(size), im = new Float64Array(size);
  const dc = new Float64Array(channels), energyByChannel = new Float64Array(channels);
  const levels = new Float64Array(channels), weights = new Float64Array(channels), balance = new Float64Array(channels);
  const dcStep = 1 - Math.exp(-2 * Math.PI * 75 / sampleRate);
  let cursor = hop, gain = 1, desiredGain = 1;

  const beam = {
    sampleRate,
    get levelsDb() { return Array.from(levels, (p) => 10 * Math.log10(Math.max(1e-12, p))); },
    setGain(db) { desiredGain = 10 ** (clamp(db, 0, 54) / 20); },
    setDirection(az, el) {
      if (![az, el].every(Number.isFinite) || Math.abs(az) > 90 || Math.abs(el) > 90)
        throw new RangeError('direction must be within ±90°');
      const a = az * Math.PI / 180, e = el * Math.PI / 180;
      const x = Math.sin(a) * Math.cos(e), y = Math.sin(e);
      for (let c = 0; c < channels; c++) {
        const seconds = (positions[c][0] * x + positions[c][1] * y) / (speed * 1000);
        for (let k = 0; k < bins; k++) {
          const phase = -2 * Math.PI * frequency[k] * seconds;
          cos[c][k] = Math.cos(phase);
          sin[c][k] = Math.sin(phase);
        }
        wr[c].fill(0);
        wi[c].fill(0);
      }
      coherence.fill(0);
      power.fill(0);
      floor.fill(0);
    },
    process(frame) {
      for (let c = 0; c < channels; c++) {
        dc[c] += dcStep * (frame[c] - dc[c]);
        const sample = frame[c] - dc[c];
        energyByChannel[c] += sample * sample;
        input[c][cursor] = sample;
      }
      if (++cursor < size) return null;
      cursor = hop;
      let peakPower = 1e-16;
      for (let c = 0; c < channels; c++) {
        levels[c] = Math.max(energyByChannel[c] / hop, levels[c] * 0.985);
        peakPower = Math.max(peakPower, levels[c]);
        energyByChannel[c] = 0;
      }
      let mass = 0;
      for (let c = 0; c < channels; c++) {
        const level = levels[c] / peakPower;
        // Keep inactive lanes out of both the beam and the interference reference.
        weights[c] = clamp((level - 0.00016) / 0.00184, 0, 1);
        balance[c] = weights[c] ? Math.min(4, 1 / Math.sqrt(level)) : 0;
        mass += weights[c];
      }
      mass = Math.max(1, mass);
      const spectrum = input.map((row) => {
        const result = fft(row.map((sample, i) => sample * window[i]));
        row.copyWithin(0, hop);
        return result;
      });
      for (let k = 1; k < hop; k++) {
        let yr = 0, yi = 0, energy = 0;
        for (let c = 0; c < channels; c++) {
          const r = spectrum[c].re[k] * balance[c], i = spectrum[c].im[k] * balance[c];
          xr[c] = r * cos[c][k] - i * sin[c][k];
          xi[c] = r * sin[c][k] + i * cos[c][k];
          yr += weights[c] * xr[c];
          yi += weights[c] * xi[c];
          energy += weights[c] * (r * r + i * i);
        }
        yr /= mass;
        yi /= mass;

        const aligned = yr * yr + yi * yi;
        const ratio = clamp(aligned * mass / (energy + 1e-12), 0, 1);
        const spatial = clamp((frequency[k] - 360) / 700, 0, 1);
        // A reference with the coherent look-direction component removed.
        // Limit the weights and freeze adaptation on coherent transients.
        let nr = 0, ni = 0;
        for (let c = 0; c < channels; c++) {
          xr[c] = (xr[c] - yr) * weights[c];
          xi[c] = (xi[c] - yi) * weights[c];
          nr += wr[c][k] * xr[c] + wi[c][k] * xi[c];
          ni += wr[c][k] * xi[c] - wi[c][k] * xr[c];
        }
        const er = yr - spatial * nr, ei = yi - spatial * ni;
        const step = 0.26 * spatial * clamp((0.84 - ratio) / 0.42, 0, 1) /
          (energy - mass * aligned + 0.015 * energy + 1e-9);
        for (let c = 0; c < channels; c++) {
          wr[c][k] = clamp(wr[c][k] * 0.999 + step * (xr[c] * er + xi[c] * ei), -0.65, 0.65);
          wi[c][k] = clamp(wi[c][k] * 0.999 + step * (xi[c] * er - xr[c] * ei), -0.65, 0.65);
        }

        // Incoherent energy includes diffuse reverberation and array self-noise.
        // Use the current frame to keep attacks while tracking the noise floor slowly.
        coherence[k] += 0.25 * (ratio - coherence[k]);
        const direct = clamp((Math.max(ratio, 0.85 * coherence[k]) - 0.24) / 0.6, 0, 1);
        const residual = er * er + ei * ei;
        power[k] += 0.24 * (residual - power[k]);
        if (power[k] < floor[k]) floor[k] += 0.24 * (power[k] - floor[k]);
        else floor[k] += (0.003 - 0.0025 * direct) * (power[k] - floor[k]);
        const texture = 1 - 0.88 * clamp(1.6 * floor[k] / (Math.max(residual, power[k]) + 1e-12), 0, 1);
        const mask = band[k] * Math.max(0.15, texture) * (1 - 0.86 * spatial * (1 - direct) ** 2);
        re[k] = re[size - k] = er * mask;
        im[size - k] = ei * mask;
        im[k] = -im[size - k];
      }
      const render = fft(re, im).re;
      const out = new Float32Array(hop);
      for (let i = 0; i < hop; i++) {
        gain += 0.002 * (desiredGain - gain);
        const sample = gain * (tail[i] + render[i] * window[i] / size);
        const peak = Math.abs(sample);
        out[i] = peak <= 0.55 ? sample : Math.sign(sample) * (0.55 + 0.35 * Math.tanh((peak - 0.55) / 0.35));
        tail[i] = render[i + hop] * window[i + hop] / size;
      }
      return out;
    },
  };
  beam.setDirection(azimuth, elevation);
  beam.setGain(gainDb);
  gain = desiredGain;
  return beam;
}
