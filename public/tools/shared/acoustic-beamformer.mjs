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

export const maxZoomGainDb = 84;

// Half-overlapped short-time beamformer. All channels must be synchronous.
export function createAcousticZoom({ positions = defaultArray, sampleRate = 40000, speed = 343,
  azimuth = 0, elevation = 0, gainDb = 30, suppression = 85 } = {}) {
  const size = 512, hop = size / 2, bins = hop + 1, channels = positions.length;
  if (channels < 2 || !positions.every((p) => p.length === 2 && p.every(Number.isFinite)))
    throw new TypeError('Expected microphone coordinates in millimetres');
  if (!(sampleRate > 0 && speed > 0)) throw new RangeError('Invalid sampling rate or speed');

  const bank = (n) => positions.map(() => new Float64Array(n));
  const input = bank(size), cos = bank(bins), sin = bank(bins), cr = bank(bins), ci = bank(bins);
  const window = Float64Array.from({ length: size }, (_, i) => Math.sin(Math.PI * (i + 0.5) / size));
  const frequency = Float64Array.from({ length: bins }, (_, k) => k * sampleRate / size);
  const band = frequency.map((hz) => {
    const edge = Math.min(16000, sampleRate * 0.46);
    const low = 1 / Math.sqrt(1 + (125 / Math.max(1, hz)) ** 6);
    const high = clamp((edge - hz) / (edge * 0.23), 0, 1);
    return low * high;
  });
  // Shield a small cone around the aim from self-cancellation. Phase
  // error scales with frequency, aperture and sin(angular error).
  const centerX = positions.reduce((sum, [x]) => sum + x, 0) / channels;
  const centerY = positions.reduce((sum, [, y]) => sum + y, 0) / channels;
  const radius2 = positions.reduce((sum, [x, y]) => sum + (x - centerX) ** 2 + (y - centerY) ** 2, 0) / channels;
  const tolerance = frequency.map((hz) => 0.001 + Math.min(0.048,
    radius2 * (2 * Math.PI * hz * Math.sin(5 * Math.PI / 180) / (speed * 1000)) ** 2 / 2));
  const profile = new Float64Array(bins), learnHops = Math.ceil(1.5 * sampleRate / hop);
  let learned = 0;
  const tail = new Float64Array(hop), power = new Float64Array(bins), blocked = new Float64Array(bins);
  const mask = new Float64Array(bins), xr = new Float64Array(channels), xi = new Float64Array(channels);
  const re = new Float64Array(size), im = new Float64Array(size);
  const dc = new Float64Array(channels), energyByChannel = new Float64Array(channels);
  const levels = new Float64Array(channels), weights = new Float64Array(channels), balance = new Float64Array(channels);
  const dcStep = 1 - Math.exp(-2 * Math.PI * 25 / sampleRate);
  const attackDecay = Math.exp(-1 / (0.0015 * sampleRate)), releaseDecay = Math.exp(-1 / (0.075 * sampleRate));
  const maxRise = 10 ** (400 * hop / sampleRate / 20); // +40 dB per 100 ms; cuts take one hop.
  const limits = new Float64Array(hop);
  let cursor = hop, gain = 1, desiredGain = 1, strength = 0, first = true, envelope = 0;

  // Look ahead inside the existing output block, with no additional USB
  // buffering. A common envelope preserves waveform shape at high gain.
  function limit(out) {
    let energy = 0;
    for (let i = 0; i < hop; i++) energy += out[i] ** 2;
    const rms = Math.sqrt(energy / hop) / 0.16;
    let peak = 0;
    for (let i = hop - 1; i >= 0; i--) {
      peak = Math.max(peak * attackDecay, Math.abs(out[i]) / 0.72);
      limits[i] = Math.max(peak, rms);
    }
    const next = Math.min(desiredGain, gain * maxRise);
    const step = (next / gain) ** (1 / hop);
    for (let i = 0; i < hop; i++) {
      gain *= step;
      envelope = Math.max(limits[i], envelope * releaseDecay);
      out[i] *= gain / Math.max(1, envelope * gain);
    }
    gain = next;
    return out;
  }

  const beam = {
    sampleRate,
    get levelsDb() { return Array.from(levels, (p) => 10 * Math.log10(Math.max(1e-12, p))); },
    get reductionDb() { return 20 * Math.log10(Math.max(1, gain * envelope)); },
    get noiseProfile() { return !learned ? 'off' : learned <= learnHops ? 'learning' : 'active'; },
    learnNoise() { profile.fill(0); learned = 1; },
    clearNoise() { learned = 0; },
    setGain(db) {
      if (!Number.isFinite(db)) throw new RangeError('Invalid gain');
      desiredGain = 10 ** (clamp(db, 0, maxZoomGainDb) / 20);
    },
    setSuppression(percent) {
      if (!Number.isFinite(percent)) throw new RangeError('Invalid noise suppression');
      strength = clamp(percent / 100, 0, 1);
    },
    setDirection(az, el = 0) {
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
        cr[c].fill(0);
        ci[c].fill(0);
      }
      power.fill(0);
      blocked.fill(0);
      mask.fill(0);
      learned = 0;
    },
    process(frame) {
      for (let c = 0; c < channels; c++) {
        if (first) dc[c] = frame[c];
        dc[c] += dcStep * (frame[c] - dc[c]);
        const sample = frame[c] - dc[c];
        energyByChannel[c] += sample * sample;
        input[c][cursor] = sample;
      }
      first = false;
      if (++cursor < size) return null;
      cursor = hop;
      let peakPower = 1e-16, second = 0;
      for (let c = 0; c < channels; c++) {
        levels[c] += 0.065 * (energyByChannel[c] / hop - levels[c]);
        second = Math.max(second, Math.min(peakPower, levels[c]));
        peakPower = Math.max(peakPower, levels[c]);
        energyByChannel[c] = 0;
      }
      // A single abnormally hot lane must not boost every quiet channel.
      const reference = channels > 2 && second > 1e-16 ? second : peakPower;
      let mass = 0;
      for (let c = 0; c < channels; c++) {
        const level = levels[c] / reference;
        // Keep inactive lanes out of both the beam and the interference reference.
        weights[c] = clamp((level - 0.00016) / 0.00184, 0, 1) * Math.min(1, 4 / level);
        balance[c] = weights[c] ? Math.min(4, 1 / Math.sqrt(level)) : 0;
        mass += weights[c];
      }
      mass = Math.max(1, mass);
      const spectrum = input.map((row) => {
        for (let i = 0; i < size; i++) re[i] = row[i] * window[i];
        const result = fft(re);
        row.copyWithin(0, hop);
        return result;
      });
      re[0] = re[hop] = 0;
      const n = Math.max(1, mass * (mass - 1));
      const depth = 1 - (1 - strength) ** 2;
      const learning = learned > 0 && learned <= learnHops;
      for (let k = 1; k < hop; k++) {
        let yr = 0, yi = 0;
        for (let c = 0; c < channels; c++) {
          const r = spectrum[c].re[k] * balance[c], i = spectrum[c].im[k] * balance[c];
          xr[c] = r * cos[c][k] - i * sin[c][k];
          xi[c] = r * sin[c][k] + i * cos[c][k];
          yr += weights[c] * xr[c];
          yi += weights[c] * xi[c];
        }
        yr /= mass;
        yi /= mass;

        // The aligned component cancels in every difference. Estimate the
        // cross-spectrum of those references with the delay-and-sum beam.
        let trace = 0, cross = 0, nr = 0, ni = 0;
        const aligned = yr * yr + yi * yi;
        for (let c = 0; c < channels; c++) {
          const r = (xr[c] - yr) * weights[c], i = (xi[c] - yi) * weights[c];
          trace += r * r + i * i;
          cr[c][k] += 0.09 * (r * yr + i * yi - cr[c][k]);
          ci[c][k] += 0.09 * (i * yr - r * yi - ci[c][k]);
          cross += cr[c][k] ** 2 + ci[c][k] ** 2;
          nr += cr[c][k] * r + ci[c][k] * i;
          ni += cr[c][k] * i - ci[c][k] * r;
        }
        power[k] += 0.09 * (aligned - power[k]);
        blocked[k] += 0.09 * (trace - blocked[k]);
        // Regularize the rank-one Wiener canceller for aiming error and
        // mic mismatch. Unlike a frequency cutoff this also rejects low hum.
        const leakage = mass * tolerance[k];
        const guard = clamp((cross / (power[k] ** 2 + 1e-30) / leakage - 1) / 3, 0, 1);
        const denom = blocked[k] + 0.6 * leakage * power[k] + 1e-16;
        const predict = guard * clamp(cross / (denom * power[k] + 1e-30), 0, 1);
        const cancel = Math.min(1, strength * 1.4) * clamp((predict - 0.06) / 0.4, 0, 1) / denom;
        const er = yr - cancel * nr, ei = yi - cancel * ni;

        // For uncorrelated noise the sum of squared differences is (M-1)
        // times the per-mic noise power, while averaging divides it by M.
        const noise = blocked[k] / n;
        const wiener = clamp(1 - 1.55 * noise / (power[k] + 1e-16), 0, 1);
        const attack = clamp(1 - (3 * trace / n + 3 * noise) / (aligned + 1e-16), 0, 1);
        const direct = Math.max(wiener, attack) * (1 - predict) ** 1.5;
        // Optional quiet-room measurement also covers coherent background
        // in the look direction. Store power only, before gain and masking.
        if (learning) profile[k] += aligned / learnHops;
        const stationary = learned > learnHops
          ? clamp(1 - 2 * profile[k] / (Math.max(power[k], 0.3 * aligned) + 1e-16), 0, 1) : 1;
        const target = 1 - depth * (1 - Math.max(0.035, direct * stationary));
        mask[k] += (target > mask[k] ? 0.85 : 0.38) * (target - mask[k]);
        re[k] = re[size - k] = er * band[k] * mask[k];
        im[size - k] = ei * band[k] * mask[k];
        im[k] = -im[size - k];
      }
      if (learning) learned++;
      const render = fft(re, im).re;
      const out = new Float32Array(hop);
      for (let i = 0; i < hop; i++) {
        out[i] = tail[i] + render[i] * window[i] / size;
        tail[i] = render[i + hop] * window[i + hop] / size;
      }
      return limit(out);
    },
  };
  beam.setDirection(azimuth, elevation);
  beam.setGain(gainDb);
  beam.setSuppression(suppression);
  return beam;
}
