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
