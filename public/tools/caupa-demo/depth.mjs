import { microphones, mul, phase, physical, wavelength } from './field.mjs';

// Slant ranges in metres; a single origin at the centre of the TX face.
export const camera = { near: 0.1, split: 2.15, far: 10, radius: 0.4 };
const receivers = microphones.map(([x, y]) => mul([x, y, -7], 0.001));

// 84 = 7 × 12. A Paley H12 in each block makes all twelve command
// vectors orthogonal, even after 8-bit quantization. Scramble column order
// and phase to spread energy over the field instead of steering a pencil beam.
function codes(b, level) {
  let seed = 18;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
  const order = b.profile.coordinates.map((_, i) => i % 12);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const offsets = order.map(() => phase(256 * random() + b.bias));
  return Array.from({ length: 12 }, (_, row) => order.map((col, i) => {
    const plus = !row || !col || [1, 3, 4, 5, 9].includes((col - row + 11) % 11);
    return [phase(offsets[i] + (plus ? 0 : 128)), level];
  }));
}

export function depthPlan(b) {
  if (!(b.speed >= 200 && b.speed <= 500)) throw RangeError('200–500 m/s');
  const { carrier } = b.profile;
  const metres = wavelength(b.speed, b.profile.carrier) / 2000;
  const tx = b.profile.coordinates.map(([x, y, z]) => [x * 1e-6, y * 1e-6, z * 1e-6 - 0.007]);
  function band(near, far, level, pulse) {
    const count = 64, lag = pulse / 2 + 95e-6 * carrier;
    const width = Math.ceil((far - near) / ((count - 2) * metres));
    const start = Math.max(0, Math.round((near + 0.0035) / metres + lag - 1.5 * width));
    const gates = { start, step: width, width, count, pulse, carrier,
      continuous: false, wait: false, baseband: false, calibrated: true, linear: false };
    const frames = codes(b, level);
    // RAW playback adds the saved phase trims once. Only the corresponding
    // acoustic gains and disabled elements belong in the propagation model.
    const gain = physical(frames[0], b, { ...gates, engine: 'rawSeq' })
      .map(([, v]) => Math.sin(v * Math.PI / 256));
    return { near, far, gates, frames, gain, lag, points: [], shots: 0 };
  }
  const { near, split, far } = camera;
  return { ...camera, metres, k: Math.PI / metres, tx, receivers, pitch: 0.002, shots: 0,
    bands: [band(near, split, 24, 8), band(split, far, 36, 16)] };
}
