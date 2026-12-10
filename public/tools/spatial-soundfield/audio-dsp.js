import { BEARINGS, BUS_CHANNELS, TAU, clamp, mix, radialAir, radialLevel, roomFor } from './audio-space.js?v=10';

const cp = (cut, rate) => 1 - Math.exp(-TAU * cut / rate);
const MIN_NORMAL = 1e-20;

function route(tap, azimuth, elevation, output) {
  const raw = azimuth * (BEARINGS / TAU);
  const a = ((raw % BEARINGS) + BEARINGS) % BEARINGS;
  const n = Math.floor(a), next = (n + 1) % BEARINGS;
  const az = (a - n) * Math.PI / 2, horizontal = Math.cos(elevation);
  tap.a = output[n]; tap.b = output[next]; tap.c = output[BEARINGS + Number(elevation > 0)];
  tap.wa = horizontal * Math.cos(az); tap.wb = horizontal * Math.sin(az); tap.wc = Math.abs(Math.sin(elevation));
}

function send(tap, i, v) {
  tap.a[i] += v * tap.wa; tap.b[i] += v * tap.wb;
  if (tap.wc) tap.c[i] += v * tap.wc;
}

export class BandPeak {
  constructor(hz, q, rate) {
    const angle = Math.min(.92 * Math.PI, TAU * hz / rate);
    const alpha = Math.sin(angle) / (2 * q);
    this.b = alpha / (1 + alpha);
    this.a1 = -2 * Math.cos(angle) / (1 + alpha);
    this.a2 = (1 - alpha) / (1 + alpha);
    this.z1 = this.z2 = 0;
  }

  step(x) {
    const y = this.b * x + this.z1;
    this.z1 = this.z2 - this.a1 * y;
    this.z2 = -this.b * x - this.a2 * y;
    return y;
  }
}

export class SourceAcoustics {
  constructor(rate) {
    this.rate = rate;
    const size = 2 ** Math.ceil(Math.log2(rate * .15));
    this.echo = new Float32Array(size);
    this.mask = size - 1;
    this.i = 0;
    this.taps = Array.from({ length: 6 }, () => ({ delay: 0, level: 0, color: 0, low: 0, angle: 0, elev: 0 }));
    this.hp = cp(25, rate); this.lo = cp(180, rate); this.mid = cp(2400, rate);
    this.channels = Array.from({ length: 2 }, () => ({ hp: 0, tone: 0, tilt: 0, glass: 0, glass2: 0, air: 0, bass: 0, pane: 0,
      frame: new BandPeak(195, 1.25, rate), notch: new BandPeak(5600, 1, rate) }));
    this.filters = new Float64Array(2);
    this.power = new Float64Array(4);
    this.meterFrames = 0;
    this.spread = 0; this.shelter = 0;
  }

  process(body, events, out, dry, wet, coords, state, report) {
    const length = body[0].length, dt = length / this.rate;
    const k = 1 - Math.exp(-dt / .065), controls = 1 - Math.exp(-dt / .11);
    const { angle, radius, elevation, breathing, tone, room, frontBack, mode, space } = state;
    const surround = roomFor(room);
    if (!this.initialized) {
      this.spread = state.spread; this.shelter = state.shelter;
      this.brightness = state.brightness ?? .65;
      this.level = state.level; this.space = space; this.initialized = true;
    }
    this.spread += (state.spread - this.spread) * controls;
    this.shelter += (state.shelter - this.shelter) * controls;
    this.brightness += ((state.brightness ?? .65) - this.brightness) * controls;
    this.space += (space - this.space) * controls;
    const levelFrom = this.level;
    this.level += (state.level - this.level) * (1 - Math.exp(-dt / state.fade));
    const levelStep = (this.level - levelFrom) / length;
    const distance = .29 + radius * 1.8;
    const rear = Math.max(0, -Math.cos(angle)) * Math.min(1, radius * 7);
    const backContrast = .42 + frontBack * 1.16;
    const shelter = this.shelter;
    const toneOffset = this.brightness - .65; // Neutral retains each sound's authored color.
    const brightness = cp(clamp(tone * 2 ** (toneOffset * (toneOffset < 0 ? 4.65 : 2.2) + .3 * breathing), 90, this.rate * .46), this.rate);
    const tiltFilter = cp(clamp(tone * .32, 130, 2200), this.rate);
    const tilt = 2 ** (toneOffset * 2.3) - 1;
    const air = cp(Math.min(20000, this.rate * .46) * 2 ** (radialAir(radius) / 1200), this.rate);
    const glass = cp(2800 * (.14 ** shelter), this.rate);
    const paneMix = Math.min(1, shelter * 3);
    const paneGain = 1 - shelter * .29;
    const behind = rear * backContrast;
    const proximity = (1 - Math.min(1, radius * 2.7)) ** 1.4;
    const nearBass = 1 + proximity * .31 + rear * .06;
    const positional = radialLevel(radius) * (1 + .26 * breathing) * state.weather;
    const imageX = Math.sin(angle) * distance, imageZ = Math.cos(angle) * distance, imageY = elevation * .96;
    const distance3d = Math.hypot(distance, imageY);
    // Audio-rate control buses share the dry signal's clock, even in a background tab.
    for (let c = 0; c < 2; c++) {
      const bearing = angle + (c ? 1 : -1) * this.spread * Math.PI / 2;
      const lateral = (c ? 1 : -1) * this.spread * .12 * proximity;
      coords[3*c].fill((Math.sin(bearing) * radius + lateral) * (mode === 'stereo' ? 1 : .75 + .5 * this.space));
      coords[3*c+1].fill(elevation * .55);
      coords[3*c+2].fill(-Math.cos(bearing) * radius - .015 * proximity);
    }
    for (let t = 0; t < 6; t++) {
      const wall = surround.walls[t], tap = this.taps[t];
      let gain = 0;
      if (wall) {
        const x = wall[0] === 0 ? 2 * wall[1] - imageX : imageX;
        const y = wall[0] === 1 ? 2 * wall[1] - imageY : imageY;
        const z = wall[0] === 2 ? 2 * wall[1] - imageZ : imageZ;
        const path = Math.hypot(x, y, z);
        const delay = clamp((path - distance3d) * this.rate / 343, 1, this.mask - 2);
        const bearing = Math.atan2(x, z);
        const elev = Math.atan2(y, Math.hypot(x, z));
        gain = wall[2] * (1.25 / (1.45 + path * .34));
        tap.color = cp(wall[3] * (1 - shelter * .48), this.rate);
        if (!tap.delay) { tap.delay = delay; tap.angle = bearing; tap.elev = elev; }
        // Bound read-head speed so drag/room changes cannot jump samples.
        const travel = clamp((delay - tap.delay) * k, -length * .24, length * .24);
        tap.step = travel / length;
        tap.angle = bearing - Math.atan2(Math.sin(bearing - tap.angle), Math.cos(bearing - tap.angle)) * (1 - k);
        tap.elev += (elev - tap.elev) * k;
      } else tap.step = 0;
      tap.level += (gain - tap.level) * controls;
      route(tap, tap.angle, tap.elev, out);
    }
    const sendLevel = surround.wet * .45;
    const mark = state.meter;
    let power = 0, lowPower = 0, midPower = 0, highPower = 0;
    let index = this.i;
    const f = this.filters;
    for (let i = 0, level = levelFrom; i < length; i++, level += levelStep) {
      let sum = 0, contribution = 0;
      for (let c = 0; c < 2; c++) {
        const ch = this.channels[c], input = body[c][i] + events[c][i];
        ch.hp += this.hp * (input - ch.hp);
        ch.tone += brightness * (input - ch.hp - ch.tone);
        ch.tilt += tiltFilter * (ch.tone - ch.tilt);
        const colored = ch.tone + tilt * (ch.tone - ch.tilt);
        ch.glass += glass * (colored - ch.glass);
        ch.glass2 += glass * (ch.glass - ch.glass2);
        // The pane colors dry sound and room reflections alike.
        ch.pane = mix(colored, ch.glass2 + .14 * ch.frame.step(ch.glass2), paneMix) * paneGain;
        wet[c][i] = ch.pane * level * sendLevel;
        ch.air += air * (ch.pane - ch.air);
        ch.bass += this.lo * (ch.air - ch.bass);
        const v = (ch.air + ch.bass * (nearBass - 1) - behind * .29 * ch.notch.step(ch.air)) * level * positional * .5;
        dry[c][i] = v; sum += v; contribution += 2 * v * v;
      }
      this.echo[index] = (this.channels[0].pane + this.channels[1].pane) * level * .5;
      for (let t = 0; t < 6; t++) {
        const tap = this.taps[t];
        if (tap.level < .00004 && !tap.step) continue;
        tap.delay += tap.step;
        if (tap.level < .00004) continue;
        const read = index - tap.delay;
        const j = Math.floor(read);
        tap.low += tap.color * (mix(this.echo[j & this.mask], this.echo[(j + 1) & this.mask], read - j) - tap.low);
        const v = tap.low * tap.level;
        send(tap, i, v);
        sum += v; contribution += v * v;
      }
      index = (index + 1) & this.mask;
      if (mark) {
        power += (contribution * .78 + sum * sum * .22);
        f[0] += this.lo * (sum - f[0]); f[1] += this.mid * (sum - f[1]);
        const low = f[0], mid = f[1] - low, high = sum - f[1];
        lowPower += low * low; midPower += mid * mid; highPower += high * high;
      }
    }
    this.i = index;
    if (!mark) return;
    this.meterFrames = (this.meterFrames || 0) + length;
    this.power[0] += power; this.power[1] += lowPower; this.power[2] += midPower; this.power[3] += highPower;
    if (report) return this.flushMeter();
  }

  flushMeter() {
    const p = this.power, n = this.meterFrames || 1;
    const result = { rms: Math.sqrt(p[0] / n), low: Math.sqrt(p[1] / n), mid: Math.sqrt(p[2] / n), high: Math.sqrt(p[3] / n) };
    p.fill(0); this.meterFrames = 0;
    return result;
  }
}

// Trim the browser HRTF's ear arrival times by direction. A common base delay
// lets the width setting move in either direction without advancing the signal.
export class HeadTiming {
  constructor(rate) {
    this.rate = rate;
    this.size = 2 ** Math.ceil(Math.log2(rate * .001 + 2));
    this.mask = this.size - 1;
    this.lines = Array.from({ length: BUS_CHANNELS * 2 }, () => new Float32Array(this.size));
    this.lateral = Array.from({ length: BUS_CHANNELS }, (_, i) =>
      i < BEARINGS ? Math.sin(TAU * i / BEARINGS) : 0);
    this.index = 0;
    this.width = .5;
  }

  process(inputs, output, width) {
    const frames = output[0].length;
    const step = (width - this.width) * (1 - Math.exp(-frames / (this.rate * .085))) / frames;
    for (let lane = 0; lane < BUS_CHANNELS; lane++) {
      for (let ear = 0; ear < 2; ear++) {
        const signal = inputs[lane]?.[ear];
        const line = this.lines[lane * 2 + ear];
        const result = output[ear];
        const signed = this.rate * .00032 * this.lateral[lane] * (ear ? -1 : 1);
        let delay = this.rate * .00028 + (this.width - .5) * signed;
        const delta = step * signed;
        for (let i = 0; i < frames; i++, delay += delta) {
          const at = this.index + i;
          line[at & this.mask] = signal ? signal[i] : 0;
          const read = at - delay;
          const n = Math.floor(read);
          result[i] += mix(line[n & this.mask], line[(n + 1) & this.mask], read - n);
        }
      }
    }
    this.width += step * frames;
    this.index = (this.index + frames) & this.mask;
  }
}

const EIGHT = [1, -1, -1, 1, -1, 1, 1, -1];
const RIGHT = [1, 1, -1, 1, -1, -1, 1, -1];
const NORM = Math.SQRT1_2 / 2;

export class RoomNetwork {
  constructor(rate) {
    this.rate = rate;
    const size = 2 ** Math.ceil(Math.log2(rate * .122));
    this.mask = size - 1;
    this.lines = Array.from({ length: 8 }, () => new Float32Array(size));
    this.filtered = new Float64Array(8);
    this.matrix = new Float64Array(8);
    this.delayFrom = new Float64Array(8);
    this.delayTo = new Float64Array(8);
    this.feedback = new Float64Array(8);
    this.index = 0; this.age = 0;
    this.setRoom('outdoor', true);
  }

  setRoom(id, instant = false) {
    const next = roomFor(id);
    if (next === this.room) return;
    if (instant) this.delayFrom.set(next.delays);
    else for (let n = 0; n < 8; n++) this.delayFrom[n] = mix(this.delayFrom[n], this.delayTo[n], this.transition);
    this.delayTo.set(next.delays);
    this.transition = instant ? 1 : 0;
    this.room = next;
    this.damping ??= cp(next.damp, this.rate);
  }

  process(input, output) {
    const [left, right] = output;
    if (!left) return;
    const length = left.length, il = input?.[0], ir = input?.[1] || il;
    const x = this.matrix, z = this.filtered, lines = this.lines, mask = this.mask;
    const dt = length / this.rate, ms = this.rate / 1000;
    const want = cp(this.room.damp, this.rate);
    const adjust = 1 - Math.exp(-dt / .23);
    this.damping += (want - this.damping) * adjust;
    const alpha = this.damping;
    const progress = this.transition;
    this.transition = Math.min(1, progress + dt / .66);
    const step = (this.transition - progress) / length;
    const modulation = this.modulation ||= new Float64Array(8);
    for (let n = 0; n < 8; n++) {
      modulation[n] = ms * .39 * Math.sin(TAU * this.age * (.17 + n * .046) + n * 2.37);
      const target = 10 ** (-3 * this.delayTo[n] / 1000 / this.room.decay);
      this.feedback[n] = this.feedback[n] ? mix(this.feedback[n], target, adjust) : target;
    }
    let i = this.index;
    for (let f = 0, change = progress; f < length; f++, change += step) {
      let l = 0, r = 0;
      for (let n = 0; n < 8; n++) {
        const line = lines[n];
        const to = i - this.delayTo[n] * ms + modulation[n], j = Math.floor(to);
        let v = mix(line[j & mask], line[(j + 1) & mask], to - j);
        if (change < 1) {
          const from = i - this.delayFrom[n] * ms + modulation[n], k = Math.floor(from);
          v = mix(mix(line[k & mask], line[(k + 1) & mask], from - k), v, change);
        }
        z[n] += alpha * (v - z[n]);
        // Keep subnormal tails out of the render thread without injecting noise.
        if (Math.abs(z[n]) < MIN_NORMAL) z[n] = 0;
        x[n] = z[n] * this.feedback[n];
        l += v * EIGHT[n]; r += v * RIGHT[n];
      }
      // In-place orthonormal Hadamard matrix: 24 additions instead of 64 multiplies.
      for (let stride = 1; stride < 8; stride *= 2) {
        for (let n = 0; n < 8; n += stride * 2) {
          for (let k = n; k < n + stride; k++) {
            const a = x[k], b = x[k + stride]; x[k] = a + b; x[k + stride] = a - b;
          }
        }
      }
      const inputL = il ? il[f] * .18 : 0, inputR = ir ? ir[f] * .18 : 0;
      for (let n = 0; n < 8; n++) lines[n][i] = x[n] * NORM + inputL * RIGHT[n] + inputR * EIGHT[n];
      left[f] = l * .37; right[f] = r * .37;
      i = (i + 1) & mask;
    }
    this.index = i; this.age += dt;
  }
}
