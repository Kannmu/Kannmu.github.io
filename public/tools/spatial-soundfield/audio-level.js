// Match active material, not the silence between notes or one-off sounds.
export function kWeighting(rate) {
  const coefficients = (hz, q, shelf = 0) => {
    const k = Math.tan(Math.PI * hz / rate), k2 = k * k, den = 1 + k / q + k2;
    const h = 10 ** (shelf / 20), mid = h ** .499666774155;
    return shelf ? [(h + mid * k / q + k2) / den, 2 * (k2 - h) / den, (h - mid * k / q + k2) / den, 2 * (k2 - 1) / den, (1 - k / q + k2) / den]
      : [1, -2, 1, 2 * (k2 - 1) / den, (1 - k / q + k2) / den];
  };
  return [coefficients(1681.9744509555, .70717523695542, 3.99984385397), coefficients(38.135470876, .500327037323877)];
}

const TARGET = 10 ** (-19 / 20);

export function levelGain(rms, peak = 0, target = TARGET) {
  // Leave silence alone and bound makeup. Paths without their own peak guard pass a peak.
  return rms > .00018 ? Math.min(target / rms, .95 / peak, 24) : 1;
}

export function measureLevel(channels, rate, cutoff = Infinity) {
  const [sh, hp] = kWeighting(rate);
  const tone = 1 - Math.exp(-2 * Math.PI * Math.min(cutoff, rate * .46) / rate);
  const frames = channels[0].length, span = Math.max(1, Math.round(rate * .10));
  const powers = new Float64Array(Math.ceil(frames / span));
  let peak = 0;
  for (const data of channels) {
    let s1 = 0, s2 = 0, h1 = 0, h2 = 0, low = 0;
    for (let block = 0, start = 0; start < frames; block++, start += span) {
      const end = Math.min(start + span, frames);
      let power = 0;
      for (let i = start; i < end; i++) {
        const x = data[i];
        peak = Math.max(peak, Math.abs(x));
        if (cutoff !== Infinity) low += tone * (x - low); else low = x;
        const a = low * sh[0] + s1;
        s1 = low * sh[1] - a * sh[3] + s2; s2 = low * sh[2] - a * sh[4];
        const b = a + h1;
        h1 = -2 * a - b * hp[3] + h2; h2 = a - b * hp[4];
        power += b * b;
      }
      powers[block] += power / ((end - start) * channels.length);
    }
  }
  const meanAbove = (threshold) => {
    let sum = 0, count = 0;
    for (const power of powers) if (power > threshold) { sum += power; count++; }
    return count ? sum / count : 0;
  };
  const absoluteGate = 10 ** (-70 / 10);
  const rms = Math.sqrt(meanAbove(Math.max(absoluteGate, meanAbove(absoluteGate) * .1)));
  return { rms, peak };
}

// Linked soft knee: preserve the stereo image and don't turn down a whole loop for one click.
export function recordingPeakGain(peak) {
  if (peak <= .7) return 1;
  const excess = peak - .7;
  return (.7 + excess / (1 + excess / .35)) / peak;
}

export function binauralGain(left, right, rate) {
  const response = (freq, [b0, b1, b2, a1, a2]) => {
    const w = 2 * Math.PI * freq / rate;
    const real = Math.cos(w), imag = Math.sin(w), real2 = Math.cos(2 * w), imag2 = Math.sin(2 * w);
    return ((b0 + b1 * real + b2 * real2) ** 2 + (b1 * imag + b2 * imag2) ** 2)
      / ((1 + a1 * real + a2 * real2) ** 2 + (a1 * imag + a2 * imag2) ** 2);
  };
  const [sh, hp] = kWeighting(rate);
  const power = (freq) => response(freq, sh) * response(freq, hp);
  // A sine has RMS 1/√2. The spatial path then halves its normalized emitter signal.
  return .5 * levelGain(Math.sqrt((power(left) + power(right)) / 4), 1);
}

// Rendered at the neutral tone, default event density and equal distance. Static
// trim keeps swells, pauses and transients intact; the mix still guards peaks.
export const SYNTH_GAIN = Object.freeze({
  'felt-piano': 4.02, 'ambient-pad': 2, cello: 2.7, 'wind-chime': 2.66, 'singing-bowl': 5.29, 'music-box': 3.33, 'warm-drone': .85,
  vinyl: 4.54, drizzle: 2, 'forest-rain': 1.68, downpour: 1.99, 'window-rain': 1.68, 'tin-rain': 1.77, 'leaf-rain': 1.69,
  'distant-thunder': 4.88, creek: 1.79, ocean: 4.17, 'deep-bubbles': 3.71,
  breeze: 4.7, 'pine-wind': 5.53, 'bamboo-wind': 4.31, 'meadow-wind': 4.8, campfire: 6.05, fireplace: 7.21,
  'forest-birds': 4.49, crickets: 7.99, frogs: 4.85, snow: 10.59, espresso: 5.22, library: 9.24, writing: 8.32,
  keyboard: 6.78, clock: 9.53, purr: 1.31, fan: 4.77, heater: 6.1,
  'night-train': 4.87, 'high-speed': 4.06, aircraft: 3.32, traffic: 3.69, metro: 4.61, foghorn: 4.05, tram: 4.88,
  'white-noise': .51, 'pink-noise': .83, 'brown-noise': 1.51, 'green-noise': .85, 'violet-noise': .59,
  spaceship: 1.36, nebula: 1.8, aurora: 1.71, 'cyber-rain': 2.69, 'tent-rain': 4.97, waterfall: 1.4,
  underwater: 3.76, snowstorm: 3.37, 'tea-kettle': 3.55, 'wood-creak': 8.13, 'study-room': 10.78, dryer: 6.79,
  kalimba: 2.04, harp: 2.63, rhodes: 3.09,
});
