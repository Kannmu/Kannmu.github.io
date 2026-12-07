// Procedural audio uses fixed, bounded voices and preserves filter state between render quanta.
const SR = sampleRate, TAU = 2 * Math.PI, LIMIT = 10 ** (-1 / 20);
const clamp = (v, lo = 0, hi = 1) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;
const coefficient = seconds => 1 - Math.exp(-1 / (seconds * SR));
const GROUP_PERIODS = [7.3, 9.7, 6.1, 10.9];
const MAX_THUNDER_PULSES = 336;
const CRACK_DECAY = Math.exp(-1 / (SR * .031));
const BODY_DECAY = Math.exp(-1 / (SR * .09));
const ROLL_DECAY = Math.exp(-1 / (SR * .31));
const TAIL_DECAY = Math.exp(-1 / (SR * .53));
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

function fastEnv(time, attack, end) {
  const fade = Math.min(1, (end - time) / (end * .24));
  return Math.min(1, time / attack) * fade * fade;
}

class ThunderPulse {
  constructor(start, point, metres, weight, seed, humidity, strike) {
    this.start = start;
    this.point = point;
    this.spark = new Pink(seed);
    this.diffuse = new Pink(seed ^ 0x524af);
    this.crack = new Band(165, 230 + 3950 * Math.exp(-metres / 570));
    this.body = new Band(79, 270 + 400 * Math.exp(-metres / 840));
    this.roll = new Band(27, 149);
    this.tail = new Band(42, 283);
    this.bright = Math.exp(-metres / 930);
    const absorption = .00013 + (1 - humidity) * .00019;
    this.gain = weight * strike * 2.85 * Math.exp(-metres * absorption) / (1 + metres / 520);
    this.bodyEnd = .20 + metres * .00014;
    this.rollEnd = clamp(.53 + metres * .00045, .53, 1.65);
    this.tailStart = .12 + (seed & 31) * .002 + metres * .00010;
    this.tailEnd = clamp(.80 + metres * .00040, .80, 2.25);
    this.end = start + Math.ceil(SR * (this.tailStart + this.tailEnd));
    this.panL = new Float64Array(4);
    this.panR = new Float64Array(4);
    this.offset = (seed & 16) ? 1 : -1;
  }
  position(frame) {
    const [x, , z] = this.point;
    const dx = x - frame.listener[0], dz = z - frame.listener[2];
    const fw = frame.forward ?? [0, 0, -1];
    const forwardLength = Math.hypot(fw[0], fw[2]) || 1;
    const p = (-fw[2] * dx + fw[0] * dz) / ((Math.hypot(dx, dz) || 1) * forwardLength);
    for (let k = 0; k < 4; k++) {
      const pan = frame.spatial === false ? 0 : clamp(p * (0.86 - k * .13) + this.offset * k * .095, -.96, .96);
      this.panL[k] = Math.sqrt((1 - pan) * .5);
      this.panR[k] = Math.sqrt((1 + pan) * .5);
    }
  }
  render(out, clock, length, frame) {
    const from = Math.max(0, this.start - clock), end = Math.min(length, this.end - clock);
    if (from >= end) return;
    this.position(frame);
    const l = this.panL, r = this.panR;
    const initialT = (clock + from - this.start) / SR;
    let crackDecay = this.gain * this.bright * 1.52 * Math.exp(-initialT / .031);
    let bodyDecay = this.gain * 1.62 * Math.exp(-(initialT - .009) / .09);
    let rollDecay = this.gain * 2.1 * Math.exp(-(initialT - .033) / .31);
    let tailDecay = this.gain * .78 * Math.exp(-(initialT - this.tailStart) / .53);
    const stereo = frame.spatial !== false;
    for (let j = from; j < end; j++) {
      const t = (clock + j - this.start) / SR;
      const bodyT = t - .009, rollT = t - .033, tailT = t - this.tailStart;
      const x = t < this.rollEnd + .033 ? this.spark.next() : 0;
      const crack = t > 0 && t < .105 ? this.crack.run(x) * crackDecay * fastEnv(t, .0013, .105) : 0;
      const body = bodyT > 0 && bodyT < this.bodyEnd ? this.body.run(x) * bodyDecay * fastEnv(bodyT, .009, this.bodyEnd) : 0;
      const roll = rollT > 0 && rollT < this.rollEnd ? this.roll.run(x) * rollDecay * fastEnv(rollT, .046, this.rollEnd) : 0;
      let tail = 0, side = 0;
      if (tailT > 0 && tailT < this.tailEnd) {
        const env = tailDecay * fastEnv(tailT, .082, this.tailEnd);
        const noise = this.diffuse.next();
        tail = this.tail.run(noise) * env;
        if (stereo) side = (x - noise) * env * .16;
      }
      crackDecay *= CRACK_DECAY; bodyDecay *= BODY_DECAY; rollDecay *= ROLL_DECAY; tailDecay *= TAIL_DECAY;
      out[9][j] += crack * l[0]; out[10][j] += crack * r[0];
      out[11][j] += body * l[1]; out[12][j] += body * r[1];
      out[13][j] += roll * l[2]; out[14][j] += roll * r[2];
      out[15][j] += tail * l[3] + side; out[16][j] += tail * r[3] - side;
    }
  }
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
    this.pulses = [];
    this.seen = new Set();
    this.port.onmessage = event => {
      if (event.data.type === 'frame') { this.frame = event.data.frame; this.schedule(this.frame); }
      else if (event.data.type === 'reset') { this.frame = null; this.pulses.length = 0; this.seen.clear(); }
    };
  }
  schedule(frame) {
    const priority = 1 + 1.35 * squall(frame);
    for (const event of frame.lightning || []) {
      if (this.seen.has(event.id)) continue;
      this.seen.add(event.id);
      if (this.seen.size > 48) this.seen.delete(this.seen.values().next().value);
      const points = event.segments?.length ? event.segments : [event.origin];
      const emitters = event.emitters?.length ? event.emitters.slice(0, 14)
        : points.slice(0, 14).map(position => ({ position, weight: 1 }));
      const strokes = event.strokes?.length ? event.strokes.slice(0, 3) : [{ delay: 0, strength: 1 }];
      const normalizer = 1 / Math.sqrt(Math.max(1, emitters.reduce((sum, p) => sum + p.weight ** 2, 0)));
      for (let k = 0; k < strokes.length; k++) {
        const stroke = strokes[k];
        for (let i = 0; i < emitters.length; i++) {
          if (this.pulses.length >= MAX_THUNDER_PULSES) return;
          const emitter = emitters[i], p = emitter.position;
          const d = Math.hypot(p[0] - frame.listener[0], p[1] - frame.listener[1], p[2] - frame.listener[2]);
          // All positions on a channel emit simultaneously; delay is not distance along the bolt.
          const start = this.clock + Math.round(SR * (d / 343 + clamp(stroke.delay) - clamp(event.age, 0, 60)));
          const seed = (event.id * 48979 + i * 16127 + k * 9283 + 111) | 1;
          const voice = new ThunderPulse(start, p, d, clamp(emitter.weight) * normalizer, seed, clamp(frame.humidity), clamp(event.energy) * clamp(stroke.strength) * priority);
          if (voice.end > this.clock) this.pulses.push(voice);
        }
      }
    }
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
    for (let k = 0; k < 4; k++) {
      const v = this.voices[k], probe = f.probes?.[k];
      const foam = clamp(probe?.foam), depth = clamp(probe?.depth, 0, 100), h = clamp(probe?.height, -4, 4);
      const group = clamp(.45 + .37 * Math.sin(TAU * t / GROUP_PERIODS[k] + k * 1.93) + .15 * Math.sin(TAU * t / (10.83 - k * .93) + k) + .075 * h);
      const low = (.035 + .54 * energy) * (.34 + .99 * group) * (1 - .91 * shelter);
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
    let keep = 0;
    for (const pulse of this.pulses) {
      pulse.render(out, this.clock, n, f);
      if (pulse.end > this.clock + n) this.pulses[keep++] = pulse;
    }
    this.pulses.length = keep;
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
