import { SOUND_BY_ID } from './sounds.js';
import { CV, radialLevel, wideBed } from './audio-space.js';

const ASSET_CACHE = 'kannmu-soundfield-assets-v1';
// Separate ownership without keeping a second PCM copy. The render thread owns
// 8 MB of short events; native looping AudioBuffers share the other 72 MB.
const LOOP_LIMIT = 72_000_000;
const EVENT_LIMIT = 8_000_000;
const BEATS = { 'binaural-alpha': 10, 'binaural-theta': 6, 'binaural-beta': 16, 'binaural-gamma': 40 };
const OUTSIDE = new Set(['water', 'nature', 'dream']);
const OUTDOOR_IDS = new Set(['traffic', 'foghorn', 'tram']);
const INDOOR_IDS = new Set(['fireplace', 'spaceship']);
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const number = (value, fallback, min, max) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
const identity = (track) => track.custom ? `local:${track.audioKey ?? track.uid}` : track.soundId;
const errorWithCode = (message, code) => Object.assign(new Error(message), { code });

const sampleErrorCode = (error) => error?.code === 'sample-budget' ? 'sample-budget' : 'sample-failed';

function trackSettings(track, state, seconds) {
  return {
    x: number(track.x, 0, -1.5, 1.5), y: number(track.y, 0, -1.5, 1.5),
    elevation: number(track.elevation, 0, -1, 1),
    motion: track.motion === 'orbit' || track.motion === 'sway' ? track.motion : 'still',
    drift: Boolean(track.drift), density: number(track.density, .3, 0, 1),
    mood: typeof track.mood === 'string' ? track.mood : typeof state.mood === 'string' ? state.mood : 'calm',
    seconds: Math.max(.025, seconds),
  };
}

function roomImpulse(context, musical = false) {
  const duration = musical ? 4.4 : 1.8;
  const size = Math.floor(context.sampleRate * duration);
  const buffer = context.createBuffer(2, size, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let previous = 0;
    for (let i = 0; i < size; i += 1) {
      const time = i / context.sampleRate;
      const pole = musical ? Math.exp(-2 * Math.PI * (720 + 7700 * Math.exp(-time * .94)) / context.sampleRate) : .67;
      previous = previous * pole + (Math.random() * 2 - 1) * (1 - pole);
      data[i] = previous * Math.min(1, time * 38) * Math.exp(-(musical ? 1.65 : 5.4) * time);
    }
    for (const [seconds, gain] of [[.016, .32], [.038, .24], [.062, .16], [.089, .14]]) {
      data[Math.floor(context.sampleRate * (seconds + .006 * channel))] += gain;
    }
  }
  return buffer;
}

export class SpatialAudioEngine {
  constructor({ getState = () => ({}), onError = () => {}, onTimerEnd = () => {}, loadLocal } = {}) {
    this.getState = getState;
    this.onError = onError;
    this.onTimerEnd = onTimerEnd;
    this.loadLocal = loadLocal;
    this.context = null;
    this.tracks = new Map();
    this.retired = new Set();
    this.automation = new WeakMap();
    this.sampleLoads = new Map();
    this.loops = new Map();
    this.loopBytes = 0;
    this.sampleReplies = new Map();
    this.nextRequest = 0;
    this.intent = 0;
    this.wanted = false;
    this.timer = null;
  }

  report(error, code, details = {}) {
    try { this.onError(error, { code, ...details }); } catch { /* an observer must not break audio */ }
  }

  initialize() {
    if (this.ready) return this.ready;
    try {
      const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AudioContextClass || typeof globalThis.AudioWorkletNode !== 'function') {
        throw errorWithCode('Web Audio worklets are unavailable in this browser or origin.', 'unsupported');
      }
      const options = { latencyHint: 'playback' };
      // A stable processing rate keeps sample memory and DSP costs predictable on hi-res outputs.
      let context;
      try { context = new AudioContextClass({ ...options, sampleRate: 48000 }); }
      catch (error) {
        if (error.name !== 'NotSupportedError') throw error;
        context = new AudioContextClass(options);
      }
      this.context = context;
      this.ready = this.setup(context).catch((error) => {
        this.ready = null;
        this.context = null;
        void context.close().catch(() => {});
        throw error;
      });
      return this.ready;
    } catch (error) {
      return Promise.reject(error);
    }
  }

  async setup(context) {
    if (!context.audioWorklet) throw errorWithCode('AudioWorklet requires a secure context.', 'unsupported');
    await context.audioWorklet.addModule(new URL('./audio-worklet.js', import.meta.url));
    this.mix = context.createGain();
    this.reverb = context.createConvolver();
    this.reverb.buffer = roomImpulse(context);
    const reverbReturn = context.createGain();
    reverbReturn.gain.value = .57;
    this.reverb.connect(reverbReturn).connect(this.mix);
    this.musicRoom = context.createConvolver();
    this.musicRoom.buffer = roomImpulse(context, true);
    this.musicRoom.connect(reverbReturn);
    const subsonic = context.createBiquadFilter();
    subsonic.type = 'highpass';
    subsonic.frequency.value = 35;
    subsonic.Q.value = Math.SQRT1_2;
    this.headroom = context.createGain();
    this.warmth = context.createBiquadFilter();
    this.warmth.type = 'peaking';
    this.warmth.frequency.value = 3450;
    this.warmth.Q.value = .88;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -15;
    compressor.knee.value = 15;
    compressor.ratio.value = 5;
    compressor.attack.value = .009;
    compressor.release.value = .32;
    this.level = context.createGain();
    this.mastering = new AudioWorkletNode(context, 'soundfield-master', { channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
    this.playback = context.createGain();
    this.timerLevel = context.createGain();
    this.playback.gain.value = 0;
    this.mix.connect(subsonic).connect(this.warmth).connect(this.headroom).connect(compressor)
      .connect(this.mastering).connect(this.level).connect(this.playback).connect(this.timerLevel).connect(context.destination);
    this.silentBus = context.createGain();
    this.silentBus.gain.value = 0;
    this.silentBus.connect(context.destination);
    this.sampleBank = new AudioWorkletNode(context, 'soundfield-bank', { numberOfInputs: 0, outputChannelCount: [1] });
    this.sampleBank.connect(this.silentBus);
    this.sampleBank.port.onmessage = ({ data: { id, reason } }) => {
      const request = this.sampleReplies.get(id);
      if (!request) return;
      this.sampleReplies.delete(id);
      if (reason) request.reject(errorWithCode('The short-event PCM pool is full.', 'sample-budget'));
      else request.resolve(true);
    };
    this.sampleBank.onprocessorerror = () => {
      const error = errorWithCode('The decoded audio cache could not run.', 'sample-failed');
      this.sampleBankError = error;
      for (const request of this.sampleReplies.values()) request.reject(error);
      this.sampleReplies.clear();
      this.report(error, 'sample-failed');
    };
    if (globalThis.navigator?.audioSession) {
      try { globalThis.navigator.audioSession.type = 'ambient'; } catch { /* leave browser default */ }
    }
    for (const pending of this.retired) this.disposeTrack(pending);
    if (this.timer && this.timer.end == null) this.scheduleTimer(this.timer);
  }

  async ensure() {
    try {
      const ready = this.initialize();
      const context = this.context;
      // Invoke resume from the caller's gesture, before awaiting module download.
      const resume = context ? context.resume() : Promise.resolve();
      await Promise.all([ready, resume]);
      if (this.suspending) await this.suspending;
      if (context.state !== 'running') await context.resume();
      return true;
    } catch (error) {
      this.report(error, error.code || 'audio-start');
      return false;
    }
  }

  ramp(param, target, time, duration) {
    const previous = this.automation.get(param);
    if (previous?.to === target) return;
    const progress = previous ? clamp((time - previous.start) / (previous.end - previous.start), 0, 1) : 0;
    // Reconstruct the envelope at interruption time (also on browsers without cancelAndHoldAtTime).
    // End the exponential with a short tangent-like tail so silence is exactly zero.
    const tail = Math.exp(-5);
    const residual = progress < 5 / 6 ? Math.exp(-6 * progress) : tail * 6 * (1 - progress);
    const from = previous ? previous.to + (previous.from - previous.to) * residual : param.value;
    // Knob/drag updates specify a time constant; transport and morphs specify a finish time.
    const end = time + Math.max(.004, duration <= .1 ? 6 * duration : duration);
    param.cancelScheduledValues(time);
    param.setValueAtTime(from, time);
    const span = end - time;
    param.setTargetAtTime(target, time, span / 6);
    param.setValueAtTime(target + (from - target) * tail, time + span * 5 / 6);
    param.linearRampToValueAtTime(target, end);
    this.automation.set(param, { from, to: target, start: time, end });
  }

  async start({ fadeSeconds = 1.15 } = {}) {
    this.wanted = true;
    const intent = ++this.intent;
    this.stopPauseCue();
    const ready = await this.ensure();
    if (intent !== this.intent) {
      if (!this.wanted && ready && !this.pauseCue) this.suspend(this.intent);
      return false;
    }
    if (!ready) { this.wanted = false; return false; }
    this.sync();
    const now = this.context.currentTime;
    this.ramp(this.playback.gain, 1, now, fadeSeconds);
    if (!this.timer) this.rampTimerToOne(now);
    return true;
  }

  stopPauseCue() {
    if (!this.pauseCue) return;
    this.pauseCue();
    this.pauseCue = null;
  }

  pause({ fadeSeconds = .72 } = {}) {
    if (!this.wanted && this.pauseCue) return;
    this.wanted = false;
    const intent = ++this.intent;
    this.stopPauseCue();
    if (!this.playback || this.context?.state !== 'running') return;
    const now = this.context.currentTime;
    const fade = number(fadeSeconds, .72, .015, 180);
    this.ramp(this.playback.gain, 0, now, fade);
    this.pauseCue = this.cue(now + fade + .016, () => {
      this.pauseCue = null;
      this.suspend(intent);
    });
  }

  suspend(intent) {
    if (this.wanted || this.intent !== intent || this.context?.state !== 'running') return;
    const context = this.context;
    const promise = context.suspend().then(() => {
      for (const entry of this.retired) this.disposeTrack(entry);
    }).catch((error) => this.report(error, 'audio-suspend'));
    this.suspending = promise;
    void promise.finally(() => { if (this.suspending === promise) this.suspending = null; });
  }

  cue(time, callback) {
    const source = this.context.createConstantSource();
    source.offset.value = 0;
    source.connect(this.silentBus);
    source.onended = () => {
      source.disconnect();
      callback();
    };
    source.start();
    source.stop(time);
    return () => {
      source.onended = null;
      try { source.stop(); } catch { /* already stopped */ }
      source.disconnect();
    };
  }

  sync({ morphSeconds = 0 } = {}) {
    if (!this.playback) return;
    const state = this.getState();
    const desired = new Map((state.tracks || []).map((track) => [track.uid, track]));
    const time = this.context.currentTime;
    const morph = number(morphSeconds, 0, 0, 12);
    const warmth = number(state.warmth, .2, 0, 1);
    this.ramp(this.warmth.gain, -warmth * 6.5, time, morph || .19);
    const muteChanged = this.masterMuted !== Boolean(state.masterMuted);
    this.masterMuted = Boolean(state.masterMuted);
    this.ramp(this.level.gain, this.masterMuted ? 0 : number(state.volume, .72, 0, 1), time, morph || (muteChanged ? .9 : .08));
    this.updateMastering(state);
    for (const [uid, entry] of this.tracks) {
      const track = desired.get(uid);
      if (!track || identity(track) !== entry.identity) this.removeTrack(uid, morph || .72);
    }
    desired.forEach((track) => {
      if (this.tracks.has(track.uid)) this.updateTrack(track, morph || undefined, state);
      else if (this.wanted) this.createTrack(track, morph || undefined, state);
    });
  }

  updateMastering(state) {
    const active = (state.tracks || []).filter(t => !t.muted && (!state.soloUid || t.uid === state.soloUid) && t.volume !== 0);
    const contributors = active.reduce((sum, t) => sum + Math.min(1, number(t.volume, .22, 0, 1) / .16), 0);
    // Two full tracks at unity; reclaim headroom gradually from the third.
    this.ramp(this.headroom.gain, (2 / Math.max(2, contributors)) ** .32, this.context.currentTime, .85);
    const meanGain = active.reduce((sum, t) => sum + number(t.volume, .22, 0, 1) * radialLevel(Math.hypot(t.x || 0, t.y || 0)), 0) / Math.max(1, active.length);
    // Mastering precedes the user's master fader. Lowering all the track faders
    // also lowers the reference, so the leveler never undoes deliberate fades.
    const strength = clamp((contributors - 2) / 6, 0, 1);
    const target = Math.min(1, meanGain / .28) ** 2 * 10 ** ((-15 + .691) / 10);
    if (this.masterReference !== target || this.masterStrength !== strength) {
      this.masterReference = target; this.masterStrength = strength;
      this.mastering.port.postMessage({ target, strength });
    }
  }

  createTrack(track, fadeSeconds = .92, state = this.getState()) {
    if (!this.playback || this.tracks.has(track.uid)) return;
    const definition = track.custom ? { id: track.soundId, custom: true, kind: 'sample', cutoff: 16000, color: 'pink' } : SOUND_BY_ID.get(track.soundId);
    if (!definition) return;
    const context = this.context;
    const entry = {
      definition, identity: identity(track), uid: track.uid, gain: context.createGain(),
      gate: context.createGain(), analyser: context.createAnalyser(), nodes: [], stop: [], replies: new Map(), active: true,
    };
    entry.gain.gain.value = 0;
    entry.gate.gain.value = track.muted || (state.soloUid && state.soloUid !== track.uid) ? 0 : 1;
    entry.analyser.fftSize = 1024;
    entry.analyser.smoothingTimeConstant = .62;
    entry.spectrum = new Float32Array(entry.analyser.frequencyBinCount);
    entry.nodes.push(entry.gain, entry.gate, entry.analyser);
    const binaural = definition.kind === 'binaural';
    try {
      if (binaural) this.buildBinaural(entry, track);
      else this.buildSpatial(entry, track, state);
      entry.analyser.connect(this.mix);
      this.tracks.set(track.uid, entry);
      this.updateTrack(track, fadeSeconds, state);
      if (!binaural) void this.loadTrackSamples(entry, track);
    } catch (error) {
      this.tracks.delete(track.uid);
      this.disposeTrack(entry);
      this.report(error, 'audio-track', { uid: track.uid, soundId: track.soundId });
    }
  }

  buildBinaural(entry, track) {
    const context = this.context;
    const merger = context.createChannelMerger(2);
    const left = context.createOscillator();
    const right = context.createOscillator();
    const tone = context.createBiquadFilter();
    tone.type = 'lowpass';
    tone.Q.value = .1;
    const now = context.currentTime;
    const carrier = number(track.carrier, entry.definition.pitch, 40, 1000);
    const difference = number(track.difference ?? track.beat, BEATS[entry.definition.id], .1, 80);
    left.frequency.value = carrier;
    right.frequency.value = carrier + difference;
    left.connect(merger, 0, 0);
    right.connect(merger, 0, 1);
    const floor = new AudioWorkletNode(context, 'soundfield-beat-floor', {
      numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 1],
    });
    const floorLevel = context.createGain();
    floorLevel.gain.value = 0;
    const breath = context.createGain();
    breath.gain.value = 1;
    floor.connect(floorLevel, 0).connect(tone);
    floor.connect(breath.gain, 1);
    // Tone and floor remain dual-mono throughout this path, without send or crossfeed.
    merger.connect(tone).connect(breath).connect(entry.gain).connect(entry.gate).connect(entry.analyser);
    entry.floorLevel = floorLevel;
    entry.stop.push(() => floor.port.postMessage('dispose'));
    entry.nodes.push(floor, floorLevel, breath);
    for (const oscillator of [left, right]) {
      oscillator.start(now + .01);
      entry.stop.push(() => oscillator.stop());
      entry.nodes.push(oscillator);
    }
    entry.nodes.push(merger, tone);
    entry.tone = tone;
    entry.ears = [left, right];
  }

  buildSpatial(entry, track, state) {
    const context = this.context;
    const source = new AudioWorkletNode(context, 'soundfield-source', {
      numberOfInputs: 0, numberOfOutputs: 4, outputChannelCount: [2, CV.count, 2, 2],
      processorOptions: { definition: entry.definition, settings: trackSettings(track, state, .08) },
    });
    source.port.onmessage = ({ data }) => {
      if (data.type === 'sample') {
        entry.replies.get(data.id)?.(data.found);
        entry.replies.delete(data.id);
      } else if (data.type === 'position') {
        if (entry.active && this.dragUid !== entry.uid) entry.renderPosition = { x: data.x, y: data.y };
      } else if (data.type === 'disposed') source.port.close();
    };
    source.onprocessorerror = () => {
      if (!entry.active) return;
      for (const reply of entry.replies.values()) reply(false);
      entry.replies.clear();
      entry.failed = true;
      this.report(errorWithCode('A spatial sound processor stopped.', 'worklet'), 'worklet', { uid: entry.uid, soundId: entry.definition.id });
    };
    entry.source = source;
    const def = entry.definition;
    const remember = (...nodes) => entry.nodes.push(...nodes);
    const filter = (type, frequency, q) => {
      const node = context.createBiquadFilter();
      node.type = type; node.frequency.value = frequency; node.Q.value = q;
      remember(node);
      return node;
    };
    const gain = (value) => {
      const node = context.createGain();
      node.gain.value = value; remember(node); return node;
    };
    const position = context.createChannelSplitter(CV.count);
    source.connect(position, 1);
    const control = (param, lane) => position.connect(param, lane);
    const stereoMix = gain(state.spatialMode === 'stereo' ? 1 : 0);
    const hrtfMix = gain(1 - stereoMix.gain.value);
    const emitter = (input, channel, lane, level = 1) => {
      const feed = gain(level);
      input.connect(feed, channel);
      const hrtf = context.createPanner();
      hrtf.panningModel = 'HRTF'; hrtf.rolloffFactor = 0;
      hrtf.positionX.value = hrtf.positionY.value = hrtf.positionZ.value = 0;
      const speaker = context.createStereoPanner();
      control(hrtf.positionX, lane); control(hrtf.positionY, CV.height);
      control(hrtf.positionZ, lane + 1); control(speaker.pan, lane + 2);
      feed.connect(hrtf).connect(hrtfMix);
      feed.connect(speaker).connect(stereoMix);
      remember(hrtf, speaker);
    };
    const fallback = gain(1), bedInput = gain(1);
    source.connect(fallback, 0).connect(bedInput);
    if (wideBed(def)) {
      // Preserve actual recording channels. Mono is upmixed before splitting;
      // a small phase-only side component widens it without a slapback echo.
      bedInput.channelCount = 2; bedInput.channelCountMode = 'explicit';
      const split = context.createChannelSplitter(2);
      bedInput.connect(split);
      const side = gain(1), dry = gain(.77), diffuse = gain(.23);
      const allpass = filter('allpass', 770, .65);
      split.connect(dry, 1).connect(side);
      split.connect(allpass, 1).connect(diffuse).connect(side);
      emitter(split, 0, CV.bedL, .5); emitter(side, 0, CV.bedR, .5);
      remember(split);
    } else emitter(bedInput, 0, CV.bedL);
    if (def.event) {
      const events = context.createChannelSplitter(2);
      source.connect(events, 2);
      emitter(events, 0, CV.eventL); emitter(events, 1, CV.eventR);
      remember(events);
    }
    const tone = filter('lowpass', def.cutoff || 12000, .63);
    const pane = filter('lowpass', context.sampleRate * .49, Math.SQRT1_2);
    const rear = filter('peaking', 4300, 1.05);
    const focus = filter('peaking', 0, .62);
    focus.gain.value = def.kind === 'noise' || def.custom ? 1.25 : 0;
    const lightHP = { bird: 165, bell: 135, note: 92, page: 145 }[def.event] || 12;
    const clear = filter('highpass', lightHP, Math.SQRT1_2);
    const spatialLevel = gain(0), wet = gain(0);
    control(tone.detune, CV.air); control(rear.gain, CV.rear); control(focus.frequency, CV.focus);
    control(spatialLevel.gain, CV.level); control(wet.gain, CV.wet);
    const room = def.category === 'music' ? this.musicRoom : this.reverb;
    stereoMix.connect(clear); hrtfMix.connect(clear);
    clear.connect(focus).connect(tone).connect(pane).connect(rear).connect(spatialLevel)
      .connect(entry.gain).connect(entry.gate).connect(entry.analyser);
    entry.gate.connect(wet).connect(room);
    if (def.event) {
      // Individual strikes carry an independent diffuse send, under the same
      // user gain, gate, distance and filtering as the dry event.
      const eventTone = filter('lowpass', def.cutoff || 12000, .63);
      const eventPane = filter('lowpass', context.sampleRate * .49, Math.SQRT1_2);
      const eventGain = gain(0), eventGate = gain(entry.gate.gain.value), eventRange = gain(0);
      control(eventTone.detune, CV.air); control(eventRange.gain, CV.level);
      source.connect(eventTone, 3).connect(eventPane).connect(eventRange).connect(eventGain).connect(eventGate).connect(room);
      Object.assign(entry, { eventTone, eventPane, eventGain, eventGate });
    }
    Object.assign(entry, { tone, pane, stereoMix, hrtfMix, position, fallback, bedInput });
    remember(source, position);
  }

  updateTrack(track, durationSeconds = .08, state = this.getState()) {
    const entry = this.tracks.get(track.uid);
    if (!entry?.active) return;
    const time = this.context.currentTime;
    const duration = number(durationSeconds, .08, .025, 12);
    const settings = trackSettings(track, state, duration);
    const prior = entry.settings;
    const volume = number(track.volume, .22, 0, 1);
    if (entry.volume !== volume || entry.muted !== track.muted) {
      entry.volume = volume; entry.muted = track.muted;
      this.updateMastering(state);
    }
    const tone = number(track.tone, .62, 0, 1);
    const audible = track.muted || (state.soloUid && state.soloUid !== track.uid) ? 0 : 1;
    const gateFade = audible ? .92 : .72;
    this.ramp(entry.gate.gain, audible, time, gateFade);
    const def = entry.definition;
    const outside = !INDOOR_IDS.has(def.id) && (OUTSIDE.has(def.category) || OUTDOOR_IDS.has(def.id));
    settings.shelter = outside ? number(state.shelter, .15, 0, 1) : 0;
    settings.dragging = this.dragUid === track.uid;
    const distance = Math.min(1, Math.hypot(settings.x, settings.y));
    if (entry.ears) {
      const carrier = number(track.carrier, entry.definition.pitch, 40, 1000);
      const difference = number(track.difference ?? track.beat, BEATS[entry.definition.id], .1, 80);
      this.ramp(entry.ears[0].frequency, carrier, time, duration);
      this.ramp(entry.ears[1].frequency, carrier + difference, time, duration);
      this.ramp(entry.tone.frequency, 260 + tone ** 1.7 * 7200, time, duration);
      this.ramp(entry.gain.gain, volume * .41 * radialLevel(distance), time, duration);
      this.ramp(entry.floorLevel.gain, number(track.beatNoise, .12, 0, 1) * .085, time, duration);
    } else {
      if (!prior || Object.keys(settings).some((key) => key !== 'seconds' && prior[key] !== settings[key])) {
        entry.source.port.postMessage({ type: 'settings', settings });
      }
      const gain = volume * (1 - settings.shelter * .13);
      const hz = clamp((def.cutoff || 12000) * (.32 + tone * 1.06), 140, this.context.sampleRate * .47);
      // A second two-pole filter closes like glass without suppressing the low mids.
      const pane = this.context.sampleRate * .49 * (1650 / (this.context.sampleRate * .49)) ** settings.shelter;
      this.ramp(entry.tone.frequency, hz, time, duration);
      this.ramp(entry.pane.frequency, pane, time, duration);
      this.ramp(entry.gain.gain, gain, time, duration);
      if (entry.eventGain) {
        this.ramp(entry.eventTone.frequency, hz, time, duration);
        this.ramp(entry.eventPane.frequency, pane, time, duration);
        this.ramp(entry.eventGain.gain, gain, time, duration);
        this.ramp(entry.eventGate.gain, audible, time, gateFade);
      }
      const stereo = state.spatialMode === 'stereo' ? 1 : 0;
      this.ramp(entry.stereoMix.gain, stereo, time, .15);
      this.ramp(entry.hrtfMix.gain, 1 - stereo, time, .15);
    }
    entry.settings = settings;
  }

  motionPosition(uid) {
    const entry = this.tracks.get(uid);
    if (!this.wanted || this.context?.state !== 'running' || this.dragUid === uid || !entry?.settings || entry.settings.motion === 'still') return null;
    return entry.renderPosition || null;
  }

  setDragging(uid = null) {
    const previous = this.dragUid;
    if (previous === uid) return;
    this.dragUid = uid;
    const state = this.getState();
    for (const track of state.tracks || []) {
      if (track.uid !== uid && track.uid !== previous) continue;
      const entry = this.tracks.get(track.uid);
      if (entry) entry.renderPosition = null;
      this.updateTrack(track, .035, state);
    }
  }

  removeTrack(uid, fadeSeconds = .72) {
    const entry = this.tracks.get(uid);
    if (!entry) return;
    this.tracks.delete(uid);
    entry.active = false;
    if (this.context.state !== 'running') { this.disposeTrack(entry); return; }
    const now = this.context.currentTime;
    const fade = number(fadeSeconds, .72, .02, 12);
    this.ramp(entry.gain.gain, 0, now, fade);
    if (entry.eventGain) this.ramp(entry.eventGain.gain, 0, now, fade);
    this.retired.add(entry);
    entry.cancelDisposal = this.cue(now + fade + .012, () => {
      entry.cancelDisposal = null;
      this.disposeTrack(entry);
    });
  }

  clearTracks(fadeSeconds = .72) {
    for (const uid of this.tracks.keys()) this.removeTrack(uid, fadeSeconds);
  }

  disposeTrack(entry) {
    this.retired.delete(entry);
    entry.active = false;
    if (entry.loop) { entry.loop.pins--; entry.loop = null; }
    entry.cancelDisposal?.();
    for (const reply of entry.replies.values()) reply(false);
    entry.replies.clear();
    entry.source?.port.postMessage({ type: 'dispose' });
    for (const stop of entry.stop) {
      try { stop(); } catch { /* the node already ended */ }
    }
    for (const node of entry.nodes) node.disconnect();
  }

  readLowFrequency(uid) {
    const entry = this.tracks.get(uid);
    if (!entry || this.context.state !== 'running') return 0;
    entry.analyser.getFloatFrequencyData(entry.spectrum);
    const binHz = this.context.sampleRate / entry.analyser.fftSize;
    const first = Math.max(1, Math.ceil(38 / binHz));
    const last = Math.min(entry.spectrum.length - 1, Math.ceil(285 / binHz));
    let sum = 0;
    for (let bin = first; bin <= last; bin += 1) sum += 10 ** (entry.spectrum[bin] / 10);
    return clamp(Math.sqrt(sum / Math.max(1, last - first + 1)) * 29, 0, 1);
  }

  async prepareLocal(key, bytes) {
    try {
      await this.getLoop(`local:${key}`, () => bytes, true);
      return true;
    } catch (error) {
      this.report(error, sampleErrorCode(error), { key, cause: error.code });
      throw error;
    }
  }

  async decode(load) {
    let data = await load();
    if (typeof data?.arrayBuffer === 'function') data = await data.arrayBuffer();
    if (!data) throw errorWithCode('The local audio clip is not stored on this device.', 'local-missing');
    if (typeof data.getChannelData === 'function') return data;
    // Import before Play or while suspended must never wait for the render thread.
    const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    const decoder = this.context || new Offline(2, 1, 48000);
    try { return await decoder.decodeAudioData(data.slice(0)); }
    catch { throw errorWithCode('The audio clip format could not be decoded.', 'decode'); }
  }

  getLoop(key, load, local = false) {
    const cached = this.loops.get(key);
    if (cached) { this.loops.delete(key); this.loops.set(key, cached); return Promise.resolve(cached); }
    if (this.sampleLoads.has(key)) return this.sampleLoads.get(key);
    const pending = (async () => {
      const buffer = await this.decode(load);
      const bytes = 4 * buffer.length * buffer.numberOfChannels;
      if (!bytes || bytes > LOOP_LIMIT) throw errorWithCode('The loop exceeds the 72 MB loop pool.', 'sample-budget');
      for (const [oldKey, old] of this.loops) {
        if (this.loopBytes + bytes <= LOOP_LIMIT) break;
        if (!old.pins) { this.loops.delete(oldKey); this.loopBytes -= old.bytes; }
      }
      if (this.loopBytes + bytes > LOOP_LIMIT) throw errorWithCode('The active scene fills the loop pool.', 'sample-budget');
      const overlap = Math.min(buffer.length >> 2, Math.floor(buffer.sampleRate * (local ? .95 : 2.45)));
      // Preblend the tail in-place, then loop from the sample following the
      // blended head. The native source needs no JS scheduling or second buffer.
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const pcm = buffer.getChannelData(c);
        for (let i = 0; i < overlap; i++) {
          const angle = i / overlap * Math.PI / 2;
          const tail = buffer.length - overlap + i;
          pcm[tail] = pcm[tail] * Math.cos(angle) + pcm[i] * Math.sin(angle);
        }
      }
      const clip = { buffer, bytes, pins: 0, loopStart: overlap / buffer.sampleRate };
      this.loops.set(key, clip);
      this.loopBytes += bytes;
      return clip;
    })();
    this.sampleLoads.set(key, pending);
    void pending.finally(() => this.sampleLoads.delete(key)).catch(() => {});
    return pending;
  }

  async useLoop(entry, key, load) {
    try {
      const clip = await this.getLoop(key, load, entry.definition.custom);
      if (!entry.active || entry.failed) return;
      clip.pins++;
      entry.loop = clip;
      const context = this.context;
      const loop = context.createBufferSource();
      loop.buffer = clip.buffer;
      loop.loop = true;
      loop.loopStart = clip.loopStart;
      loop.loopEnd = clip.buffer.duration;
      const blend = context.createGain();
      blend.gain.value = 0;
      loop.connect(blend).connect(entry.bedInput);
      if (!entry.definition.custom) entry.position.connect(loop.playbackRate, CV.rate);
      const time = context.currentTime;
      blend.gain.setValueAtTime(0, time);
      blend.gain.linearRampToValueAtTime(1, time + .85);
      this.ramp(entry.fallback.gain, 0, time, .85);
      loop.start(time, entry.definition.custom ? 0 : clip.loopStart + Math.random() * (clip.buffer.duration - clip.loopStart));
      entry.source.port.postMessage({ type: 'recording', fade: .86 });
      entry.nodes.push(loop, blend);
      entry.stop.push(() => loop.stop());
      entry.nativeLoop = loop;
    } catch (error) {
      if (entry.active) this.report(error, sampleErrorCode(error), { uid: entry.uid, soundId: entry.definition.id, cause: error.code, slot: 'loop', fallback: !entry.definition.custom });
    }
  }

  loadDecoded(key, load) {
    if (this.sampleLoads.has(key)) return this.sampleLoads.get(key);
    const pending = (async () => {
      const decoded = await this.decode(load);
      const count = Math.min(2, decoded.numberOfChannels);
      if (!count || decoded.length * count * Float32Array.BYTES_PER_ELEMENT > EVENT_LIMIT) {
        throw errorWithCode('The sample exceeds the 8 MB event pool.', 'sample-budget');
      }
      if (this.sampleBankError) throw this.sampleBankError;
      const channels = Array.from({ length: count }, (_, index) => decoded.getChannelData(index).slice());
      const id = ++this.nextRequest;
      return new Promise((resolve, reject) => {
        this.sampleReplies.set(id, { resolve, reject });
        try { this.sampleBank.port.postMessage({ id, key, channels }, channels.map((channel) => channel.buffer)); }
        catch (error) { this.sampleReplies.delete(id); reject(error); }
      });
    })();
    this.sampleLoads.set(key, pending);
    void pending.finally(() => this.sampleLoads.delete(key)).catch(() => {});
    return pending;
  }

  attach(entry, slot, key) {
    if (!entry.active || entry.failed) return Promise.resolve(false);
    const id = ++this.nextRequest;
    return new Promise((resolve) => {
      entry.replies.set(id, resolve);
      entry.source.port.postMessage({ type: 'sample', id, slot, key });
    });
  }

  async useSample(entry, slot, key, load) {
    try {
      if (await this.attach(entry, slot, key) || !entry.active || entry.failed) return;
      await this.loadDecoded(key, load);
      if (entry.active && !entry.failed && !(await this.attach(entry, slot, key))) {
        throw errorWithCode('The decoded clip was evicted before it could be used.', 'sample-budget');
      }
    } catch (error) {
      if (entry.active) this.report(error, sampleErrorCode(error), { uid: entry.uid, soundId: entry.definition.id, cause: error.code, slot, fallback: true });
    }
  }

  async loadTrackSamples(entry, track) {
    if (track.custom) {
      await this.useLoop(entry, entry.identity, () => track.buffer || this.loadLocal?.(track.audioKey));
      return;
    }
    if (entry.definition.category === 'color') return;
    this.manifest ??= import('./samples.js').catch((error) => {
      this.manifest = null;
      throw error;
    });
    try {
      const { LOOP_SAMPLES, EVENT_SAMPLES } = await this.manifest;
      if (!entry.active) return;
      const def = entry.definition;
      const loop = LOOP_SAMPLES[def.id];
      const event = !def.recordingOnly && EVENT_SAMPLES[def.event];
      if (def.recordingOnly && !loop) throw new Error(`Missing recording mapping for ${def.id}.`);
      if (loop) void this.useLoop(entry, loop, () => this.fetchSample(loop));
      if (event) void this.useSample(entry, 'event', event, () => this.fetchSample(event));
    } catch (error) {
      if (entry.active) this.report(error, 'sample-failed', { uid: entry.uid, soundId: entry.definition.id, slot: 'manifest', fallback: true });
    }
  }

  async fetchSample(url) {
    if (!this.assetCache) this.assetCache = (globalThis.caches?.open(ASSET_CACHE) || Promise.resolve(null)).catch(() => null);
    const cache = await this.assetCache;
    const hit = await cache?.match(url).catch(() => null);
    if (hit?.ok) return hit.arrayBuffer();
    const response = await fetch(url);
    if (!response.ok) throw errorWithCode(`Sample request returned ${response.status}.`, 'sample-unavailable');
    if (cache && response.type !== 'opaque') void cache.put(url, response.clone()).catch(() => {});
    return response.arrayBuffer();
  }

  setTimer(seconds, fadeSeconds = 15, { chime = false, continuePlaying = false } = {}) {
    if (!Number.isFinite(seconds) || seconds <= 0) { this.cancelTimer(); return; }
    this.timer?.cancelEnd?.();
    this.timer?.cancelChime?.();
    const fade = !continuePlaying && Number.isFinite(fadeSeconds) && fadeSeconds > 0 ? clamp(fadeSeconds, 15, 180) : 0;
    this.timer = { duration: Math.max(.05, seconds), fade, chime, continuePlaying, end: null };
    if (this.timerLevel) this.scheduleTimer(this.timer);
  }

  scheduleTimer(timer) {
    const now = this.context.currentTime;
    timer.end = now + timer.duration;
    const fadeStart = Math.max(now, timer.end - timer.fade);
    const current = this.holdTimerGain(now);
    if (timer.fade) {
      if (fadeStart > now) {
        this.timerLevel.gain.linearRampToValueAtTime(1, Math.min(fadeStart, now + .18));
        this.timerLevel.gain.setValueAtTime(1, fadeStart);
      }
      this.timerLevel.gain.linearRampToValueAtTime(0, timer.end);
    } else this.timerLevel.gain.linearRampToValueAtTime(1, now + .18);
    this.timerEnvelope = { start: now, current, resetEnd: fadeStart > now && timer.fade ? Math.min(fadeStart, now + .18) : now + .18, fadeStart, end: timer.end, fade: timer.fade };
    timer.cancelEnd = this.cue(timer.end, () => {
      if (this.timer !== timer) return;
      this.timer = null;
      if (timer.fade && !timer.continuePlaying) this.pause({ fadeSeconds: .015 });
      if (timer.continuePlaying) this.rampTimerToOne(this.context.currentTime);
      try { this.onTimerEnd(); } catch { /* callback is independent of audio */ }
    });
    if (timer.chime) timer.cancelChime = this.playChime(timer.fade ? Math.max(now + .015, timer.end - 6.5) : timer.end);
  }

  holdTimerGain(now) {
    const envelope = this.timerEnvelope;
    let current = 1;
    if (envelope) {
      const from = envelope.fade && envelope.fadeStart === envelope.start ? envelope.current : 1;
      if (envelope.fade && now >= envelope.fadeStart) current = from * (1 - clamp((now - envelope.fadeStart) / (envelope.end - envelope.fadeStart), 0, 1));
      else current = envelope.current + (1 - envelope.current) * clamp((now - envelope.start) / (envelope.resetEnd - envelope.start), 0, 1);
    }
    this.timerLevel.gain.cancelScheduledValues(now);
    this.timerLevel.gain.setValueAtTime(current, now);
    return current;
  }

  rampTimerToOne(now) {
    const current = this.holdTimerGain(now);
    this.timerLevel.gain.linearRampToValueAtTime(1, now + .15);
    this.timerEnvelope = { start: now, current, resetEnd: now + .15, fade: 0 };
  }

  cancelTimer() {
    this.timer?.cancelEnd?.();
    this.timer?.cancelChime?.();
    this.timer = null;
    if (this.timerLevel) this.rampTimerToOne(this.context.currentTime);
  }

  timerRemaining() {
    return this.timer ? this.timer.end == null ? this.timer.duration : Math.max(0, this.timer.end - this.context.currentTime) : null;
  }

  playChime(time) {
    if (!this.mix) return () => {};
    const context = this.context;
    const start = Math.max(context.currentTime + .008, time ?? 0);
    const voices = [[1, .075, 5.2], [2.708, .036, 3.2], [4.84, .014, 1.7], [5.21, .006, .8]].map(([ratio, volume, length]) => {
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.frequency.value = 146.83 * ratio;
      envelope.gain.value = 0;
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(volume, start + .054);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + length);
      envelope.gain.linearRampToValueAtTime(0, start + length + .04);
      oscillator.connect(envelope).connect(this.mix);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(start);
      oscillator.stop(start + length + .045);
      return oscillator;
    });
    return () => {
      for (const voice of voices) {
        try { voice.stop(); } catch { /* already ended */ }
      }
    };
  }
}
