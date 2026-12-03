import { BEARINGS, BUS_CHANNELS, HEIGHTS, TAU, clamp, mix, radialAir, radialLevel, roomFor } from './audio-space.js';

const cp = (cut, rate) => 1 - Math.exp(-TAU * cut / rate);
const MODES = [-.78, .78, -2.35, 2.35];
const HEAD_RADIUS = .09;
const MIN_NORMAL = 1e-20;

function route(tap, azimuth, elevation, output, forceMiddle) {
  const step = BEARINGS / TAU;
  const a = (azimuth * step + BEARINGS * 2) % BEARINGS;
  const n = Math.floor(a), next = (n + 1) % BEARINGS;
  const h = forceMiddle ? 1 : 1 + clamp(elevation / .52, -1, 1);
  const row = Math.min(1, Math.floor(h)), k = n + row * BEARINGS, j = next + row * BEARINGS;
  const az = a - n, up = h - row;
  tap.a = output[k]; tap.b = output[j]; tap.c = output[k + BEARINGS]; tap.d = output[j + BEARINGS];
  tap.wa = (1 - az) * (1 - up); tap.wb = az * (1 - up); tap.wc = (1 - az) * up; tap.wd = az * up;
}

function send(tap, i, v) {
  tap.a[i] += v * tap.wa; tap.b[i] += v * tap.wb;
  if (tap.wc) tap.c[i] += v * tap.wc;
  if (tap.wd) tap.d[i] += v * tap.wd;
}

class Diffuser {
  constructor(size, feedback) { this.delay = new Float32Array(size); this.feedback = feedback; this.index = 0; }
  step(input) {
    const i = this.index, delayed = this.delay[i];
    const output = delayed - input * this.feedback;
    this.delay[i] = input + this.feedback * output;
    this.index = i + 1 === this.delay.length ? 0 : i + 1;
    return output;
  }
}

class BandPeak {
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
    this.point = {};
    this.direct = Array.from({ length: 4 }, (_, i) => ({
      first: new Diffuser(Math.round(rate * [.0023, .0037, .0053, .0071][i]), [.48, -.51, .55, -.57][i]),
      second: new Diffuser(Math.round(rate * [.0131, .0173, .0197, .0239][i]), [-.59, -.64, .62, .60][i]),
    }));
    this.hp = cp(25, rate); this.lo = cp(180, rate); this.mid = cp(2400, rate);
    this.windowFrame = new BandPeak(195, 1.25, rate);
    this.rearBody = new BandPeak(1200, .9, rate);
    this.rearEdge = new BandPeak(5600, 1, rate);
    this.rearAir = new BandPeak(10800, 1.3, rate);
    this.filters = new Float64Array(16);
    this.power = new Float64Array(4);
    this.meterFrames = 0;
    this.spread = 0; this.yaw = 0; this.shelter = 0;
  }

  process(body, events, out, near, wet, state, report) {
    const length = body[0].length, dt = length / this.rate;
    const k = 1 - Math.exp(-dt / .065), controls = 1 - Math.exp(-dt / .11);
    const { angle, radius, elevation, breathing, tone, room, frontBack, mode, space, sampleBlend } = state;
    const surround = roomFor(room);
    if (!this.initialized) {
      this.spread = state.spread; this.yaw = state.yaw; this.shelter = state.shelter;
      this.level = state.level; this.space = space; this.initialized = true;
    }
    this.spread += (state.spread - this.spread) * controls;
    this.shelter += (state.shelter - this.shelter) * controls;
    this.yaw += Math.atan2(Math.sin(state.yaw - this.yaw), Math.cos(state.yaw - this.yaw)) * k;
    this.space += (space - this.space) * controls;
    const levelFrom = this.level;
    this.level += (state.level - this.level) * (1 - Math.exp(-dt / state.fade));
    const levelStep = (this.level - levelFrom) / length;
    const distance = .29 + radius * 1.8;
    const headAngle = angle - this.yaw;
    const rear = Math.max(0, -Math.cos(headAngle)) * Math.min(1, radius * 7);
    const backContrast = .42 + frontBack * 1.16;
    const shelter = this.shelter;
    const brightness = cp(clamp(tone * 2 ** ((radialAir(radius) + 360 * breathing) / 1200), 110, this.rate * .46), this.rate);
    const glass = cp(16900 * (.079 ** shelter), this.rate);
    const behind = rear * backContrast;
    const rearWidth = 1 - behind * .32;
    const direction = Math.sin(headAngle);
    const proximity = (1 - Math.min(1, radius * 2.7)) ** 1.4;
    // Supplement HRTF with a quiet, frequency-dependent near-ear correction.
    const nearSide = mode === 'stereo' ? 0 : direction * proximity * HEAD_RADIUS / distance * .84;
    const nearBass = 1 + proximity * .31 + rear * .06;
    const positional = radialLevel(radius) * (1 + .26 * breathing) * (1 - shelter * .28) * state.weather;
    const inputsL = body[0], inputsR = body[1] || inputsL, evL = events[0], evR = events[1] || evL;
    const dryGains = this.direct;
    const imageX = Math.sin(angle) * distance, imageZ = Math.cos(angle) * distance, imageY = elevation * .96;
    const distance3d = Math.hypot(distance, imageY);
    const stereo = mode === 'stereo';
    const actualSpread = this.spread;
    const widthBlend = actualSpread * actualSpread * (3 - 2 * actualSpread);
    const pointGain = Math.cos(widthBlend * Math.PI / 2);
    const diffuserGain = Math.sin(widthBlend * Math.PI / 2) * .5;
    route(this.point, headAngle, elevation * .71, out, stereo);
    for (let d = 0; d < 4; d++) {
      route(dryGains[d], headAngle + MODES[d] * actualSpread, elevation * .71 * (1 - .3 * actualSpread), out, stereo);
    }
    for (let t = 0; t < 6; t++) {
      const wall = surround.walls[t], tap = this.taps[t];
      let gain = 0;
      if (wall) {
        const x = wall[0] === 0 ? 2 * wall[1] - imageX : imageX;
        const y = wall[0] === 1 ? 2 * wall[1] - imageY : imageY;
        const z = wall[0] === 2 ? 2 * wall[1] - imageZ : imageZ;
        const path = Math.hypot(x, y, z);
        const delay = Math.min(this.mask - 1, (path - distance3d) * this.rate / 343);
        const bearing = Math.atan2(x, z);
        const elev = Math.atan2(y, Math.hypot(x, z));
        gain = wall[2] * this.space * (1.25 / (1.45 + path * .34)) * (1 + state.music * .21);
        tap.color = cp(wall[3] * (1 - shelter * .48), this.rate);
        if (!tap.delay) { tap.delay = delay; tap.angle = bearing; tap.elev = elev; }
        // Bound read-head speed so drag/room changes cannot jump samples.
        const travel = clamp((delay - tap.delay) * k, -length * .24, length * .24);
        tap.step = travel / length;
        tap.angle += Math.atan2(Math.sin(bearing - tap.angle), Math.cos(bearing - tap.angle)) * k;
        tap.elev += (elev - tap.elev) * k;
      } else tap.step = 0;
      tap.level += (gain - tap.level) * controls;
      route(tap, tap.angle - this.yaw, tap.elev, out, stereo);
    }
    const sendLevel = surround.wet * this.space * (.15 + .54 * radius + state.music * .22 + shelter * .17);
    const mark = report || this.meterFrames < this.rate / 16;
    let power = 0, lowPower = 0, midPower = 0, highPower = 0;
    let index = this.i;
    const f = this.filters;
    for (let i = 0, level = levelFrom; i < length; i++, level += levelStep) {
      const sampleL = (inputsL[i] + (evL ? evL[i] : 0)) * sampleBlend;
      const sampleR = (inputsR[i] + (evR ? evR[i] : 0)) * sampleBlend;
      const mono = .5 * (sampleL + sampleR), side = .5 * (sampleL - sampleR);
      f[0] += this.hp * (mono - f[0]);
      f[1] += brightness * (mono - f[0] - f[1]);
      f[2] += glass * (f[1] - f[2]);
      f[3] += glass * (f[2] - f[3]);
      f[4] += glass * (f[3] - f[4]);
      f[5] += glass * (f[4] - f[5]);
      const pane = mix(f[1], f[5], Math.min(1, shelter * 2.4)) + shelter * .32 * this.windowFrame.step(f[5]);
      f[6] += this.lo * (pane - f[6]);
      f[8] += brightness * (side - f[8]);
      f[9] += glass * (f[8] - f[9]);
      const g = level * positional;
      const pinna = .12 * this.rearBody.step(pane) - .43 * this.rearEdge.step(pane) + .12 * this.rearAir.step(pane);
      const center = (pane + f[6] * (nearBass - 1) + behind * pinna) * g;
      const width = mix(f[8], f[9], shelter) * g * rearWidth * actualSpread * .71;
      const pressure = f[6] * g * nearSide;
      const shadow = (pane - f[6]) * g * nearSide * .24;
      near[0][i] = (-pressure - (nearSide > 0 ? shadow : 0)) * pointGain;
      near[1][i] = (pressure + (nearSide < 0 ? shadow : 0)) * pointGain;
      this.echo[index] = center;
      const peak = center * pointGain;
      send(this.point, i, peak);
      let reflected = 0, sum = peak, contribution = peak * peak;
      for (let d = 0; d < 4; d++) {
        const tap = dryGains[d];
        const signal = center + (d & 1 ? width : -width);
        const v = tap.second.step(tap.first.step(signal)) * diffuserGain;
        if (diffuserGain > .0001) send(tap, i, v);
        sum += v; contribution += v * v;
      }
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
        reflected += v * ((t & 1) ? -1 : 1); sum += v; contribution += v * v;
      }
      index = (index + 1) & this.mask;
      wet[0][i] = (center + width + reflected * .44) * sendLevel;
      wet[1][i] = (center - width - reflected * .44) * sendLevel;
      if (mark) {
        power += (contribution * .78 + sum * sum * .22);
        f[10] += this.lo * (sum - f[10]); f[11] += this.mid * (sum - f[11]);
        const low = f[10], mid = f[11] - low, high = sum - f[11];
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
      Math.sin(TAU * (i % BEARINGS) / BEARINGS) * Math.cos(HEIGHTS[Math.floor(i / BEARINGS)]));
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
