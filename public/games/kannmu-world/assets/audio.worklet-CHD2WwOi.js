// Procedural audio uses fixed, bounded voices and preserves filter state between render quanta.
const SR = sampleRate, TAU = 2 * Math.PI, LIMIT = 10 ** (-1 / 20);
const clamp = (v, lo = 0, hi = 1) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
const coefficient = seconds => 1 - Math.exp(-1 / (seconds * SR));
const GROUP_PERIODS = [7.3, 9.7, 6.1, 10.9];
const MAX_THUNDER_WINDOWS = 8 * 3 * (64 + 5 + 2);
const SOUND_SPEED = 343; // metres/s, agrees with acoustic.ts and the visual scene's metre units
const WINDOW_STEPS = 256, ENV_STRIDE = Math.max(1, Math.round(SR / 1500)), PEAK_TIME = .24;
const phaseAt = u => u < PEAK_TIME ? u / (2 * PEAK_TIME) : .5 + (u - PEAK_TIME) / (2 * (1 - PEAK_TIME));
const RAISED = Float64Array.from({ length: WINDOW_STEPS + 1 }, (_, i) => .5 - .5 * Math.cos(TAU * phaseAt(i / WINDOW_STEPS)));
const INTEGRAL = Float64Array.from({ length: WINDOW_STEPS + 1 }, (_, i) => {
  const u = i / WINDOW_STEPS;
  const slope = u < PEAK_TIME ? 2 * PEAK_TIME : 2 * (1 - PEAK_TIME);
  return .5 * (u - slope * Math.sin(TAU * phaseAt(u)) / TAU);
});
// Only a combined downpour and gale needs extra headroom; calm surf/rain keep their level.
const squall = frame => clamp((clamp(frame.rain) - .25) / .75) * clamp((clamp(frame.wind?.speed, 0, 35) - 8) / 22);

class Pink {
  constructor(seed) { this.seed = seed; this.b = new Float64Array(7); }
  uniform() {
    let x = this.seed;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this.seed = x;
    return (x >>> 0) / 4294967296;
  }
  next() {
    const w = this.uniform() * 2 - 1, b = this.b;
    b[0] = .99886 * b[0] + w * .0555179; b[1] = .99332 * b[1] + w * .0750759; b[2] = .969 * b[2] + w * .153852;
    b[3] = .8665 * b[3] + w * .3104856; b[4] = .55 * b[4] + w * .5329522; b[5] = -.7616 * b[5] - w * .016898;
    const pink = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + w * .5362) * .16;
    b[6] = w * .115926;
    return pink;
  }
}

// Butterworth high-pass followed by low-pass, with two delay states per section.
class Section {
  constructor() { this.z1 = 0; this.z2 = 0; this.a1 = 0; this.a2 = 0; this.b0 = 1; this.b1 = 0; this.b2 = 0; }
  tune(hz, hp) {
    const k = Math.tan(Math.PI * Math.min(hz, SR * .44) / SR), d = 1 / (1 + Math.SQRT2 * k + k * k);
    this.b0 = hp ? d : k * k * d;
    this.b1 = (hp ? -2 : 2) * this.b0;
    this.b2 = this.b0; this.a1 = 2 * (k * k - 1) * d; this.a2 = (1 - Math.SQRT2 * k + k * k) * d;
  }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
}
class Band {
  constructor(lo, hi) { this.hp = new Section(); this.lp = new Section(); this.hp.tune(lo, true); this.lp.tune(hi, false); }
  run(x) { return this.lp.run(this.hp.run(x)); }
}

class WaterVoice {
  constructor(i) {
    this.pink = new Pink(0x75653 + 98731 * i);
    this.surf = new Band(45, 220);
    this.froth = new Band(350, 2900);
    this.rain = new Pink(0x45f78 + 35793 * i);
    this.curtain = new Band(500, 5100);
    this.poolBand = new Band(210, 2300);
    this.slapBand = new Band(135, 1700);
    this.backwash = new Band(145, 1280);
    this.swashMemory = 0; this.drainGain = 0;
    this.low = 0; this.high = 0; this.wet = 0; this.pool = 0;
    this.reefTime = 0; this.reefAmplitude = 0; this.prevFoam = 0; this.reefWait = 0;
    this.delay = new Float32Array(Math.ceil(.17 * SR));
    this.tap1 = Math.round(SR * (.026 + .005 * i));
    this.tap2 = Math.round(SR * (.060 + .008 * i));
    this.tap3 = Math.round(SR * (.114 + .008 * i));
    this.head = 0;
    this.drops = Array.from({ length: 6 }, () => ({ age: 0, n: 0, amp: 0, phase: 0, w: 0 }));
  }
  poolSpace(input) {
    const delay = this.delay, at = this.head, end = delay.length;
    const echo = .49 * delay[(end + at - this.tap1) % end] - .29 * delay[(end + at - this.tap2) % end] + .23 * delay[(end + at - this.tap3) % end];
    delay[at] = this.poolBand.run(input) + echo * .35;
    this.head = (at + 1) % end;
    return echo;
  }
}

function sectionEnvelope(t, attack, decay, end) {
  if (t <= 0 || t >= end) return 0;
  const tail = Math.min(1, (end - t) / (end * .24));
  return Math.min(1, t / attack) * Math.exp(-t / decay) * tail * tail;
}

// C1 cell gate: Hann source convolved with a box approximation of the cell's
// distance arrival density. Its support is [near/c, far/c + width], not a pulse
// artificially moved towards its neighbour. For a tangential/point cell use the
// zero-width limit. Normalization preserves area as the arrival interval grows.
function tableAt(table, u) {
  if (u <= 0) return table[0];
  if (u >= 1) return table[WINDOW_STEPS];
  const at = u * WINDOW_STEPS, i = at | 0;
  return table[i] + (table[i + 1] - table[i]) * (at - i);
}

function noiseAt(seed) {
  let x = Math.imul(seed ^ (seed >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function transmission(metres, dbPerMetre) {
  return 430 / Math.hypot(430, metres) * Math.exp(-Math.LN10 / 20 * dbPerMetre * metres);
}

function lateral(point, eye, rx, ry, rz) {
  const dx = point[0] - eye[0], dy = point[1] - eye[1], dz = point[2] - eye[2];
  return (rx * dx + ry * dy + rz * dz) / (Math.hypot(dx, dy, dz) || 1);
}

class ThunderWindow {
  constructor(start, far, width, point, sub, roll, texture) {
    this.start = start; this.end = Math.ceil(far + width);
    this.width = width; this.span = far - start;
    this.spread = this.span / width;
    this.point = point; this.sub = sub; this.roll = roll; this.texture = texture;
    this.pan = null;
  }
  envelope(sample) {
    const u = (sample - this.start) / this.width;
    return this.spread < .0001 ? tableAt(RAISED, u - .5 * this.spread)
      : (tableAt(INTEGRAL, u) - tableAt(INTEGRAL, u - this.spread)) / this.spread;
  }
  render(jumps, slopes, clock, length, pan, spatial) {
    const from = Math.max(0, Math.ceil(this.start - clock)), end = Math.min(length, this.end - clock);
    if (from >= end) return;
    this.pan = !spatial || this.pan === null ? pan : this.pan + (pan - this.pan) * .30;
    const l = this.pan, dunk = .47 * l, shade = .91 * l, chest = .18 * l;
    const sl = this.sub * Math.sqrt((1 - chest) * .5), sr = this.sub * Math.sqrt((1 + chest) * .5);
    const rl = this.roll * Math.sqrt((1 - dunk) * .5), rr = this.roll * Math.sqrt((1 + dunk) * .5);
    const hl = this.texture * Math.sqrt((1 - shade) * .5), hr = this.texture * Math.sqrt((1 + shade) * .5);
    const total = this.sub + this.roll, bearing = total * l;
    // Accumulate only changes of envelope slope at the interpolation knots.
    // The sample loop integrates once for all cells, not once per overlapping cell.
    let a = this.envelope(clock + from), previous = 0;
    addGates(jumps, from, a, sl, sr, rl, rr, hl, hr, bearing, total);
    for (let j = from; j < end;) {
      const stop = Math.min(end, j + ENV_STRIDE);
      const b = this.envelope(clock + stop), slope = (b - a) / (stop - j);
      addGates(slopes, j, slope - previous, sl, sr, rl, rr, hl, hr, bearing, total);
      previous = slope; a = b; j = stop;
    }
    if (end < length) {
      addGates(jumps, end, -a, sl, sr, rl, rr, hl, hr, bearing, total);
      addGates(slopes, end, -previous, sl, sr, rl, rr, hl, hr, bearing, total);
    }
  }
}

function addGates(g, at, v, sl, sr, rl, rr, hl, hr, bearing, total) {
  g[0][at] += v * sl; g[1][at] += v * sr; g[2][at] += v * rl; g[3][at] += v * rr;
  g[4][at] += v * hl; g[5][at] += v * hr; g[6][at] += v * bearing; g[7][at] += v * total;
}

function integrateGates(jumps, slopes, length) {
  for (let k = 0; k < jumps.length; k++) {
    const gate = jumps[k], delta = slopes[k];
    let value = 0, slope = 0;
    for (let j = 0; j < length; j++) {
      value += gate[j]; slope += delta[j];
      gate[j] = value; value += slope;
    }
  }
}

const N_EDGE = coefficient(1 / (TAU * 410));
class ThunderCrack {
  constructor(start, point, width, gain) {
    this.start = start; this.end = Math.ceil(start + width);
    this.point = point; this.width = width; this.gain = gain; this.low = 0;
  }
  render(out, clock, length, pan, bearing, total) {
    const from = Math.max(0, Math.ceil(this.start - clock)), end = Math.min(length, this.end - clock);
    if (from >= end) return;
    const p = .96 * pan, left = this.gain * Math.sqrt((1 - p) * .5), right = this.gain * Math.sqrt((1 + p) * .5);
    for (let j = from; j < end; j++) {
      const u = (clock + j - this.start) / this.width;
      const edge = Math.min(1, u / .13, (1 - u) / .16);
      const n = (1 - 2 * u) * edge * edge * (3 - 2 * edge);
      this.low += N_EDGE * (n - this.low);
      const tail = Math.min(1, (1 - u) / .16);
      const high = (n - this.low) * tail * tail * (3 - 2 * tail);
      out[9][j] += high * left; out[10][j] += high * right;
      const level = Math.abs(high) * this.gain;
      bearing[j] += level * pan; total[j] += level;
    }
  }
}

// Four orthogonal Hadamard feedback paths. Each delay loses 60 dB after 5.8 s
// of undamped propagation, independent of how often the wave traverses that path.
// A positive lowpass shelf can only lower loop gain, making short HF decay stable.
class ThunderSpace {
  constructor() {
    this.lines = [.0437, .0611, .0799, .1073].map(seconds => new Float32Array(Math.round(SR * seconds)));
    this.index = new Uint32Array(4);
    this.low = new Float64Array(4);
    this.feedback = this.lines.map(line => 10 ** (-3 * line.length / SR / 5.8));
    // Asymmetric output taps reuse the feedback buffers without feeding back
    // through the stereo decode. Neither ear gets an inverted copy of the other.
    this.taps = [.0071, .0133, .0181, .0227].map(seconds => Math.max(1, Math.round(SR * seconds)));
    this.damping = coefficient(1 / (TAU * 1300));
  }
  clear() {
    for (const line of this.lines) line.fill(0);
    this.index.fill(0); this.low.fill(0);
  }
  run(left, right, outL, outR, j, spatial) {
    const [a, b, c, d] = this.lines, at = this.index, low = this.low, g = this.feedback;
    const A = a[at[0]], B = b[at[1]], C = c[at[2]], D = d[at[3]];
    low[0] += this.damping * (A - low[0]); low[1] += this.damping * (B - low[1]);
    low[2] += this.damping * (C - low[2]); low[3] += this.damping * (D - low[3]);
    const ab = (.75 * A + .25 * low[0]) * g[0], ba = (.75 * B + .25 * low[1]) * g[1];
    const cd = (.75 * C + .25 * low[2]) * g[2], dc = (.75 * D + .25 * low[3]) * g[3];
    const p = ab + ba, q = ab - ba, r = cd + dc, s = cd - dc;
    const mid = (left + right) * .23, side = (left - right) * .23;
    a[at[0]] = .5 * (p + r) + mid + side; b[at[1]] = .5 * (q + s) + mid - side;
    c[at[2]] = .5 * (p - r) - mid + side; d[at[3]] = .5 * (q - s) - mid - side;
    const l = .38 * (A - B + c[(at[2] + this.taps[2]) % c.length] + d[(at[3] + this.taps[3]) % d.length]);
    const h = .38 * (a[(at[0] + this.taps[0]) % a.length] + b[(at[1] + this.taps[1]) % b.length] - C + D);
    if (++at[0] === a.length) at[0] = 0;
    if (++at[1] === b.length) at[1] = 0;
    if (++at[2] === c.length) at[2] = 0;
    if (++at[3] === d.length) at[3] = 0;
    outL[j] = spatial ? l : .5 * (l + h); outR[j] = spatial ? h : .5 * (l + h);
  }
}

// Stereo-linked soft saturation; compress the pressure without steering the source.
function saturatePair(out, index, j, left, right) {
  const gain = 1 / (1 + .55 * Math.max(Math.abs(left), Math.abs(right)));
  out[index][j] = left * gain; out[index + 1][j] = right * gain;
}

// Fractional delay of only the far ear: preserves geometric near-ear onset.
// The envelopes provide a power-weighted bearing for overlapping cell bands.
class ThunderHead {
  constructor() {
    const size = 2 ** Math.ceil(Math.log2(SR * .00068 + 2));
    this.lines = Array.from({ length: 6 }, () => new Float32Array(size));
    this.at = 0; this.mask = size - 1; this.pan = 0;
    this.smooth = coefficient(.004);
  }
  run(out, j, pan, spatial) {
    this.pan += (pan - this.pan) * this.smooth;
    const delay = spatial ? .00065 * SR * Math.abs(this.pan) : 0;
    const far = this.pan >= 0 ? 0 : 1;
    const read = this.at - delay, a = Math.floor(read), f = read - a;
    for (let k = 0; k < 6; k++) {
      const line = this.lines[k], bus = out[9 + k];
      line[this.at] = bus[j];
      if ((k & 1) === far && delay > 0) bus[j] = line[a & this.mask] * (1 - f) + line[(a + 1) & this.mask] * f;
    }
    this.at = (this.at + 1) & this.mask;
  }
  clear() { for (const line of this.lines) line.fill(0); this.pan = 0; }
}

class KannmuAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = null;
    this.clock = 0;
    this.voices = Array.from({ length: 4 }, (_, i) => new WaterVoice(i));
    this.dc = new Float64Array(17);
    this.wind = new Pink(985411);
    this.body = new Band(70, 320);
    this.air = new Band(300, 900);
    this.windGain = 0; this.gustGain = 0; this.duck = 0; this.ambienceGain = 1;
    this.pending = []; this.nextWindow = 0;
    this.active = [];
    this.space = new ThunderSpace(); this.spaceEnd = 0;
    this.head = new ThunderHead(); this.headEnd = 0;
    this.thunderNoise = new Pink(0x5847b59);
    this.sub = new Band(28, 85);
    this.subSlope = new Band(28, 85);
    this.roll = new Band(70, 320);
    this.texture = new Band(290, 2550);
    this.gates = Array.from({ length: 8 }, () => new Float64Array(128));
    this.slopes = Array.from({ length: 8 }, () => new Float64Array(128));
    this.crackBearing = new Float64Array(128); this.crackLevel = new Float64Array(128);
    this.seen = new Set();
    this.port.onmessage = event => {
      if (event.data.type === 'frame') { this.frame = event.data.frame; this.schedule(this.frame); }
      else if (event.data.type === 'reset') {
        this.frame = null; this.pending.length = this.nextWindow = this.active.length = 0;
        this.space.clear(); this.head.clear(); this.spaceEnd = this.headEnd = 0;
        this.duck = 0; this.ambienceGain = 1; this.dc.fill(0); this.seen.clear();
      }
    };
  }
  schedule(frame) {
    if (!frame.lightning?.length) return;
    const priority = 1 + 1.35 * squall(frame), air = frame.absorption;
    if (this.nextWindow) { this.pending.splice(0, this.nextWindow); this.nextWindow = 0; }
    const room = () => this.pending.length + this.active.length < MAX_THUNDER_WINDOWS;
    for (const event of frame.lightning) {
      if (this.seen.has(event.id)) continue;
      this.seen.add(event.id);
      if (this.seen.size > 64) this.seen.delete(this.seen.values().next().value);
      for (let k = 0; k < event.strokes.length; k++) {
        const stroke = event.strokes[k], strike = event.energy * stroke.strength * priority;
        if (!(strike > 0)) continue;
        const zero = this.clock + SR * (stroke.delay - event.age);
        for (const kink of event.kinks) {
          if (!room()) break;
          const start = zero + SR * kink.distance / SOUND_SPEED;
          const width = SR * (.0028 + .0021 * clamp(kink.distance / 850));
          const gain = (1.4 + 2.45 * kink.bend) * strike * transmission(kink.distance, air[3]);
          if (start + width > this.clock) this.pending.push(new ThunderCrack(start, kink.position, width, gain));
        }
        for (let i = 0; i < event.cells.length && room(); i++) {
          const cell = event.cells[i], start = zero + SR * cell.near / SOUND_SPEED, far = zero + SR * cell.far / SOUND_SPEED;
          const arc = 8 * cell.arc, knot = arc | 0, u = arc - knot, v = u * u * (3 - 2 * u);
          const seed = event.id * 48017 + k * 8339;
          // Shared stroke, interpolated regional timing, then a smaller local term.
          const group = noiseAt(seed + knot * 137) * (1 - v) + noiseAt(seed + (knot + 1) * 137) * v;
          const local = noiseAt(seed + i * 8357 + 197);
          const width = SR * (.018 + .027 * (.74 * group + .26 * local));
          if (far + width <= this.clock) continue;
          const d = .5 * (cell.near + cell.far);
          const gain = 84 * strike * cell.weight * (.64 + .47 * group + .20 * local);
          this.pending.push(new ThunderWindow(start, far, width, cell.position,
            1.16 * gain * transmission(d, air[0]), 1.28 * gain * transmission(d, air[1]), .62 * gain * transmission(d, air[2])));
        }
      }
    }
    this.pending.sort((a, b) => a.start - b.start);
  }
  renderThunder(out, n, frame) {
    const clock = this.clock, end = clock + n, active = this.active;
    let next = this.nextWindow;
    while (next < this.pending.length && this.pending[next].start < end) {
      const window = this.pending[next++];
      if (window.end > clock) active.push(window);
    }
    this.nextWindow = next;
    if (next === this.pending.length) { this.pending.length = this.nextWindow = 0; }
    let hasDirect = false;
    const spatial = frame.spatial !== false;
    if (active.length) {
      hasDirect = true;
      if (n > this.gates[0].length) {
        this.gates = Array.from({ length: 8 }, () => new Float64Array(n));
        this.slopes = Array.from({ length: 8 }, () => new Float64Array(n));
        this.crackBearing = new Float64Array(n); this.crackLevel = new Float64Array(n);
      }
      const gates = this.gates, slopes = this.slopes, eye = frame.listener;
      for (let k = 0; k < gates.length; k++) { gates[k].fill(0, 0, n); slopes[k].fill(0, 0, n); }
      this.crackBearing.fill(0, 0, n); this.crackLevel.fill(0, 0, n);
      const fw = frame.forward ?? [0, 0, -1], up = frame.up ?? [0, 1, 0];
      let x = fw[1] * up[2] - fw[2] * up[1], y = fw[2] * up[0] - fw[0] * up[2], z = fw[0] * up[1] - fw[1] * up[0];
      const norm = Math.hypot(x, y, z) || 1;
      x /= norm; y /= norm; z /= norm;
      let keep = 0;
      for (const window of active) {
        const pan = spatial ? clamp(lateral(window.point, eye, x, y, z), -1, 1) : 0;
        if (window instanceof ThunderCrack) window.render(out, clock, n, pan, this.crackBearing, this.crackLevel);
        else window.render(gates, slopes, clock, n, pan, spatial);
        if (window.end > end) active[keep++] = window;
      }
      integrateGates(gates, slopes, n);
      active.length = keep;
      this.spaceEnd = end + Math.ceil(8 * SR);
      this.headEnd = end + Math.ceil(.001 * SR);
    }
    if (clock >= this.spaceEnd) return;
    const [sl, sr, rl, rr, hl, hr, bearing, total] = this.gates;
    const head = clock < this.headEnd;
    for (let j = 0; j < n; j++) {
      if (hasDirect) {
        const noise = this.thunderNoise.next();
        // The narrow body band has extra stop-band rejection. Its polarity
        // compensates for the band equations' opposite phase across 70–85 Hz.
        const low = -1.32 * this.sub.run(this.subSlope.run(noise));
        const roll = this.roll.run(noise), high = this.texture.run(noise + .18 * roll);
        saturatePair(out, 9, j, out[9][j] + high * hl[j], out[10][j] + high * hr[j]);
        saturatePair(out, 11, j, low * sl[j], low * sr[j]);
        saturatePair(out, 13, j, roll * rl[j], roll * rr[j]);
      }
      if (head) {
        const level = hasDirect ? total[j] + this.crackLevel[j] : 0;
        const p = level > 1e-8 ? (bearing[j] + this.crackBearing[j]) / level : this.head.pan;
        this.head.run(out, j, p, spatial);
      }
      const left = .30 * out[9][j] + .73 * out[11][j] + out[13][j];
      const right = .30 * out[10][j] + .73 * out[12][j] + out[14][j];
      this.space.run(left, right, out[15], out[16], j, spatial);
    }
    if (end >= this.spaceEnd) { this.space.clear(); this.head.clear(); }
  }
  process(_inputs, outputs) {
    const out = outputs[0];
    if (!out?.length) return true;
    const n = out[0].length;
    for (const channel of out) channel.fill(0);
    const f = this.frame;
    if (!f || out.length < 17) { this.clock += n; return true; }
    const t = this.clock / SR, slow = coefficient(.075), rain = clamp(f.rain), energy = clamp(f.waves);
    const shore = clamp(f.shore ?? .55), shelter = clamp(f.shelter), pool = clamp(f.pool), reef = clamp(f.reef);
    const rainLevel = .33 * rain ** .79;
    const swashTime = 1 - Math.exp(-n / (SR * .68)), retreatSmooth = coefficient(.19);
    for (let k = 0; k < 4; k++) {
      const v = this.voices[k], probe = f.probes?.[k];
      const foam = clamp(probe?.foam), depth = clamp(probe?.depth, 0, 100), h = clamp(probe?.height, -4, 4);
      const group = clamp(.45 + .37 * Math.sin(TAU * t / GROUP_PERIODS[k] + k * 1.93) + .15 * Math.sin(TAU * t / (10.83 - k * .93) + k) + .075 * h);
      const low = (.035 + .54 * energy) * (.34 + .99 * group) * (1 - .91 * shelter);
      // A retreat is shallow, wet and falling; a dry probe or deep offshore
      // point cannot create this sand/gravel hiss. The slower state lags crests.
      const swash = .70 * group + .14 * h + .16 * foam;
      v.swashMemory += (swash - v.swashMemory) * swashTime;
      const shallow = clamp(depth / .14) * (1 - clamp((depth - .17) / 1.16));
      const drain = .58 * clamp((v.swashMemory - swash) * 2.8) * shallow * shore * (1 - shelter) * (.39 + .61 * energy);
      const wash = (.018 + .28 * energy) * (.22 + shore * .78 + foam) * (.18 + 1.9 * group ** 2) * (1 - .95 * shelter) * (1 + .17 / (1 + depth));
      v.froth.lp.tune(1900 + 1600 * clamp(foam + .5 * group), false);
      v.reefWait = Math.max(0, v.reefWait - n / SR);
      const impact = clamp((foam - v.prevFoam) * 2.5) + .12 * foam;
      if (reef > .025 && v.reefWait === 0 && (impact > .14 || foam > .08 && v.pink.uniform() < n / SR * (.24 + 3.8 * foam * group))) {
        v.reefTime = 0;
        v.reefAmplitude = reef * (.15 + .40 * foam + .32 * clamp(impact)) * (.44 + .56 * energy);
        v.reefWait = .21 + v.pink.uniform() * .52;
      }
      v.prevFoam += (foam - v.prevFoam) * Math.min(1, n / SR * 5.5);
      for (let j = 0; j < n; j++) {
        const x = v.pink.next();
        v.low += (low - v.low) * slow; v.high += (wash - v.high) * slow; v.wet += (rainLevel - v.wet) * slow;
        v.pool += (pool - v.pool) * slow;
        const froth = v.froth.run(x);
        let sea = v.surf.run(x) * v.low + froth * v.high;
        v.drainGain += (drain - v.drainGain) * retreatSmooth;
        if (v.drainGain > .0001) sea += v.backwash.run(x) * v.drainGain;
        if (v.reefAmplitude > 0) {
          const a = v.reefTime;
          const env = sectionEnvelope(a, .004, .052, .24);
          const slap = v.slapBand.run(x) + .18 * Math.sin(TAU * (108 * a - 64 * a * a));
          sea += v.reefAmplitude * env * slap;
          v.reefTime += 1 / SR;
          if (v.reefTime >= .24) v.reefAmplitude = 0;
        }
        let drops = v.curtain.run(v.rain.next()) * v.wet;
        if (v.rain.uniform() < rain * 13 / SR) {
          for (const d of v.drops) if (d.age >= d.n) {
            d.age = 0; d.phase = 0; d.n = Math.floor(SR * (.011 + .018 * v.rain.uniform()));
            const radius = .00083 + .0024 * v.rain.uniform();
            d.w = Math.sqrt(3 * 1.4 * 101325 / 1000) / (radius * SR); d.amp = .016 + .045 * v.rain.uniform();
            break;
          }
        }
        for (const d of v.drops) if (d.age < d.n) {
          const u = d.age / d.n, attack = Math.min(1, d.age / (SR * .001));
          drops += d.amp * Math.sin(d.phase) * attack * attack * (3 - 2 * attack) * Math.exp(-4.7 * u) * (1 - u) ** 2;
          d.phase += d.w * (1 + .35 * u); d.age++;
        }
        const lap = froth * v.pool * (.045 + .12 * group) * (.53 + .47 * foam);
        if (v.pool > .001) sea += lap + v.pool * v.poolSpace((lap + .19 * drops) * 2.2);
        out[k][j] = sea;
        out[4 + k][j] = drops;
      }
    }
    const wind = f.wind || {}, speed = clamp(wind.speed, 0, 35), occlusion = clamp(wind.occlusion);
    const gust = clamp(.48 + .25 * Math.sin(t * .63) + .14 * Math.sin(t * 1.13) + .18 * clamp(wind.gust));
    const windTarget = speed / 25 * (.19 + .23 * gust) * (1 - .66 * occlusion);
    this.body.lp.tune(230 + 90 * gust, false);
    this.air.lp.tune(410 + (1 - occlusion) * (250 + 240 * gust), false);
    for (let j = 0; j < n; j++) {
      this.windGain += (windTarget - this.windGain) * slow;
      this.gustGain += (this.windGain * (.18 + .5 * gust) * (1 - .75 * occlusion) - this.gustGain) * slow;
      const x = this.wind.next();
      out[8][j] = this.body.run(x) * this.windGain + this.air.run(x) * this.gustGain;
    }
    this.renderThunder(out, n, f);
    // Sidechain the entire ambience bus from the summed thunder, not each stem in isolation.
    const attack = coefficient(.008), release = coefficient(.31);
    const reserve = 1 - .36 * squall(f);
    for (let j = 0; j < n; j++) {
      let left = 0, right = 0;
      for (let k = 9; k < 17; k += 2) { left += Math.abs(out[k][j]); right += Math.abs(out[k + 1][j]); }
      const detector = Math.min(1, 5.1 * Math.max(left, right));
      this.duck += (detector - this.duck) * (detector > this.duck ? attack : release);
      this.ambienceGain += (reserve - this.ambienceGain) * slow;
      for (let k = 0; k < 9; k++) out[k][j] *= this.ambienceGain * (1 - (k < 4 ? .62 : .83) * this.duck);
    }
    for (let k = 0; k < out.length; k++) {
      let dc = this.dc[k];
      for (let j = 0; j < n; j++) {
        const x = Number.isFinite(out[k][j]) ? out[k][j] : 0;
        dc += .00055 * (x - dc);
        const y = x - dc;
        out[k][j] = Math.min(LIMIT, Math.max(-LIMIT, y));
      }
      this.dc[k] = dc;
    }
    this.clock += n;
    return true;
  }
}

// Final, stereo-linked -1 dBFS limiter after all panners, filters and master controls.
// A single gain preserves direction even when a peak arrives in only one ear.
class KannmuLimiter extends AudioWorkletProcessor {
  constructor() { super(); this.gain = 1; this.release = coefficient(.092); }
  process(inputs, outputs) {
    const input = inputs[0], output = outputs[0];
    if (!output?.length) return true;
    for (let j = 0; j < output[0].length; j++) {
      let peak = 0;
      for (const channel of input ?? []) if (Number.isFinite(channel[j])) peak = Math.max(peak, Math.abs(channel[j]));
      const wanted = peak > LIMIT ? LIMIT / peak : 1;
      this.gain = Math.min(wanted, this.gain + (1 - this.gain) * this.release);
      for (let k = 0; k < output.length; k++) {
        const sample = input?.[k]?.[j] ?? 0;
        output[k][j] = Number.isFinite(sample) ? sample * this.gain : 0;
      }
    }
    return true;
  }
}

registerProcessor('kannmu-audio', KannmuAudioProcessor);
registerProcessor('kannmu-limiter', KannmuLimiter);
