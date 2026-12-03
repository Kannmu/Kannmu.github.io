import { TAU, clamp, mix, environmentFamily, responseEnvelope, wideBed } from './audio-space.js';
import { HeadTiming, RoomNetwork, SourceAcoustics } from './audio-dsp.js?v=9';
const SAMPLE_LIMIT = 8_000_000; // other 72 MB: native looping AudioBuffers
const samples = new Map();
let sampleBytes = 0;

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
const HARMONY_PERIOD = 19;
const sharedHarmonySeed = Math.floor(Math.random() * 0x100000000);

// A phrase index gives all synced instruments the same weighted chord draw.
function phraseChord(mode, phrase, seed) {
  if (phrase <= 0) return mode.chords[0];
  let word = Math.imul(phrase ^ seed, 0x9e3779b1);
  word = Math.imul(word ^ (word >>> 16), 0x85ebca6b);
  const choice = ((word ^ (word >>> 13)) >>> 0) / 0x100000000;
  return mode.chords[choice < .35 ? 0 : 1 + Math.floor((choice - .35) * (mode.chords.length - 1) / .65)];
}
const PITCHES = Array.from({ length: 128 }, (_, note) => midi(note));
const padPitch = (base, chord, index) => PITCHES[base + chord[index % chord.length] + (index >= chord.length ? 12 : 0)];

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

// Sources in this AudioWorklet context share the same audio-clock event bus.
const environmentalEvents = { thunder: [], gust: [] };
function emitEnvironment(kind, time, level) {
  const events = environmentalEvents[kind];
  while (events.length && time - events[0].at >= 16) events.shift();
  if (events.length >= 12) events.shift();
  events.push({ at: time, strength: clamp(level * 4, .18, 1) });
}

class SoundfieldSource extends AudioWorkletProcessor {
  constructor({ processorOptions = {} }) {
    super();
    const { definition: def, settings, seed = Math.random() } = processorOptions;
    this.def = def;
    this.seed = seed;
    this.harmonySeed = Math.floor(seed * 0x100000000);
    this.age = 0;
    this.dead = false;
    this.noise = new Noise(def.color);
    this.wide = wideBed(def);
    this.sideNoise = this.wide ? new Noise(def.color) : null;
    this.generate = processorOptions.generate !== false;
    this.acoustics = new SourceAcoustics(sampleRate); this.weather = {}; this.acousticState = {};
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
      if (data.type === 'yaw') this.settings.yaw = data.yaw;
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
    this.settings = settings;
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
    const mood = settings.harmony ? settings.harmonyMood : settings.mood;
    this.mode = MODES[mood] || MODES[MOOD_ALIASES[mood]] || MODES.calm;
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
      const ensemble = this.settings.harmony;
      const chord = phraseChord(this.mode, Math.floor((ensemble ? currentTime : this.age) / HARMONY_PERIOD), ensemble ? sharedHarmonySeed : this.harmonySeed);
      const palette = this.settings.harmony ? chord : this.mode.melody;
      const step = Math.random() < .18 ? Math.floor(Math.random() * palette.length) : this.lastNote + (Math.random() < .5 ? 1 : -1);
      this.lastNote = (step + palette.length) % palette.length;
      const voice = kind === 'note' ? (this.def.id === 'music-box' ? 'box' : 'piano') : kind;
      const base = { piano: 50, box: 74, bell: 74, bowl: 50 }[voice];
      const note = base + palette[this.lastNote] + (Math.random() < .18 ? 12 : 0);
      const velocity = .35 + Math.random() * .43;
      this.note(voice, note, 0, velocity);
      if (voice === 'piano' && this.voices.length < 10 && Math.random() < .42) {
        this.note(voice, 38 + chord[0], .052 + Math.random() * .045, .19 + velocity * .1);
        if (Math.random() < .33 && chord[1] !== palette[this.lastNote]) this.note(voice, 50 + chord[1], .105 + Math.random() * .068, .14);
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

  piano(note, frequency, duration, delay, level) {
    const softness = .72 + level * .28;
    const strings = [1, 1.00061, .99946];
    const a = midi(note) < 112 ? 2 : 3;
    this.voices.push({ type: 'piano', age: -delay, length: duration, volume: level, frequency, strings, a, softness });
  }

  note(type, key, delay, level) {
    const frequency = midi(key) * (1 + random() * .002);
    const duration = ({ piano: 4.1, box: 2.3, bell: 4.4, bowl: 7.3 })[type] * (.78 + Math.random() * .45);
    if (type === 'piano') { this.piano(key, frequency, duration, delay, level); return; }
    this.voices.push({ type: 'note', age: -delay, length: duration, volume: level, frequency, partials: PARTIALS[type],
      attack: type === 'bowl' ? .062 : .011 });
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
    if (v.type === 'piano') {
      const p = TAU * v.frequency * v.age;
      let strings = 0;
      for (let i = 0; i < v.a; i++) strings += Math.sin(p * v.strings[i]);
      const warm = Math.exp(-3.9 * t) * (strings * .45 / v.a + .055 * Math.sin(p * 2.003));
      const struck = Math.exp(-17 * t) * v.softness * (.14 * Math.sin(p * 2.003) + .088 * Math.sin(p * 3.014) + .046 * Math.sin(p * 4.046));
      const felt = Math.exp(-v.age * 85) * white * .028 * v.softness;
      const attack = Math.min(1, v.age / .009) * Math.min(1, v.age / .003);
      return (warm + struck + felt) * v.volume * end * attack;
    }
    if (v.type === 'note') {
      let value = 0;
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

  position(size) {
    const dt = size / sampleRate, s = this.settings;
    this.positionProgress = Math.min(1, this.positionProgress + dt / this.positionTime);
    this.angle = mix(this.fromAngle, this.toAngle, this.positionProgress);
    this.radius = mix(this.fromRadius, this.toRadius, this.positionProgress);
    this.height = mix(this.fromHeight, this.toHeight, this.positionProgress);
    const motionTime = (this.age - (this.motionAge || 0)) * (s.motionSpeed || 1);
    const target = this.motion === 'orbit' ? (this.motionOffset || 0) + TAU * motionTime / 52
      : this.motion === 'wander' ? .74 * Math.sin(motionTime * .13) + .36 * Math.sin(motionTime * .237 + this.seed * TAU)
      : this.motion === 'sway' ? .28 * Math.sin(motionTime * .38) : 0;
    this.motionAngle += angleDelta(this.motionAngle, target) * Math.min(1, dt * 2.8);
    const angle = this.angle + this.motionAngle;
    const phase = this.seed * TAU;
    const radius = clamp(this.radius + (this.motion === 'wander' ? .17 * Math.sin(motionTime * .162 + phase) : 0), 0, 1);
    const slow = s.breathMode === 'slow';
    const breath = slow ? Math.sin(TAU * this.age / 10 + phase)
      : .50 * Math.sin(TAU * this.age / 22.7 + phase) + .32 * Math.sin(TAU * this.age / 34.9 - phase) + .18 * Math.sin(TAU * this.age / 47.3 + phase * .71);
    this.driftBlend += ((s.breathMode !== 'off' ? 1 : 0) - this.driftBlend) * (1 - Math.exp(-dt * 2.8));
    const a = this.acousticState;
    Object.assign(a, s, { angle, radius, elevation: this.height, breathing: this.driftBlend * breath,
      music: Number(this.def.category === 'music'), sampleBlend: 1, weather: 1 });
    if (s.respond) {
      this.weather.rain = s.family === 'rain' ? responseEnvelope(currentTime, environmentalEvents.thunder, 4, 12) : 0;
      this.weather.wind = /chime|bamboo/.test(this.def.id) ? responseEnvelope(currentTime, environmentalEvents.gust, .7, 5) : 0;
      a.weather += this.weather.rain * .21 + this.weather.wind * .12;
    }
    return a;
  }

  buffers(size) {
    if (this.block?.[0].length === size) return;
    this.block = Array.from({ length: 4 }, () => new Float32Array(size));
    this.bedBus = [this.block[0], this.block[1]];
    this.eventBus = [this.block[2], this.block[3]];
  }
  drone(t, white) {
    const id = this.def.id;
    const phase = TAU * t;
    const pitch = this.def.pitch || 100;
    if (id === 'purr') return (.58 + .42 * Math.sin(phase * 23.2) ** 2) * (.17 * Math.sin(phase * pitch) + this.noise.step(white) * .38);
    if (id === 'foghorn') return Math.sin(phase * pitch) * .034 + this.noise.step(white) * .045;
    if (id === 'spaceship') return (.15 * Math.sin(phase * pitch) + .054 * Math.sin(phase * pitch * 2.013) + this.noise.step(white) * .39) * (.83 + .17 * Math.sin(.16 * phase));
    const ensemble = this.settings.harmony;
    const transition = Math.min(1, this.chordBlend + (t - this.age) * this.chordSlope);
    const eased = transition * transition * (3 - 2 * transition);
    if (id === 'cello') {
      const vibrato = .13 * Math.sin(phase * 4.83);
      const p = phase * (ensemble ? padPitch(38, this.chord, 0) : PITCHES[38]) + vibrato;
      const before = phase * padPitch(38, this.lastChord, 0) + vibrato;
      const bow = (angle) => .18 * Math.sin(angle) + .098 * Math.sin(angle * 2) + .035 * Math.sin(angle * 3) + .017 * Math.sin(angle * 4);
      const tone = ensemble && eased !== 1 ? mix(bow(before), bow(p), eased) : bow(p);
      return (tone + this.noise.step(white) * .09) * (.78 + .19 * Math.sin(phase * .13));
    }
    if (id === 'warm-drone') {
      const p = phase * midi(38);
      return .18 * Math.sin(p) + .058 * Math.sin(p * 1.5 + .24 * Math.sin(phase * .095)) + .035 * Math.sin(p * 2.003) + .019 * Math.sin(p * 3);
    }
    const isPad = id === 'ambient-pad';
    const chord = this.chord, prev = this.lastChord;
    let value = 0;
    const base = id === 'aurora' ? 62 : id === 'nebula' ? 38 : 50;
    const count = isPad ? 4 : chord.length;
    for (let i = 0; i < count; i += 1) {
      const detune = Math.sin(phase * (.054 + i * .023) + this.seed * TAU) * .55;
      const amplitude = (.095 - i * .018) * (.73 + .26 * Math.sin(phase * (.081 + i * .017) + i * 1.7));
      const p = phase * padPitch(base, chord, i) + detune;
      const note = isPad ? .84 * Math.sin(p) + .21 * Math.sin(p * 1.0037 + detune) + .13 * Math.sin(p * 2.003) : Math.sin(p) + .21 * Math.sin(p * 2.003);
      value += amplitude * (eased === 1 ? note : mix(Math.sin(phase * padPitch(base, prev, i) + detune), note, eased));
    }
    return value * (isPad ? .77 : .86);
  }

  updateDroneChord() {
    const ensemble = this.settings.harmony;
    const pad = this.def.id === 'ambient-pad';
    const chordSpan = ensemble ? HARMONY_PERIOD : pad ? 23 : 16;
    const clock = ensemble ? currentTime : this.age;
    const phrase = Math.floor(clock / chordSpan);
    const seed = ensemble ? sharedHarmonySeed : this.harmonySeed;
    this.chord = phraseChord(this.mode, phrase, seed);
    this.lastChord = phraseChord(this.mode, phrase - 1, seed);
    this.chordSlope = 1 / (pad ? 9 : 3.5);
    this.chordBlend = phrase <= 0 || this.chord === this.lastChord ? 1 : Math.min(1, (clock % chordSpan) * this.chordSlope);
  }

  process(inputs, outputs) {
    if (this.dead || !outputs[0]?.[0]) return false;
    const length = outputs[0][0].length;
    this.buffers(length);
    const [left, right] = this.bedBus;
    if (this.def.kind === 'drone') this.updateDroneChord();
    const recording = inputs[0] || [], recordL = recording[0], recordR = recording[1] || recordL;
    const a = this.position(length);
    const dt = 1 / sampleRate;
    const eventOut = this.eventBus;
    const def = this.def;
    const hasBed = this.generate && this.age < this.bedUntil && (def.kind === 'drone' || def.kind === 'noise');
    const handoff = def.recordingOnly && this.handoff;
    const response = this.settings.respond ? 1 + (this.weather.wind || 0) * .85 : 1;
    const eventStep = handoff || !this.generate ? 0 : this.density * dt * response;
    if (handoff && this.age >= this.bedUntil) this.voices.length = 0;
    const eventLevel = handoff ? clamp((this.bedUntil - this.age) / handoff, 0, 1) : 1;
    const bed = this.bed;
    const voices = this.voices;

    const bedLevel = bed ? (1 - bed[2] * (.48 - .34 * Math.sin(this.age * TAU * bed[1] + this.seed * TAU) - .14 * Math.sin(this.age * TAU * bed[1] * 1.62))) * bed[3] : 1;
    for (let i = 0; i < length; i += 1) {
      const white = hasBed || voices.length ? random() : 0;
      if (eventStep > 0) {
        this.hazard -= eventStep;
        if (this.hazard <= 0) {
          const before = voices.length;
          this.addEvent();
          if (this.settings.respond && this.settings.level > .001 && voices.length > before &&
              (def.event === 'thunder' || def.event === 'gust' && def.id !== 'bamboo-wind')) {
            emitEnvironment(def.event, currentTime + i * dt, this.settings.level);
          }
          // Place each strike independently around the source's current azimuth.
          for (let j = before; j < voices.length; j++) {
            const voice = voices[j];
            // Equal-power placement within the two emitter bearings; each hit
            // also has its own diffuse send and a velocity/colour lowpass.
            const a = Math.random() * Math.PI / 2;
            voice.l = Math.cos(a); voice.r = Math.sin(a);
            const cutoff = voice.type === 'note' || voice.type === 'piano' ? 1000 + 8500 * voice.volume ** 2 : 1550 * 5 ** Math.random();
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
      let eventL = 0, eventR = 0;
      for (let v = voices.length - 1; v >= 0; v -= 1) {
        const voice = voices[v];
        if (voice.age >= voice.length) { voices[v] = voices[voices.length - 1]; voices.pop(); }
        else {
          voice.filtered += voice.brightness * (this.renderVoice(voice, white) - voice.filtered);
          const l = voice.filtered * voice.l, r = voice.filtered * voice.r;
          eventL += l; eventR += r;
          voice.age += dt;
        }
      }
      const side = hasBed && this.sideNoise ? this.sideNoise.step(random()) * .23 * (bed ? bedLevel * .60 : 1) : 0;
      const fallback = this.handoff ? clamp((this.bedUntil - this.age - i * dt) / this.handoff, 0, 1) : 1;
      left[i] = (base + side) * fallback + (recordL ? recordL[i] : 0);
      right[i] = (base - side) * fallback + (recordR ? recordR[i] : 0);
      eventOut[0][i] = eventL * eventLevel; eventOut[1][i] = eventR * eventLevel;
    }
    const report = this.age >= this.nextPosition;
    const meter = this.acoustics.process(this.bedBus, this.eventBus, outputs[0], outputs[1], outputs[2], a, report);
    if (report) {
      this.nextPosition = this.age + 1 / 20;
      this.port.postMessage({ type: 'meter', ...meter, x: Math.sin(a.angle) * a.radius, y: Math.cos(a.angle) * a.radius, elevation: a.elevation });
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
  process(inputs, outputs) {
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

class SoundfieldRoom extends AudioWorkletProcessor {
  constructor() {
    super(); this.network = new RoomNetwork(sampleRate);
    this.port.onmessage = ({ data }) => this.network.setRoom(data);
  }
  process(inputs, outputs) { this.network.process(inputs[0], outputs[0]); return true; }
}
registerProcessor('soundfield-room', SoundfieldRoom);

class SoundfieldHeadTiming extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'width', defaultValue: .5, minValue: 0, maxValue: 1, automationRate: 'k-rate' }];
  }

  constructor() { super(); this.timing = new HeadTiming(sampleRate); }

  process(inputs, outputs, parameters) {
    this.timing.process(inputs, outputs[0], parameters.width[0]);
    return true;
  }
}
registerProcessor('soundfield-head-timing', SoundfieldHeadTiming);

class SoundfieldAir extends AudioWorkletProcessor {
  constructor() {
    super(); this.z = new Float64Array(8);
    this.high = 1 - Math.exp(-TAU * 100 / sampleRate);
    this.low = 1 - Math.exp(-TAU * 30 / sampleRate);
    this.port.onmessage = ({ data }) => { this.enabled = data; };
  }
  process(_, outputs) {
    if (!this.enabled && !this.level) return true;
    const out = outputs[0];
    const frames = out[0].length, start = this.level || 0;
    const target = this.enabled ? 1 : 0;
    this.level = start + (target - start) * (1 - Math.exp(-frames / sampleRate / .42));
    if (!target && this.level < 1e-5) this.level = 0;
    for (let c = 0; c < 2; c++) {
      const p = c * 4, z = this.z, output = out[c];
      for (let i = 0; i < frames; i++) {
        const x = random();
        z[p] += this.high * (x - z[p]); z[p+1] += this.high * (z[p] - z[p+1]);
        z[p+2] += this.low * (z[p+1] - z[p+2]); z[p+3] += this.low * (z[p+1] - z[p+2] - z[p+3]);
        output[i] = (z[p+1] - z[p+2] - z[p+3]) * .075 * mix(start, this.level, i / frames);
      }
    }
    return true;
  }
}
registerProcessor('soundfield-air', SoundfieldAir);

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
