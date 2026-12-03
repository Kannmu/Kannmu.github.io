import { SOUND_BY_ID } from './sounds.js?v=10';
import { BEARINGS, BUS_CHANNELS, TAU, environmentFamily, radialLevel } from './audio-space.js?v=10';

const ASSET_CACHE = 'kannmu-soundfield-assets-v1';
// Separate ownership without keeping a second PCM copy. The render thread owns
// 8 MB of short events; native looping AudioBuffers share the other 72 MB.
const LOOP_LIMIT = 72_000_000;
const EVENT_LIMIT = 8_000_000;
const TAU4 = Math.PI / 2;
const JUMP_FADE = 3;
const crossfade = (reverse) => Float32Array.from({ length: 129 }, (_, i) => {
  const t = reverse ? 1 - i / 128 : i / 128;
  return Math.sin(t * TAU4);
});
const FADE_IN = crossfade(false), FADE_OUT = crossfade(true);
const JUMP_EXCEPT = new Set(['vinyl', 'clock', 'keyboard', 'snow', 'writing']);
const BEATS = { 'binaural-alpha': 10, 'binaural-theta': 6, 'binaural-beta': 16, 'binaural-gamma': 40 };
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const number = (value, fallback, min, max) => Number.isFinite(value) ? clamp(value, min, max) : fallback;
const identity = (track) => track.custom ? `local:${track.audioKey ?? track.uid}` : track.soundId;
const errorWithCode = (message, code) => Object.assign(new Error(message), { code });

const sampleErrorCode = (error) => error?.code === 'sample-budget' ? 'sample-budget' : 'sample-failed';
const canSynthesize = (definition) => !definition.custom && (!definition.recordingOnly || Boolean(definition.event));

function trackSettings(track, state, seconds) {
  const scene = state.scene || state, device = state.device || state;
  return {
    x: number(track.x, 0, -1.5, 1.5), y: number(track.y, 0, -1.5, 1.5),
    elevation: number(track.elevation, 0, -1, 1),
    motion: ['orbit', 'sway', 'wander'].includes(track.motion) ? track.motion : 'still',
    motionSpeed: number(track.motionSpeed, 1, .25, 2),
    breathMode: ['off', 'natural', 'slow'].includes(track.breathMode) ? track.breathMode : track.breathe || track.drift ? 'natural' : 'off',
    drift: Boolean(track.breathe || track.drift), density: number(track.density, .3, 0, 1),
    mood: track.mood || scene.mood || 'calm', harmonyMood: scene.mood || 'calm',
    seconds: Math.max(.025, seconds), room: scene.room || 'outdoor',
    frontBack: number(device.frontBack, .5, 0, 1), space: number(device.space, .5, 0, 1), mode: device.spatialMode,
    respond: Boolean(scene.respond), harmony: Boolean(scene.harmony),
  };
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
      const options = { latencyHint: 'interactive' };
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
    await context.audioWorklet.addModule(new URL('./audio-worklet.js?v=10', import.meta.url));
    this.mix = context.createGain();
    this.reverb = new AudioWorkletNode(context, 'soundfield-room', { channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
    this.reverb.connect(this.mix);
    this.reverb.onprocessorerror = () => this.report(errorWithCode('The room processor stopped.', 'worklet'), 'worklet');
    this.spatialBus = context.createChannelSplitter(BUS_CHANNELS);
    this.hrtfMix = context.createGain(); this.stereoMix = context.createGain();
    this.hrtfMix.connect(this.mix); this.stereoMix.connect(this.mix);
    const timing = new AudioWorkletNode(context, 'soundfield-head-timing', {
      numberOfInputs: BUS_CHANNELS, channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2],
    });
    this.headWidth = timing.parameters.get('width');
    timing.connect(this.hrtfMix);
    timing.onprocessorerror = () => this.report(errorWithCode('The headphone timing processor stopped.', 'worklet'), 'worklet');
    for (let lane = 0; lane < BUS_CHANNELS; lane++) {
      const a = TAU * lane / BEARINGS, pole = lane >= BEARINGS;
      const panner = context.createPanner();
      panner.rolloffFactor = 0; panner.panningModel = 'HRTF';
      panner.positionX.value = pole ? 0 : Math.sin(a); panner.positionZ.value = pole ? 0 : -Math.cos(a);
      panner.positionY.value = pole ? (lane === BEARINGS ? -1 : 1) : 0;
      this.spatialBus.connect(panner, lane).connect(timing, 0, lane);
      const speaker = context.createStereoPanner(); speaker.pan.value = pole ? 0 : Math.sin(a);
      this.spatialBus.connect(speaker, lane).connect(this.stereoMix);
    }
    this.air = context.createGain(); this.air.gain.value = 0;

    const subsonic = context.createBiquadFilter();
    subsonic.type = 'highpass';
    subsonic.frequency.value = 26;
    subsonic.Q.value = Math.SQRT1_2;
    this.headroom = context.createGain();
    this.warmth = context.createBiquadFilter();
    this.warmth.type = 'highshelf'; this.warmth.frequency.value = 2100;
    this.warmthBass = context.createBiquadFilter();
    this.warmthBass.type = 'lowshelf'; this.warmthBass.frequency.value = 420;
    this.voiceMask = context.createBiquadFilter();
    this.voiceMask.type = 'peaking'; this.voiceMask.frequency.value = 1220; this.voiceMask.Q.value = .61;

    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -15;
    compressor.knee.value = 15;
    compressor.ratio.value = 5;
    compressor.attack.value = .009;
    compressor.release.value = .32;
    this.level = context.createGain();
    this.calibrationGate = context.createGain();
    this.calibrationGate.gain.value = 0;
    this.level.connect(this.calibrationGate).connect(context.destination);
    this.mastering = new AudioWorkletNode(context, 'soundfield-master', { channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2] });
    this.playback = context.createGain();
    this.timerLevel = context.createGain();
    this.playback.gain.value = 0;
    this.mix.connect(subsonic).connect(this.warmth).connect(this.warmthBass).connect(this.voiceMask).connect(this.headroom).connect(compressor)
      .connect(this.mastering).connect(this.level).connect(this.playback).connect(this.timerLevel).connect(context.destination);
    this.air.connect(this.mastering);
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
    if (this.wanted || this.calibration || this.intent !== intent || this.context?.state !== 'running') return;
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
    const scene = state.scene || state, device = state.device || state;
    const warmth = number(scene.warmth, .2, 0, 1);
    this.ramp(this.warmth.gain, -warmth * 8.5, time, morph || .19);
    this.ramp(this.warmthBass.gain, warmth * 2.7, time, morph || .19);
    this.ramp(this.voiceMask.gain, number(device.voiceMask, 0, 0, 1) * 5.2, time, .15);
    if (this.airEnabled !== Boolean(device.air)) void this.setAir(Boolean(device.air));
    if (this.room !== scene.room) { this.room = scene.room; this.reverb.port.postMessage(this.room); }
    const stereo = device.spatialMode === 'stereo' ? 1 : 0;
    this.ramp(this.stereoMix.gain, stereo, time, .15);
    this.ramp(this.hrtfMix.gain, 1 - stereo, time, .15);
    this.ramp(this.headWidth, number(device.space, .5, 0, 1), time, .15);
    const muteChanged = this.masterMuted !== Boolean(device.masterMuted);
    this.masterMuted = Boolean(device.masterMuted);
    const level = this.masterMuted ? 0 : number(device.volume, .72, 0, 1);
    this.ramp(this.level.gain, level, time, morph || (muteChanged ? .9 : .08));
    const testOnly = Boolean(this.calibration?.entry) && (!this.wanted || this.timerRemaining() === 0);
    this.ramp(this.calibrationGate.gain, testOnly ? 1 : 0, time, .055);
    this.updateCalibration(state, morph || .08);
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

  async setAir(enabled) {
    this.airEnabled = enabled;
    const revision = this.airRevision = (this.airRevision || 0) + 1;
    const now = this.context.currentTime;
    if (!enabled) {
      this.ramp(this.air.gain, 0, now, .4);
      if (this.airLoop) { this.airLoop.stop(now + .42); this.airLoop = null; }
      return;
    }
    const url = new URL('./samples/room-tone.opus', import.meta.url).href;
    try {
      const clip = await this.getLoop(url, () => this.fetchSample(url));
      if (revision !== this.airRevision) return;
      const loop = this.airLoop = this.context.createBufferSource();
      loop.buffer = clip.buffer; loop.loop = true; loop.loopStart = clip.loopStart;
      clip.pins++; loop.onended = () => { clip.pins--; loop.disconnect(); };
      loop.connect(this.air); loop.start(0, clip.loopStart);
      this.ramp(this.air.gain, .12, this.context.currentTime, .42);
    } catch (error) { if (revision === this.airRevision) this.report(error, 'sample-failed'); }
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
    entry.wave = new Float32Array(entry.analyser.fftSize);
    entry.nodes.push(entry.gain, entry.gate, entry.analyser);
    const binaural = definition.kind === 'binaural';
    try {
      if (binaural) this.buildBinaural(entry, track);
      else this.buildSpatial(entry, track, state);
      if (binaural) entry.analyser.connect(this.mix);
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

  spatialSettings(track, state, duration, def, ignoreSolo = false) {
    const scene = state.scene || state, device = state.device || state;
    const settings = trackSettings(track, state, duration);
    const outside = track.outside ?? def.outside;
    settings.shelter = outside ? number(scene.shelter, .15, 0, 1) : 0;
    settings.spread = number(track.spread, def.spread ?? .35, 0, 1);
    settings.meter = this.mapEnabled ?? device.showField !== false;
    settings.pose = (this.poseEnabled ?? true) && settings.motion !== 'still';
    settings.dragging = this.dragUid === track.uid;
    settings.yaw = this.yaw ?? number(device.yaw, 0, -TAU, TAU);
    settings.family = environmentFamily(def);
    settings.fade = Math.max(.006, duration <= .1 ? duration : duration / 6);
    settings.level = (track.muted || (!ignoreSolo && state.soloUid && state.soloUid !== track.uid)) ? 0 : number(track.volume, .22, 0, 1);
    settings.tone = clamp((def.cutoff || 12000) * (.32 + number(track.tone, .62, 0, 1) * 1.06), 140, this.context.sampleRate * .47);
    return settings;
  }

  buildSpatial(entry, track, state) {
    const settings = { ...this.spatialSettings(track, state, .08, entry.definition), level: 0 };
    const source = new AudioWorkletNode(this.context, 'soundfield-source', {
      numberOfInputs: 1, numberOfOutputs: 4, outputChannelCount: [BUS_CHANNELS, 2, 2, 6],
      channelCount: 2, channelCountMode: 'explicit',
      processorOptions: { definition: entry.definition, generate: canSynthesize(entry.definition), settings },
    });
    source.port.onmessage = ({ data }) => {
      if (data.type === 'sample') {
        entry.replies.get(data.id)?.(data.found); entry.replies.delete(data.id);
      } else if (entry.active && !entry.failed && (data.type === 'meter' || data.type === 'pose')) {
        if (data.type === 'meter') entry.meter = { uid: entry.uid, rms: data.rms, bands: { low: data.low, mid: data.mid, high: data.high } };
        if (this.dragUid !== entry.uid && entry.settings?.pose) entry.renderPosition = { x: data.x, y: data.y };
      } else if (data.type === 'disposed') source.port.close();
    };
    source.onprocessorerror = () => {
      if (!entry.active) return;
      for (const reply of entry.replies.values()) reply(false);
      entry.replies.clear(); entry.failed = true; entry.meter = entry.renderPosition = null;
      this.report(errorWithCode('A spatial sound processor stopped.', 'worklet'), 'worklet', { uid: entry.uid, soundId: entry.definition.id });
    };
    source.connect(this.spatialBus, 0); source.connect(this.reverb, 2);
    entry.dry = this.context.createChannelSplitter(2);
    entry.coords = this.context.createChannelSplitter(6);
    source.connect(entry.dry, 1); source.connect(entry.coords, 3);
    entry.nodes.push(entry.dry, entry.coords);
    entry.emitters = [];
    this.updateEmitters(entry, settings);
    entry.source = source; entry.nodes.push(source);
  }

  updateEmitters(entry, settings) {
    // At zero width both signal lanes share one HRTF. Open a second only when needed.
    const count = settings.spread > 0 || entry.emitters.length === 2 ? 2 : 1;
    while (entry.emitters.length < count) {
      const c = entry.emitters.length, p = this.context.createPanner();
      p.rolloffFactor = 0;
      if (c) entry.dry.disconnect(entry.emitters[0], 1, 0);
      entry.dry.connect(p, c); if (!c) entry.dry.connect(p, 1);
      for (const [j, param] of [p.positionX, p.positionY, p.positionZ].entries()) {
        param.value = 0; entry.coords.connect(param, 3*c + j);
      }
      p.connect(this.mix); entry.emitters.push(p); entry.nodes.push(p);
    }
    for (const p of entry.emitters) p.panningModel = settings.mode === 'stereo' ? 'equalpower' : 'HRTF';
  }

  setVisuals(map, pose) {
    this.mapEnabled = map; this.poseEnabled = pose;
    for (const entry of this.tracks.values()) {
      if (!entry.source || !entry.settings) continue;
      const moving = pose && entry.settings.motion !== 'still';
      if (entry.settings.meter === map && entry.settings.pose === moving) continue;
      Object.assign(entry.settings, { meter: map, pose: moving });
      entry.source.port.postMessage({ type: 'visuals', meter: map, pose: moving });
      if (!map) entry.meter = null;
    }
  }

  moveTrack(track) {
    const entry = this.tracks.get(track.uid);
    if (!entry?.active || entry.failed) return;
    if (!entry.source) { this.updateTrack(track, .015); return; }
    const { x, y } = track;
    Object.assign(entry.settings, { x, y });
    entry.source.port.postMessage({ type: 'pos', x, y });
    this.updateMastering(this.getState());
  }

  updateTrack(track, durationSeconds = .08, state = this.getState()) {
    const entry = this.tracks.get(track.uid);
    if (!entry?.active || entry.failed) return;
    const time = this.context.currentTime;
    const duration = number(durationSeconds, .08, .015, 12);
    const settings = this.spatialSettings(track, state, duration, entry.definition);
    const prior = entry.settings;
    if (entry.ears) {
      const carrier = number(track.carrier, entry.definition.pitch, 40, 1000);
      const difference = number(track.difference ?? track.beat, BEATS[entry.definition.id], .1, 80);
      const tone = number(track.tone, .62, 0, 1);
      const audible = track.muted || (state.soloUid && state.soloUid !== track.uid) ? 0 : 1;
      this.ramp(entry.gate.gain, audible, time, audible ? .92 : .72);
      this.ramp(entry.ears[0].frequency, carrier, time, duration);
      this.ramp(entry.ears[1].frequency, carrier + difference, time, duration);
      this.ramp(entry.tone.frequency, 260 + tone ** 1.7 * 7200, time, duration);
      this.ramp(entry.gain.gain, number(track.volume, .22, 0, 1) * .41 * radialLevel(Math.hypot(settings.x, settings.y)), time, duration);
      this.ramp(entry.floorLevel.gain, number(track.beatNoise, .12, 0, 1) * .085, time, duration);
    } else if (!prior || Object.keys(settings).some((key) => key !== 'seconds' && key !== 'fade' && prior[key] !== settings[key])) {
      this.updateEmitters(entry, settings);
      entry.source.port.postMessage({ type: 'settings', settings });
    }

    entry.settings = settings;
    if (!prior || prior.level !== settings.level || prior.x !== settings.x || prior.y !== settings.y) this.updateMastering(state);
  }

  motionPosition(uid) {
    const entry = this.tracks.get(uid);
    if (!this.wanted || this.context?.state !== 'running' || this.dragUid === uid || !entry?.settings || entry.settings.motion === 'still') return null;
    return entry.renderPosition || null;
  }

  async runCalibration({ onStep = () => {}, onEnd = () => {} } = {}) {
    this.stopCalibration();
    const run = { cancel: [] };
    this.calibration = run;
    const ready = await this.ensure();
    if (this.calibration !== run) {
      if (ready && !this.calibration && !this.wanted) this.suspend(this.intent);
      return false;
    }
    if (!ready) { this.calibration = null; return false; }
    const context = this.context;
    const now = context.currentTime;
    const directions = [
      ['front', 0, .45], ['back', 0, -.45], ['left', -.45, 0], ['right', .45, 0],
    ];
    run.track = { uid: 'calibration', x: 0, y: .45, volume: .52, spread: 0, outside: false, motion: 'still', breathMode: 'off', tone: .85 };
    run.entry = { uid: 'calibration', definition: { id: 'calibration', kind: 'sample', color: 'pink', cutoff: 16000 }, active: true, nodes: [], stop: [], replies: new Map() };
    this.buildSpatial(run.entry, run.track, this.getState());
    this.sync();
    if (!this.wanted) {
      this.ramp(this.playback.gain, 0, now, .025);
      this.ramp(this.calibrationGate.gain, 1, now, .045);
    }
    const period = 1.5;
    const buffer = context.createBuffer(1, Math.round(context.sampleRate * period), context.sampleRate);
    const data = buffer.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < data.length; i++) {
      const x = Math.random() * 2 - 1;
      previous += .21 * (x - previous);
      const t = i / context.sampleRate;
      const pulse = t % .39, env = Math.min(1, pulse / .051) * Math.max(0, 1 - pulse * 3.2) ** 2;
      data[i] = t < 1.08 ? (.57 * previous + .13 * x) * env : 0;
    }
    const start = now + .18;
    const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
    source.connect(run.entry.source);
    run.entry.nodes.push(source);
    run.entry.stop.push(() => source.stop());
    source.start(start);
    const duration = 30, interval = duration / directions.length;
    for (const [i, [direction, x, y]] of directions.entries()) {
      run.cancel.push(this.cue(start + i * interval - .03, () => {
        if (this.calibration !== run) return;
        run.track.x = x; run.track.y = y;
        this.updateCalibration(this.getState(), .32);
        onStep(direction);
      }));
    }
    run.cancel.push(this.cue(start + duration, () => {
      if (this.calibration !== run) return;
      this.stopCalibration();
      onEnd();
    }));
    return true;
  }

  updateCalibration(state, duration = .08) {
    const run = this.calibration;
    if (!run?.entry) return;
    const settings = this.spatialSettings(run.track, state, duration, run.entry.definition, true);
    settings.yaw = 0;
    this.updateEmitters(run.entry, settings);
    run.entry.source.port.postMessage({ type: 'settings', settings });
    run.entry.settings = settings;
  }

  startCalibration(options) { return this.runCalibration(options); }

  stopCalibration() {
    const run = this.calibration;
    if (!run) return;
    this.calibration = null;
    for (const cancel of run.cancel) cancel();
    if (!run.entry) return;
    const now = this.context.currentTime;
    this.ramp(this.calibrationGate.gain, 0, now, .025);
    run.entry.source.port.postMessage({ type: 'settings', settings: { ...run.entry.settings, level: 0, fade: .018 } });
    this.retired.add(run.entry);
    run.entry.cancelDisposal = this.cue(now + .145, () => {
      run.entry.cancelDisposal = null;
      this.disposeTrack(run.entry);
      if (!this.wanted && !this.calibration) this.suspend(this.intent);
    });
    this.sync();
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
    if (entry.source) entry.source.port.postMessage({ type: 'settings', settings: { ...entry.settings, level: 0, fade: fade / 6 } });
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

  readMeter(uid) {
    const entry = this.tracks.get(uid);
    if (!entry?.active || entry.failed || !entry.settings || this.context?.state !== 'running') return null;
    if (!entry.ears) return entry.meter || null;
    entry.analyser.getFloatTimeDomainData(entry.wave); entry.analyser.getFloatFrequencyData(entry.spectrum);
    let power = 0;
    for (const value of entry.wave) power += value * value;
    const bands = { low: 0, mid: 0, high: 0 };
    const binHz = this.context.sampleRate / entry.analyser.fftSize;
    for (let i = 1; i < entry.spectrum.length; i++) {
      const k = i * binHz < 240 ? 'low' : i * binHz < 2200 ? 'mid' : 'high';
      bands[k] += 10 ** (entry.spectrum[i] / 10) * 2.65;
    }
    for (const k of Object.keys(bands)) bands[k] = Math.sqrt(bands[k]);
    return { uid, rms: Math.sqrt(power / entry.wave.length), bands, x: entry.settings.x, y: entry.settings.y, elevation: entry.settings.elevation };
  }

  readMeters() {
    const meters = [];
    for (const uid of this.tracks.keys()) {
      const meter = this.readMeter(uid);
      if (meter) meters.push(meter);
    }
    return meters;
  }

  readLowFrequency(uid) { return clamp((this.readMeter(uid)?.bands.low || 0) * 20, 0, 1); }

  setYaw(radians) {
    if (!Number.isFinite(radians)) return;
    const yaw = Math.atan2(Math.sin(radians), Math.cos(radians));
    if (this.yaw === yaw) return;
    this.yaw = yaw;
    for (const entry of this.tracks.values()) {
      if (!entry.active || !entry.source || !entry.settings) continue;
      entry.settings = { ...entry.settings, yaw };
      entry.source.port.postMessage({ type: 'yaw', yaw });
    }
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

  recordingHead(entry, clip, when, offset, fadeIn) {
    const loop = this.context.createBufferSource(), gain = this.context.createGain();
    loop.buffer = clip.buffer; loop.loop = true;
    loop.loopStart = clip.loopStart; loop.loopEnd = clip.buffer.duration;
    gain.gain.value = 0;
    if (fadeIn === JUMP_FADE) gain.gain.setValueCurveAtTime(FADE_IN, when, fadeIn);
    else gain.gain.linearRampToValueAtTime(1, when + fadeIn);
    const mono = clip.buffer.numberOfChannels === 1;
    const other = mono ? this.context.createBufferSource() : null;
    const merger = mono ? this.context.createChannelMerger(2) : null;
    if (other) {
      other.buffer = clip.buffer; other.loop = true; other.loopStart = loop.loopStart; other.loopEnd = loop.loopEnd;
      loop.connect(merger, 0, 0); other.connect(merger, 0, 1); merger.connect(gain);
      const span = loop.loopEnd - loop.loopStart;
      other.start(when, loop.loopStart + ((offset - loop.loopStart + Math.min(4, span * .43)) % span + span) % span);
    } else loop.connect(gain);
    gain.connect(entry.source);
    const head = { gain, offset, stop: () => { try { loop.stop(); other?.stop(); } catch { /* ended */ } clean(); } };
    const clean = () => { loop.disconnect(); other?.disconnect(); merger?.disconnect(); gain.disconnect(); entry.recordingHeads.delete(head); };
    entry.recordingHeads.add(head);
    loop.onended = clean;
    loop.start(when, offset);
    head.endAt = (time) => { loop.stop(time); other?.stop(time); };
    return head;
  }

  scheduleRecordingJump(entry, clip, previous, previousStart) {
    const target = previousStart + 6 + Math.random() * 6;
    entry.cancelJump = this.cue(target - 1.15, () => {
      entry.cancelJump = null;
      if (!entry.active || entry.failed) return;
      const jump = Math.max(target, this.context.currentTime + .045);
      const span = clip.buffer.duration - clip.loopStart;
      const played = Math.min(jump - previousStart, span - 2);
      const available = span - played;
      const margin = Math.min(JUMP_FADE, available * .5);
      const next = previous.offset - clip.loopStart + jump - previousStart + margin + Math.random() * (available - 2 * margin);
      const offset = clip.loopStart + next % span;
      const fresh = this.recordingHead(entry, clip, jump, offset, JUMP_FADE);
      previous.gain.gain.setValueCurveAtTime(FADE_OUT, jump, JUMP_FADE);
      previous.endAt(jump + JUMP_FADE + .025);
      this.scheduleRecordingJump(entry, clip, fresh, jump);
    });
  }

  async useLoop(entry, key, load) {
    try {
      const clip = await this.getLoop(key, load, entry.definition.custom);
      if (!entry.active || entry.failed) return;
      clip.pins++;
      entry.loop = clip;
      const time = this.context.currentTime + .035;
      const span = clip.buffer.duration - clip.loopStart;
      entry.recordingHeads = new Set();
      const initial = this.recordingHead(entry, clip, time, entry.definition.custom ? 0 : clip.loopStart + Math.random() * span, .85);
      entry.source.port.postMessage({ type: 'recording', fade: .88, mono: clip.buffer.numberOfChannels === 1 });
      entry.stop.push(() => {
        entry.cancelJump?.();
        entry.cancelJump = null;
        for (const head of entry.recordingHeads) head.stop();
      });
      if (!entry.definition.custom && !JUMP_EXCEPT.has(entry.definition.id) && span >= 17) {
        this.scheduleRecordingJump(entry, clip, initial, time);
      }
    } catch (error) {
      if (entry.active) this.report(error, sampleErrorCode(error), { uid: entry.uid, soundId: entry.definition.id, cause: error.code, slot: 'loop', fallback: canSynthesize(entry.definition) });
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
    this.manifest ??= import('./samples.js?v=10').catch((error) => {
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
      if (entry.active) this.report(error, 'sample-failed', { uid: entry.uid, soundId: entry.definition.id, slot: 'manifest', fallback: canSynthesize(entry.definition) });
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
