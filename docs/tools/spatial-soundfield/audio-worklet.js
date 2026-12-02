import { CV, radialAir, radialLevel, wideBed } from './audio-space.js';

const TAU = 2 * Math.PI;
const SAMPLE_LIMIT = 8_000_000; // other 72 MB: native looping AudioBuffers
const samples = new Map();
let sampleBytes = 0;

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const mix = (a, b, t) => a + (b - a) * t;
const random = () => Math.random() * 2 - 1;
const poissonStep = () => -Math.log(Math.max(1e-8, Math.random()));
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const midi = (note) => 440 * 2 ** ((note - 69) / 12);

function getSample(key) {
  const sample = samples.get(key);
  if (!sample) return null;
  samples.delete(key);
  samples.set(key, sample);
  return sample;
}

// PCM ownership stays in this render-thread LRU. Playing voices pin their assets.
class SampleBank extends AudioWorkletProcessor {
  constructor() {
    super();
    this.port.onmessage = ({ data: { id, key, channels } }) => {
      let reason;
      if (!getSample(key)) {
        const bytes = channels.reduce((size, channel) => size + channel.byteLength, 0);
        if (!bytes || bytes > SAMPLE_LIMIT) reason = 'size';
        else {
          for (const [oldKey, sample] of samples) {
            if (sampleBytes + bytes <= SAMPLE_LIMIT) break;
            if (sample.pins) continue;
            samples.delete(oldKey);
            sampleBytes -= sample.bytes;
          }
          if (sampleBytes + bytes > SAMPLE_LIMIT) reason = 'capacity';
          else {
            samples.set(key, { channels, bytes, pins: 0 });
            sampleBytes += bytes;
          }
        }
      }
      this.port.postMessage({ id, reason });
    };
  }
  process() { return true; }
}

class Noise {
  constructor(color) {
    this.color = color;
    this.pink = new Float64Array(7);
    this.brown = 0;
    this.previous = 0;
    this.z1 = 0;
    this.z2 = 0;
    this.leak = Math.exp(-TAU * 12 / sampleRate);
    this.brownScale = Math.sqrt(1 - this.leak ** 2) * 0.29;
    this.band(510, 0.72);
  }
  band(hz, q) {
    const w = TAU * hz / sampleRate;
    const a = Math.sin(w) / (2 * q);
    this.b = a / (1 + a);
    this.a1 = -2 * Math.cos(w) / (1 + a);
    this.a2 = (1 - a) / (1 + a);
  }
  filtered(white) {
    const output = this.b * white + this.z1;
    this.z1 = this.z2 - this.a1 * output;
    this.z2 = -this.b * white - this.a2 * output;
    return output;
  }
  step(white) {
    switch (this.color) {
      case 'white': return white * 0.28;
      case 'brown':
        this.brown = this.brown * this.leak + white * this.brownScale;
        return this.brown;
      case 'green': return this.filtered(white) * 1.02;
      case 'violet': {
        const value = (white - this.previous) * 0.202;
        this.previous = white;
        return value;
      }
      default: {
        // Parallel IIR poles (Kellet) approximate -3 dB/octave pink noise.
        const p = this.pink;
        p[0] = 0.99886 * p[0] + white * 0.0555179;
        p[1] = 0.99332 * p[1] + white * 0.0750759;
        p[2] = 0.96900 * p[2] + white * 0.1538520;
        p[3] = 0.86650 * p[3] + white * 0.3104856;
        p[4] = 0.55000 * p[4] + white * 0.5329522;
        p[5] = -0.7616 * p[5] - white * 0.0168980;
        const value = p[0] + p[1] + p[2] + p[3] + p[4] + p[5] + p[6] + white * 0.5362;
        p[6] = white * 0.115926;
        return value * 0.077;
      }
    }
  }
}

// Filtered texture, swell rate and depth give unsampled beds distinct identities.
const BEDS = {
  vinyl: [2100, 0.14, 0.16, 0.16], drizzle: [6600, 0.13, 0.23, 0.43],
  'forest-rain': [1850, 0.1, 0.31, 0.59], downpour: [360, 0.15, 0.26, 0.96],
  'window-rain': [2900, 0.17, 0.24, 0.52], 'tin-rain': [1700, 0.23, 0.32, 0.53],
  'leaf-rain': [3400, 0.2, 0.32, 0.5], 'distant-thunder': [65, 0.047, 0.4, 0.16],
  creek: [1240, 0.54, 0.37, 0.63], ocean: [150, 0.091, 0.84, 0.79], 'deep-bubbles': [82, 0.29, 0.49, 0.32],
  breeze: [440, 0.125, 0.62, 0.38], 'pine-wind': [190, 0.082, 0.57, 0.51],
  'bamboo-wind': [760, 0.186, 0.66, 0.37], 'meadow-wind': [340, 0.118, 0.63, 0.39],
  campfire: [300, 0.37, 0.35, 0.34], fireplace: [125, 0.18, 0.32, 0.29],
  'forest-birds': [650, 0.1, 0.29, 0.16], crickets: [3300, 0.78, 0.72, 0.13], frogs: [280, 0.34, 0.46, 0.18],
  snow: [1660, 0.31, 0.55, 0.073], cafe: [420, 0.34, 0.47, 0.25], espresso: [2200, 0.17, 0.73, 0.16],
  library: [570, 0.08, 0.38, 0.064], writing: [2360, 0.81, 0.55, 0.10], keyboard: [2850, 0.34, 0.14, 0.063],
  fan: [172, 0.82, 0.27, 0.54], heater: [109, 0.31, 0.15, 0.4],
  'night-train': [89, 0.72, 0.47, 0.57], 'high-speed': [176, 0.18, 0.19, 0.59],
  aircraft: [88, 0.095, 0.22, 0.8], traffic: [255, 0.19, 0.73, 0.39],
  metro: [125, 0.44, 0.38, 0.59], tram: [310, 0.57, 0.54, 0.5], 'cyber-rain': [420, 0.24, 0.29, 0.48],
};

// Shared key (D) keeps independently generated pitched layers harmonious.
const MODES = {
  calm: { melody: [0, 2, 4, 7, 9], chords: [[0, 7, 14], [-3, 4, 12], [-5, 2, 12], [-7, 0, 9]] },
  dreamy: { melody: [0, 2, 4, 6, 9, 11], chords: [[0, 4, 11], [2, 6, 14], [-3, 4, 16], [-5, 2, 11]] },
  melancholy: { melody: [0, 2, 3, 5, 7, 10], chords: [[0, 3, 10], [-4, 3, 12], [-5, 2, 10], [-2, 5, 14]] },
  bright: { melody: [0, 2, 4, 5, 7, 9, 11], chords: [[0, 4, 9], [2, 7, 11], [-3, 4, 12], [-5, 2, 11]] },
};
const MOOD_ALIASES = { warm: 'calm', sleep: 'calm', focus: 'calm', minor: 'melancholy', major: 'bright', soft: 'calm' };

// duration range, gain, filter sweep and optional resonant pitch.
const TEXTURES = {
  drop: [.028, .14, .26, 2500, 720, 1240], tap: [.027, .12, .31, 2850, 1000, 430],
  thunder: [2.4, 5.1, .56, 240, 44, 39], bubble: [.1, .62, .32, 620, 150, 160],
  wave: [3.7, 8.7, .33, 950, 270, 0], gust: [1.4, 4.5, .29, 1400, 380, 0],
  crackle: [.018, .08, .42, 3200, 980, 0], bird: [.23, 1.2, .30, 2100, 1600, 1750],
  'vinyl-pop': [.005, .029, .4, 5400, 1900, 0], cup: [.09, .3, .32, 2150, 870, 1250],
  cricket: [.14, .68, .21, 3900, 3100, 3800], frog: [.17, .7, .28, 330, 165, 235],
  step: [.2, .55, .4, 1850, 520, 0], murmur: [.35, 1.5, .26, 920, 580, 150],
  steam: [.7, 2.4, .44, 5180, 940, 0], page: [.34, .94, .36, 3700, 560, 0],
  scratch: [.19, .67, .30, 4700, 1590, 0], clock: [.028, .097, .31, 1150, 710, 720],
  purr: [.7, 2.3, .24, 210, 145, 57], rail: [.55, 2.5, .34, 670, 174, 56],
  passby: [1.7, 5.7, .41, 990, 330, 75], horn: [2.1, 5.4, .30, 510, 250, 78],
};
const LONG_EVENTS = new Set(['thunder', 'wave', 'gust', 'steam', 'passby', 'horn']);
const PARTIALS = {
  piano: [[1, .48, 1], [2.001, .23, .6], [3.008, .115, .36], [4.027, .045, .18], [6.054, .023, .11]],
  box: [[1, .57, 1], [2.76, .13, .43], [5.4, .041, .17]],
  bell: [[1, .39, 1], [2.007, .18, .63], [2.81, .10, .45], [4.12, .071, .25], [5.39, .037, .15]],
  bowl: [[1, .52, 1], [2.708, .18, .51], [4.84, .075, .37], [5.21, .026, .19]],
};

function sampleAt(data, frame) {
  const index = Math.floor(frame);
  return mix(data[index] || 0, data[index + 1] || 0, frame - index);
}

class SoundfieldSource extends AudioWorkletProcessor {
  constructor({ processorOptions = {} }) {
    super();
    const { definition: def, settings, seed = Math.random() } = processorOptions;
    this.def = def;
    this.seed = seed;
    this.age = 0;
    this.dead = false;
    this.noise = new Noise(def.color);
    this.wide = wideBed(def);
    this.sideNoise = this.wide ? new Noise(def.color) : null;
    this.controlLast = new Float64Array(CV.count).fill(NaN);
    this.shelter = settings.shelter || 0;
    this.nextPosition = 0;
    this.texture = new Noise('green');
    this.bed = BEDS[def.id];
    if (this.bed) this.texture.band(this.bed[0], 0.75);
    this.hazard = poissonStep();
    this.voices = [];
    this.bedUntil = Infinity;
    this.eventSample = null;
    this.angle = Math.atan2(settings.x, settings.y);
    this.radius = Math.hypot(settings.x, settings.y);
    this.height = settings.elevation;
    this.toAngle = this.angle;
    this.toRadius = this.radius;
    this.toHeight = this.height;
    this.positionProgress = 1;
    this.driftBlend = settings.drift ? 1 : 0;
    this.motionAngle = 0;
    this.motion = settings.motion;
    this.lastNote = Math.floor(seed * 5);
    this.density = 0;
    this.initialized = false;
    this.port.onmessage = ({ data }) => {
      if (data.type === 'settings') this.configure(data.settings);
      if (data.type === 'sample') this.attach(data);
      if (data.type === 'recording') {
        this.handoff = data.fade;
        this.bedUntil = this.age + data.fade;
      }
      if (data.type === 'dispose') {
        this.dead = true;
        if (this.eventSample) this.eventSample.pins -= 1;
        this.voices.length = 0;
        this.eventSample = null;
        this.port.postMessage({ type: 'disposed' });
      }
    };
    this.configure(settings);
    if (def.kind === 'tone' && this.density > 0) this.hazard = Math.min(this.hazard, this.density * 1.6);
  }

  configure(settings) {
    const radius = Math.hypot(settings.x, settings.y);
    const angle = radius < 0.012 ? this.toAngle : Math.atan2(settings.x, settings.y);
    if (!this.initialized || this.toRadius !== radius || this.toHeight !== settings.elevation || Math.abs(angleDelta(this.toAngle, angle)) > 1e-8) {
      this.fromAngle = this.angle;
      this.fromRadius = this.radius;
      this.fromHeight = this.height;
      this.toAngle = this.angle + angleDelta(this.angle, angle);
      this.toRadius = radius;
      this.toHeight = settings.elevation;
      this.positionTime = settings.seconds;
      this.positionProgress = this.initialized ? 0 : 1;
    }
    const motion = settings.dragging ? 'still' : settings.motion;
    if (this.dragging !== Boolean(settings.dragging) || this.motion !== motion) {
      if (settings.dragging) {
        this.fromAngle = this.angle + this.motionAngle;
        this.toAngle = this.fromAngle + angleDelta(this.fromAngle, angle);
        this.positionProgress = 0;
        this.motionAngle = 0;
      }
      this.motion = motion;
      this.motionOffset = this.motionAngle;
      this.motionAge = this.age;
    }
    this.dragging = Boolean(settings.dragging);
    this.shelterTarget = settings.shelter || 0;
    this.shelterTau = Math.max(.035, settings.seconds / 6);
    this.drift = settings.drift;
    this.mode = MODES[settings.mood] || MODES[MOOD_ALIASES[settings.mood]] || MODES.calm;
    this.density = (this.def.rate || 0) * (settings.density ** 1.25) * 4.6;
    this.initialized = true;
  }

  attach({ id, slot, key }) {
    if (this.dead) return;
    const sample = getSample(key);
    if (sample && slot === 'event' && !this.eventSample) {
      sample.pins += 1;
      this.eventSample = sample;
    }
    this.port.postMessage({ type: 'sample', id, found: Boolean(sample) });
  }

  addEvent() {
    if (this.voices.length >= 12) return;
    const kind = this.def.event;
    if (this.eventSample) {
      const sample = this.eventSample;
      const step = .97 + Math.random() * .06;
      this.voices.push({ type: 'sample', sample, frame: 0, step, volume: .52 + Math.random() * .34, age: 0, length: sample.channels[0].length / step / sampleRate });
      return;
    }
    if (kind === 'note' || kind === 'bell' || kind === 'bowl') {
      const step = Math.random() < .18 ? Math.floor(Math.random() * this.mode.melody.length) : this.lastNote + (Math.random() < .5 ? 1 : -1);
      this.lastNote = (step + this.mode.melody.length) % this.mode.melody.length;
      const voice = kind === 'note' ? (this.def.id === 'music-box' ? 'box' : 'piano') : kind;
      const base = { piano: 50, box: 74, bell: 74, bowl: 50 }[voice];
      const note = base + this.mode.melody[this.lastNote] + (Math.random() < .22 ? 12 : 0);
      this.note(voice, note, 0, 0.40 + Math.random() * 0.42);
      if (voice === 'piano' && this.voices.length < 11 && Math.random() < .31) {
        const chord = this.mode.chords[Math.floor(this.age / 16) % this.mode.chords.length];
        this.note(voice, 38 + chord[0], .065 + Math.random() * .10, .25);
      }
      return;
    }
    const spec = TEXTURES[kind];
    if (spec) {
      const [min, max, level, high, low, pitch] = spec;
      this.voices.push({ type: kind, length: mix(min, max, Math.random()), age: 0, phase: 0, low: 0, smooth: 0,
        level: level * (.55 + .45 * Math.random()), cut: high * (.72 + .52 * Math.random()), end: low,
        pitch: pitch * (.97 + .06 * Math.random()), variation: Math.random() });
    }
  }

  note(type, key, delay, level) {
    const frequency = midi(key) * (1 + random() * .002);
    const duration = ({ piano: 2.5, box: 2.3, bell: 4.4, bowl: 7.3 })[type] * (.78 + Math.random() * .45);
    this.voices.push({ type: 'note', age: -delay, length: duration, volume: level, frequency, partials: PARTIALS[type],
      attack: type === 'bowl' ? .062 : type === 'piano' ? .017 : .011, strike: type === 'piano' ? .086 : 0 });
  }

  renderVoice(v, white) {
    if (v.age < 0) return 0;
    const t = v.age / v.length;
    const end = clamp((1 - t) * 24, 0, 1);
    if (v.type === 'sample') {
      const next = sampleAt(v.sample.channels[0], v.frame);
      v.frame += v.step;
      return next * v.volume * Math.min(1, v.age / .012, (v.length - v.age) / .064);
    }
    if (v.type === 'note') {
      let value = white * v.strike * Math.exp(-v.age * 70);
      const phase = TAU * v.frequency * v.age;
      for (const [ratio, level, decay] of v.partials) value += level * Math.sin(phase * ratio) * Math.exp(-5.4 * t / decay);
      return value * v.volume * end * Math.min(1, v.age / v.attack);
    }
    const long = LONG_EVENTS.has(v.type);
    const envelope = long ? Math.sin(Math.PI * t) ** (v.type === 'thunder' ? .7 : 1.9) : Math.min(1, t * 38) * (1 - t) ** 2.2;
    const cutoff = mix(v.cut, v.end, t);
    v.smooth += Math.min(.95, TAU * cutoff / sampleRate) * (white - v.smooth);
    v.low += Math.min(.80, TAU * cutoff * .21 / sampleRate) * (v.smooth - v.low);
    const texture = v.smooth - .68 * v.low;
    const wobble = Math.sin(TAU * (2 + 5 * v.variation) * v.age);
    let pitch = v.pitch * (1 - t * .24);
    let pattern = 1;
    if (v.type === 'bird') { pitch *= .73 + .59 * Math.abs(wobble) + .17 * t; pattern = .35 + .65 * Math.max(0, wobble); }
    if (v.type === 'cricket') pattern = .16 + .84 * Math.max(0, Math.sin(v.age * (66 + 34 * v.variation)));
    if (v.type === 'frog' || v.type === 'purr') pattern = .45 + .55 * wobble ** 2;
    if (v.type === 'rail' || v.type === 'scratch') pattern = .48 + .52 * Math.abs(wobble);
    if (v.type === 'bubble') pitch *= 1.7 - 1.05 * t;
    if (v.type === 'drop') pitch *= .72 + 1.25 * t;
    v.phase += TAU * pitch / sampleRate;
    const resonance = pitch ? Math.sin(v.phase) + .24 * Math.sin(v.phase * 2.01) : 0;
    const tonal = v.type === 'bird' || v.type === 'horn' || v.type === 'frog' || v.type === 'bubble' ? .68 : .24;
    return (texture * (1 - tonal) + resonance * tonal) * envelope * pattern * v.level * end;
  }

  control(outputs, lane, target) {
    const data = outputs[lane];
    const from = this.controlLast[lane];
    if (!Number.isFinite(from) || Math.abs(target - from) < 1e-9) data.fill(target);
    else {
      const slope = (target - from) / data.length;
      for (let i = 0; i < data.length; i++) data[i] = from + (i + 1) * slope;
    }
    this.controlLast[lane] = target;
  }

  emitter(outputs, lane, azimuth, distance, panRadius) {
    const side = Math.sin(azimuth);
    this.control(outputs, lane, side * distance);
    this.control(outputs, lane + 1, -Math.cos(azimuth) * distance);
    this.control(outputs, lane + 2, side * panRadius);
  }

  position(outputs, size) {
    const seconds = size / sampleRate;
    this.positionProgress = Math.min(1, this.positionProgress + seconds / this.positionTime);
    const progress = this.positionProgress;
    this.angle = mix(this.fromAngle, this.toAngle, progress);
    this.radius = mix(this.fromRadius, this.toRadius, progress);
    this.height = mix(this.fromHeight, this.toHeight, progress);
    const age = this.age;
    const motionTime = age - (this.motionAge || 0);
    const target = this.motion === 'orbit' ? (this.motionOffset || 0) + TAU * motionTime / 52
      : this.motion === 'sway' ? .28 * Math.sin(motionTime * .38) : 0;
    this.motionAngle += angleDelta(this.motionAngle, target) * Math.min(1, seconds * 2.8);
    const angle = this.angle + this.motionAngle;
    const r = Math.min(1, this.radius);
    const distance = .29 + r * 1.8;
    this.shelter += (this.shelterTarget - this.shelter) * (1 - Math.exp(-seconds / this.shelterTau));
    const halfWidth = this.wide ? (34 * Math.PI / 180) * (1 - r) ** 1.18 * (1 - .77 * this.shelter) : 0;
    // Pan near-centre beds apart even when their shared anchor is dead centre.
    const bedPan = this.wide ? .96 : Math.min(.96, r * 1.7);
    this.emitter(outputs, CV.bedL, angle - halfWidth, distance, bedPan);
    if (this.wide) this.emitter(outputs, CV.bedR, angle + halfWidth, distance, bedPan);
    if (this.def.event) {
      const spread = ['thunder', 'bird', 'drop'].includes(this.def.event) ? .91 : .53;
      this.emitter(outputs, CV.eventL, angle - spread, distance, .94);
      this.emitter(outputs, CV.eventR, angle + spread, distance, .94);
    }
    this.control(outputs, CV.height, this.height * 1.25);
    const rear = Math.max(0, -Math.cos(angle)) * Math.min(1, r * 4);
    const phase = this.seed * TAU;
    const wave = .50 * Math.sin(TAU * age / 22.7 + phase) + .32 * Math.sin(TAU * age / 34.9 - phase) + .18 * Math.sin(TAU * age / 47.3 + phase * .71);
    this.driftBlend += ((this.drift ? 1 : 0) - this.driftBlend) * (1 - Math.exp(-seconds * 2.8));
    const breathing = this.driftBlend * wave;
    const pad = this.def.id === 'ambient-pad' ? 230 * Math.sin(TAU * age / 27.1 + phase) : 0;
    this.control(outputs, CV.level, radialLevel(r) * (1 + .22 * breathing));
    this.control(outputs, CV.air, radialAir(r) + 230 * breathing + pad - this.shelter * 420);
    this.control(outputs, CV.rear, -3.4 * rear);
    this.control(outputs, CV.wet, .035 + .48 * r ** 1.2 + .09 * rear + .08 * this.shelter + (this.def.category === 'music' ? .19 : 0));
    this.control(outputs, CV.rate, (.0075 * Math.sin(TAU * age / 36.7 + phase) + .0035 * Math.sin(TAU * age / 62.3 - phase)));
    this.control(outputs, CV.focus, 540 * 2 ** (.65 * Math.sin(TAU * age / 43.1 + phase)));
    if (this.motion !== 'still' && !this.dragging && age >= this.nextPosition) {
      this.nextPosition = age + 1 / 30;
      this.port.postMessage({ type: 'position', x: Math.sin(angle) * r, y: Math.cos(angle) * r });
    }
  }

  drone(t, white) {
    const id = this.def.id;
    const phase = TAU * t;
    const pitch = this.def.pitch || 100;
    if (id === 'purr') return (.58 + .42 * Math.sin(phase * 23.2) ** 2) * (.17 * Math.sin(phase * pitch) + this.noise.step(white) * .38);
    if (id === 'foghorn') return Math.sin(phase * pitch) * .034 + this.noise.step(white) * .045;
    if (id === 'spaceship') return (.15 * Math.sin(phase * pitch) + .054 * Math.sin(phase * pitch * 2.013) + this.noise.step(white) * .39) * (.83 + .17 * Math.sin(.16 * phase));
    if (id === 'cello') {
      const vibrato = .13 * Math.sin(phase * 4.83);
      const p = phase * midi(38) + vibrato;
      return (.18 * Math.sin(p) + .098 * Math.sin(p * 2) + .035 * Math.sin(p * 3) + .017 * Math.sin(p * 4) + this.noise.step(white) * .09) * (.78 + .19 * Math.sin(phase * .13));
    }
    if (id === 'warm-drone') {
      const p = phase * midi(38);
      return .18 * Math.sin(p) + .058 * Math.sin(p * 1.5 + .24 * Math.sin(phase * .095)) + .035 * Math.sin(p * 2.003) + .019 * Math.sin(p * 3);
    }
    const chordSpan = id === 'ambient-pad' ? 23 : 16;
    const chordIndex = Math.floor(t / chordSpan);
    const chord = this.mode.chords[chordIndex % this.mode.chords.length];
    const prev = this.mode.chords[(chordIndex + this.mode.chords.length - 1) % this.mode.chords.length];
    const blend = t < chordSpan ? 1 : Math.min(1, (t % chordSpan) / (id === 'ambient-pad' ? 9 : 3.5));
    const transition = blend * blend * (3 - 2 * blend);
    let value = 0;
    const base = id === 'aurora' ? 62 : id === 'nebula' ? 38 : 50;
    for (let i = 0; i < chord.length; i += 1) {
      const detune = Math.sin(phase * (.054 + i * .023) + this.seed * TAU) * .55;
      const amplitude = (.095 - i * .013) * (.73 + .26 * Math.sin(phase * (.081 + i * .017) + i * 1.7));
      const p = phase * midi(base + chord[i]) + detune;
      const note = Math.sin(p) + .21 * Math.sin(p * 2.003);
      value += amplitude * (transition === 1 ? note : mix(Math.sin(phase * midi(base + prev[i]) + detune), note, transition));
    }
    return value * .86;
  }

  process(_inputs, outputs) {
    if (this.dead || !outputs[0]?.[0]) return false;
    const [left, right] = outputs[0];
    const length = left.length;
    this.position(outputs[1], length);
    const dt = 1 / sampleRate;
    const eventOut = outputs[2], eventWet = outputs[3];
    const def = this.def;
    const hasBed = this.age < this.bedUntil && (def.kind === 'drone' || def.kind === 'noise');
    const handoff = def.recordingOnly && this.handoff;
    const eventStep = handoff ? 0 : this.density * dt;
    if (handoff && this.age >= this.bedUntil) this.voices.length = 0;
    const eventLevel = handoff ? clamp((this.bedUntil - this.age) / handoff, 0, 1) : 1;
    const bed = this.bed;
    const voices = this.voices;
    if (!hasBed && !eventStep && !voices.length) return this.advance(length * dt);
    const bedLevel = bed ? (1 - bed[2] * (.48 - .34 * Math.sin(this.age * TAU * bed[1] + this.seed * TAU) - .14 * Math.sin(this.age * TAU * bed[1] * 1.62))) * bed[3] : 1;
    for (let i = 0; i < length; i += 1) {
      const white = hasBed || voices.length ? random() : 0;
      if (eventStep > 0) {
        this.hazard -= eventStep;
        if (this.hazard <= 0) {
          const before = voices.length;
          this.addEvent();
          // Place each strike independently around the source's current azimuth.
          for (let j = before; j < voices.length; j++) {
            const voice = voices[j];
            // Equal-power placement within the two emitter bearings; each hit
            // also has its own diffuse send and a velocity/colour lowpass.
            const a = Math.random() * Math.PI / 2;
            voice.l = Math.cos(a); voice.r = Math.sin(a);
            voice.wet = .04 + .36 * Math.random() ** 1.4;
            const cutoff = voice.type === 'note' ? 1000 + 8500 * voice.volume ** 2 : 1550 * 5 ** Math.random();
            voice.brightness = 1 - Math.exp(-TAU * cutoff / sampleRate);
            voice.filtered = 0;
          }
          this.hazard += poissonStep();
        }
      }
      let base = 0;
      if (hasBed) {
        if (def.kind === 'drone') base = this.drone(this.age + i * dt, white);
        else if (def.kind === 'noise') {
          base = this.noise.step(white);
          if (bed) base = (base * .60 + this.texture.filtered(white) * .32) * bedLevel;
        }
      }
      let eventL = 0, eventR = 0, wetL = 0, wetR = 0;
      for (let v = voices.length - 1; v >= 0; v -= 1) {
        const voice = voices[v];
        if (voice.age >= voice.length) { voices[v] = voices[voices.length - 1]; voices.pop(); }
        else {
          voice.filtered += voice.brightness * (this.renderVoice(voice, white) - voice.filtered);
          const l = voice.filtered * voice.l, r = voice.filtered * voice.r;
          eventL += l; eventR += r;
          wetL += l * voice.wet; wetR += r * voice.wet;
          voice.age += dt;
        }
      }
      const side = hasBed && this.sideNoise ? this.sideNoise.step(random()) * .23 * (bed ? bedLevel * .60 : 1) : 0;
      left[i] = base + side;
      right[i] = base - side;
      eventOut[0][i] = eventL * eventLevel; eventOut[1][i] = eventR * eventLevel;
      eventWet[0][i] = wetL * eventLevel; eventWet[1][i] = wetR * eventLevel;
    }
    return this.advance(length * dt);
  }

  advance(seconds) {
    this.age += seconds;
    return true;
  }
}

// Independent warm floors for the two ears. No ear signal ever enters this node.
class BeatFloor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pink = [new Noise('pink'), new Noise('pink')];
    this.brown = [new Noise('brown'), new Noise('brown')];
    this.age = 0;
    this.port.onmessage = ({ data }) => { this.dead = data === 'dispose'; };
  }
  process(_inputs, outputs) {
    if (this.dead) return false;
    const [ears, control] = outputs;
    for (let ch = 0; ch < ears.length; ch++) {
      const out = ears[ch];
      for (let i = 0; i < out.length; i++) {
        const white = random();
        out[i] = .65 * this.pink[ch].step(white) + .35 * this.brown[ch].step(white);
      }
    }
    control[0].fill(.012 * Math.sin(TAU * this.age / 37.7) + .005 * Math.sin(TAU * this.age / 49.1));
    this.age += control[0].length / sampleRate;
    return true;
  }
}
registerProcessor('soundfield-beat-floor', BeatFloor);
registerProcessor('soundfield-bank', SampleBank);
registerProcessor('soundfield-source', SoundfieldSource);

// BS.1770 K-weighting (shelving prefilter + RLB high-pass), derived for the
// actual device rate. Measure the stereo power sum; never mix the ear signals.
function weighting(hz, q, shelf = 0) {
  const k = Math.tan(Math.PI * hz / sampleRate), k2 = k * k, den = 1 + k / q + k2;
  const h = 10 ** (shelf / 20), mid = h ** .499666774155;
  return shelf ? [(h + mid * k / q + k2) / den, 2 * (k2 - h) / den, (h - mid * k / q + k2) / den, 2 * (k2 - 1) / den, (1 - k / q + k2) / den]
    : [1, -2, 1, 2 * (k2 - 1) / den, (1 - k / q + k2) / den];
}
const shelfK = weighting(1681.9744509555, .70717523695542, 3.99984385397);
const bassK = weighting(38.135470876, .500327037323877);
class SoundfieldMaster extends AudioWorkletProcessor {
  constructor() {
    super(); this.filters = new Float64Array(8); this.power = 0; this.gain = 1; this.target = 0;
    this.port.onmessage = ({ data }) => { this.target = data.target; this.strength = data.strength; };
  }
  process(inputs, outputs) {
    const channels = inputs[0], out = outputs[0];
    if (!channels?.length || !out.length) return true;
    const frames = out[0].length, dt = frames / sampleRate;
    let power = 0;
    if (this.strength && this.target) {
      for (let c = 0; c < channels.length; c++) {
        const x = channels[c], at = c * 4;
        let s1 = this.filters[at], s2 = this.filters[at + 1], b1 = this.filters[at + 2], b2 = this.filters[at + 3];
        for (let i = 0; i < frames; i++) {
          const a = x[i] * shelfK[0] + s1;
          s1 = x[i] * shelfK[1] - a * shelfK[3] + s2; s2 = x[i] * shelfK[2] - a * shelfK[4];
          const b = a + b1;
          b1 = -2 * a - b * bassK[3] + b2; b2 = a - b * bassK[4];
          power += b * b;
        }
        this.filters[at] = s1; this.filters[at+1] = s2; this.filters[at+2] = b1; this.filters[at+3] = b2;
      }
    }
    this.power += (power / frames - this.power) * (1 - Math.exp(-dt / .65));
    // The gate prevents makeup gain from chasing silence between sparse events.
    const want = this.strength && this.power > .00008 ? mix(1, clamp(Math.sqrt(this.target / this.power), .45, 1.25), this.strength) : 1;
    const from = this.gain;
    this.gain += (want - from) * (1 - Math.exp(-dt / (want < from ? .45 : 1.1)));
    const step = (this.gain - from) / frames;
    for (let i=0, g=from; i<frames; i++, g+=step) {
      const l = channels[0][i] * g, r = (channels[1] || channels[0])[i] * g;
      const peak = Math.max(Math.abs(l), Math.abs(r));
      const guard = peak > .78 ? (.78 + (peak - .78) / (1 + (peak - .78) / .16)) / peak : 1;
      out[0][i] = l * guard; out[1][i] = r * guard;
    }
    return true;
  }
}
registerProcessor('soundfield-master', SoundfieldMaster);
