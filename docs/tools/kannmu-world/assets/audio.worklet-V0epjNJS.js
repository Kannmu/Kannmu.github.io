/* eslint-disable no-undef */
// This module is intentionally self-contained. Vite serves it to AudioWorklet.addModule().
const MAX_PROBES = 4;
const MAX_RAIN = 4;
const MAX_LIGHTNING = 8;
const MAX_SEGMENTS = 64;
const SOUND_SPEED = 343;
const OUTPUTS = MAX_PROBES + MAX_RAIN + 1 + MAX_LIGHTNING;
const clamp = (value, low, high) => Math.min(high, Math.max(low, Number.isFinite(value) ? value : 0));
const attenuation = (distance, humidity, temperature) => {
  const d = Math.max(0, Number.isFinite(distance) ? distance : 0);
  const h = clamp(humidity, 0, 1);
  const t = Math.max(-40, Math.min(55, Number.isFinite(temperature) ? temperature : 15));
  const absorption = (0.00012 + (1 - h) * 0.00024) * (1 + Math.max(0, 20 - t) * 0.006);
  return (1 / (1 + d * 0.035)) * Math.exp(-absorption * d);
};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

class RainDrop {
  constructor() { this.active = false; this.remaining = 0; this.phase = 0; this.frequency = 1800; this.amplitude = 0; this.direction = 0; this.decay = 0.995; }
}

class KannmuAudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = null;
    this.phase = 0;
    this.windState = 0;
    this.dc = new Float32Array(OUTPUTS);
    this.rainDrops = Array.from({ length: 96 }, () => new RainDrop());
    this.lightning = Array.from({ length: MAX_LIGHTNING }, () => ({ id: -1, pulses: [], cursor: 0 }));
    this.port.onmessage = (message) => {
      const data = message?.data;
      if (data?.type === 'frame') this.frame = data.frame;
      if (data?.type === 'reset') {
        this.frame = null;
        this.phase = 0;
        this.windState = 0;
        this.dc.fill(0);
        for (const drop of this.rainDrops) drop.active = false;
        for (const event of this.lightning) { event.id = -1; event.pulses.length = 0; event.cursor = 0; }
      }
    };
  }

  spawnRain() {
    const frame = this.frame;
    const rain = clamp(frame?.rain, 0, 1);
    if (rain <= 0) return;
    // Poisson arrivals. The fixed pool makes work bounded at every sample.
    const probability = Math.min(0.08, (2 + rain * 115) / sampleRate);
    if (Math.random() >= probability) return;
    let slot = -1;
    let oldest = Infinity;
    for (let index = 0; index < this.rainDrops.length; index += 1) {
      const drop = this.rainDrops[index];
      if (!drop.active) { slot = index; break; }
      if (drop.remaining < oldest) { oldest = drop.remaining; slot = index; }
    }
    const drop = this.rainDrops[slot];
    const radius = 0.00035 + Math.random() * 0.0028;
    // Minnaert's bubble resonance, scaled into the audible splash band.
    drop.frequency = clamp(0.25 * Math.sqrt(8 * 0.072 / (1000 * radius ** 3)) / (Math.PI * 2), 650, 7200);
    drop.remaining = Math.max(48, Math.floor(sampleRate * (0.018 + Math.random() * 0.07)));
    drop.phase = Math.random() * Math.PI * 2;
    drop.amplitude = (0.012 + Math.random() * 0.035) * (0.45 + rain * 0.95);
    drop.direction = Math.floor(Math.random() * MAX_RAIN);
    drop.decay = Math.exp(-7 / sampleRate);
    drop.active = true;
  }

  segmentDelay(segments, index) {
    let length = 0;
    for (let cursor = 1; cursor <= index; cursor += 1) length += distance(segments[cursor - 1], segments[cursor]);
    return length / SOUND_SPEED;
  }

  scheduleLightning() {
    const frame = this.frame;
    const events = Array.isArray(frame?.lightning) ? frame.lightning.slice(-MAX_LIGHTNING) : [];
    for (const event of events) {
      const segments = Array.isArray(event.segments) ? event.segments.slice(0, MAX_SEGMENTS) : [];
      if (!segments.length) continue;
      const slot = Math.abs(Math.trunc(event.id || 0)) % MAX_LIGHTNING;
      const state = this.lightning[slot];
      if (state.id === event.id) continue;
      state.id = event.id;
      state.cursor = 0;
      state.pulses = segments.map((point, index) => ({
        sample: this.sampleClock + Math.max(0, this.segmentDelay(segments, index) - clamp(event.age, 0, 60)) * sampleRate,
        energy: clamp(event.energy, 0, 1) * (1 - index / Math.max(segments.length, 1)) ** 0.45,
        distance: distance(this.frame?.listener || [0, 0, 0], point),
        duration: Math.max(0.004, clamp(event.duration, 0.004, 2) * 0.15),
      }));
    }
  }

  renderLightning(slot, sample) {
    const state = this.lightning[slot];
    let value = 0;
    for (const pulse of state.pulses) {
      const offset = sample - pulse.sample;
      if (offset < 0 || offset > pulse.duration * sampleRate) continue;
      const time = offset / sampleRate;
      const envelope = Math.exp(-time * 28) * (1 - Math.exp(-time * 180));
      const atmospheric = attenuation(pulse.distance, this.frame?.humidity, this.frame?.temperature);
      value += (Math.random() * 2 - 1) * envelope * pulse.energy * atmospheric * 0.62;
      value += Math.sin(2 * Math.PI * 92 * time) * envelope * pulse.energy * atmospheric * 0.35;
    }
    return value;
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output) return true;
    const frame = this.frame;
    this.scheduleLightning();
    const blockLength = output[0]?.length || 128;
    for (let sample = 0; sample < blockLength; sample += 1) {
      const globalSample = this.sampleClock + sample;
      this.spawnRain();
      const rain = clamp(frame?.rain, 0, 1);
      const waves = clamp(frame?.waves, 0, 1);
      const wind = frame?.wind || { x: 0, y: 0, z: 0, speed: 0, gust: 0, occlusion: 0 };
      const probes = Array.isArray(frame?.probes) ? frame.probes : [];
      this.phase += (0.0009 + waves * 0.006);
      // Four near-field water source channels read height/depth/foam from GPU probes.
      for (let index = 0; index < MAX_PROBES; index += 1) {
        const probe = probes[index] || { height: 0, depth: 0, foam: 0 };
        const depth = clamp(probe.depth, 0, 100);
        const foam = clamp(probe.foam, 0, 1);
        const height = Number.isFinite(probe.height) ? probe.height : 0;
        const frequency = 38 + depth * 1.5 + foam * 110;
        const signal = Math.sin(this.phase * frequency + index * 1.71) * (0.008 + waves * 0.018 * (0.35 + foam));
        const turbulence = (Math.sin(this.phase * (frequency * 0.37) + height * 2.1) + Math.sin(this.phase * 0.17 + index)) * waves * 0.003;
        if (output[index]) output[index][sample] = Number.isFinite(signal + turbulence) ? signal + turbulence : 0;
      }
      // Four directional rain channels let the main thread place each field in HRTF space.
      for (const drop of this.rainDrops) {
        if (!drop.active) continue;
        const envelope = drop.amplitude * Math.exp(Math.log(drop.decay) * (drop.remaining < 1 ? 0 : (sampleRate * 0.09 - drop.remaining)));
        const value = Math.sin(drop.phase) * envelope;
        const outputIndex = MAX_PROBES + drop.direction;
        if (output[outputIndex]) output[outputIndex][sample] += Number.isFinite(value) ? value : 0;
        drop.phase += 2 * Math.PI * drop.frequency / sampleRate;
        drop.remaining -= 1;
        if (drop.remaining <= 0) drop.active = false;
      }
      const noise = Math.random() * 2 - 1;
      const windCutoff = 0.004 + clamp(wind.speed, 0, 40) * 0.0009;
      this.windState += (noise - this.windState) * windCutoff;
      const windGain = (0.004 + clamp(wind.speed, 0, 40) * 0.0012) * (1 - clamp(wind.occlusion, 0, 1) * 0.72) * (0.7 + clamp(wind.gust, 0, 1) * 0.6);
      if (output[MAX_PROBES + MAX_RAIN]) output[MAX_PROBES + MAX_RAIN][sample] = this.windState * windGain;
      for (let slot = 0; slot < MAX_LIGHTNING; slot += 1) {
        const outputIndex = MAX_PROBES + MAX_RAIN + 1 + slot;
        if (output[outputIndex]) output[outputIndex][sample] = this.renderLightning(slot, globalSample);
      }
      for (let channel = 0; channel < output.length; channel += 1) {
        const bus = output[channel];
        if (!bus) continue;
        const raw = Number.isFinite(bus[sample]) ? bus[sample] : 0;
        this.dc[channel] += (raw - this.dc[channel]) * 0.00045;
        const centered = raw - this.dc[channel];
        // tanh is a bounded soft limiter. The scale is exactly -1 dBFS peak.
        const limited = Math.tanh(centered * 1.35) * 0.8912509381337456;
        bus[sample] = Number.isFinite(limited) ? limited : 0;
      }
    }
    this.sampleClock += blockLength;
    return true;
  }
}

KannmuAudioProcessor.prototype.sampleClock = 0;
registerProcessor('kannmu-audio', KannmuAudioProcessor);
