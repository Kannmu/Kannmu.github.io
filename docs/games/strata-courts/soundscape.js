import { FACE, TILE } from './world-native-grid.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
export const soundAvailable = Boolean(Audio);
const reach = 6 * TILE;

export function sampleSoundscape(land, pose) {
  const { x, y, z } = pose;
  if (!land.at(x,z,y)) return;
  const readings = FACE.map(([dx,dy,dz]) => land.raycast(x,y,z,dx,dy,dz,reach,true));
  const distances = readings.map(hit => clamp(hit?.distance ?? reach, 0, reach));
  // Mean free path 4V/S distinguishes a lofty but narrow passage from a
  // broad pool hall. A page boundary is not a measured wall or a sky opening.
  const [length, width, height] = [[0,2],[1,3],[4,5]].map(([a,b]) => distances[a]+distances[b]);
  const area = 2*(length*width + width*height + height*length);
  const path = area > 0 ? 4*length*width*height/area : 0;
  const openness = readings.reduce((open, h) => open + Number(!h), 0)/6;
  const decay = clamp(.20 + path*.13, .24, 2.5);
  return { openness, decay, distances };
}

const profiles = [
  { length: .35, onset: .009, tone: 3400, taps: [[.013,.32], [.026,-.20], [.041,.14]] },
  { length: 1.1, onset: .017, tone: 2600, taps: [[.023,.28], [.058,-.22], [.097,.14], [.153,-.08]] },
  { length: 2.2, onset: .025, tone: 1900, taps: [[.038,.23], [.083,-.18], [.137,.15], [.201,-.11]] },
];
const level = .55, pauseFade = .016;

function random(seed) {
  return () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 0x80000000 - 1;
  };
}

function noise(ctx) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const band = buffer.getChannelData(0), next = random(0xc13fa9a9);
  for (let i = 0; i < band.length; i++) band[i] = next();
  return buffer;
}

function impulse(ctx, { length, onset, tone, taps }, profile) {
  const rate = ctx.sampleRate, buffer = ctx.createBuffer(2, Math.round(rate * length), rate);
  const lowpass = 1 - Math.exp(-2 * Math.PI * tone / rate);
  const fadeIn = rate * .023, fadeOut = rate * .025;
  for (let channel = 0; channel < 2; channel++) {
    const band = buffer.getChannelData(channel), next = random(0x1f123bb5 ^ (profile * 2 + channel + 1) * 0x45d9f3b);
    const start = Math.round(rate * (onset + channel * .003));
    const falloff = Math.exp(-Math.log(1000) / (band.length - start));
    // Sparse wall reflections lead into diffuse, progressively damped stereo decay.
    let envelope = 1, low = 0, bass = 0;
    for (let i = start; i < band.length; i++) {
      low += (next() - low) * lowpass;
      bass += (low - bass) * .014;
      band[i] = (low - bass) * envelope * Math.min(1, (i - start) / fadeIn, (band.length - 1 - i) / fadeOut);
      envelope *= falloff;
    }
    let power = 0;
    for (const sample of band) power += sample * sample;
    const scale = .94 / Math.sqrt(power);
    for (let i = start; i < band.length; i++) band[i] *= scale;
    for (const [time, amount] of taps) {
      const at = Math.round(rate * (time + channel * .004));
      band[at] += amount;
    }
  }
  return buffer;
}

function sends(environment) {
  const openness = clamp(environment?.openness ?? 1, 0, 1);
  const decay = environment?.decay ?? .24;
  const total = .52 * (1 - openness) ** 1.5;
  const hall = clamp((decay - .52) / .63, 0, 1);
  const shaft = clamp((decay - 1.15) / .85, 0, 1);
  return [total * (1 - hall), total * hall * (1 - shaft), total * shaft];
}

export class Soundscape {
  #enabled = false;
  #pauseTimer = 0;
  #stopper;
  #mix;
  #noise;
  #impulses;
  #shots = new Map();
  #sends = sends();
  #step = 0;

  #buildMix(ctx) {
    const master = ctx.createGain(), direct = ctx.createGain();
    master.gain.value = level;
    direct.connect(master).connect(ctx.destination);
    this.#noise ??= noise(ctx);
    this.#impulses ??= profiles.map((profile, i) => impulse(ctx, profile, i));
    const rooms = this.#impulses.map((buffer, i) => {
      const send = ctx.createGain(), convolution = ctx.createConvolver();
      convolution.normalize = false;
      convolution.buffer = buffer;
      send.gain.value = this.#sends[i];
      direct.connect(send).connect(convolution).connect(master);
      return send.gain;
    });
    return this.#mix = { master, direct, rooms };
  }

  #dropMix() {
    clearTimeout(this.#pauseTimer);
    this.#pauseTimer = 0;
    if (this.#stopper) {
      this.#stopper.onended = null;
      this.#stopper.disconnect();
      this.#stopper = null;
    }
    if (!this.#mix) return;
    // Discard the old convolution graph, not just its input, so it cannot resume a tail.
    this.#mix.master.disconnect();
    this.#mix.direct.disconnect();
    this.#mix = null;
    for (const [shot, release] of this.#shots) {
      shot.stop();
      release();
    }
  }

  enable() {
    if (!Audio || this.failed) return;
    try {
      const ctx = this.ctx ??= new Audio();
      const restart = !this.#enabled;
      if (restart) this.#dropMix();
      this.#enabled = true;
      // A suspend request may still be queued even when ctx.state says "running".
      if (restart || ctx.state !== 'running') ctx.resume().catch(() => {});
    } catch { this.failed = true; }
  }

  pause() {
    if (!this.#enabled) return;
    this.#enabled = false;
    const { ctx } = this, mix = this.#mix;
    if (!ctx || ctx.state === 'closed') return;
    const finish = () => {
      if (this.#enabled || this.ctx !== ctx || this.#mix !== mix) return;
      this.#dropMix();
      ctx.suspend().catch(() => {});
    };
    if (ctx.state !== 'running' || !mix) { finish(); return; }

    const now = ctx.currentTime, end = now + pauseFade;
    const { master } = mix;
    master.gain.setValueAtTime(level, now);
    master.gain.linearRampToValueAtTime(0, end);
    // Finish on the audio clock even if a hidden tab throttles JS timers.
    this.#pauseTimer = setTimeout(finish, 60);
    const stopper = this.#stopper = ctx.createConstantSource();
    stopper.offset.value = 0;
    stopper.connect(master);
    stopper.onended = finish;
    stopper.start(now);
    stopper.stop(end);
  }

  close() {
    this.#enabled = false;
    this.#dropMix();
    const { ctx } = this;
    this.ctx = this.#noise = this.#impulses = null;
    this.#sends = sends();
    if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
  }

  update(environment) {
    const next = sends(environment);
    const { ctx } = this, rooms = this.#mix?.rooms;
    if (this.#enabled && rooms) {
      for (let i = 0; i < rooms.length; i++) {
        if (next[i] !== this.#sends[i]) rooms[i].setTargetAtTime(next[i], ctx.currentTime, .085);
      }
    }
    this.#sends = next;
  }

  footstep(pose, wetness = 0) {
    const { ctx } = this;
    if (!this.#enabled || !ctx || ctx.state !== 'running' || this.failed) return;
    const { direct } = this.#mix ?? this.#buildMix(ctx);
    const now = ctx.currentTime, step = this.#step = (this.#step + 1) % 17;
    const weight = pose.crouched ? .53 : 1;
    const wet = Number.isFinite(wetness) ? clamp(wetness, 0, 1) : 0;
    const play = (frequency, q, amount, attack, decay, offset, delay = 0) => {
      const amplitude = amount * weight;
      if (amplitude < .003) return;
      const shot = ctx.createBufferSource(), tone = ctx.createBiquadFilter(), volume = ctx.createGain();
      const start = now + delay;
      shot.buffer = this.#noise;
      shot.playbackRate.value = .89 + (step % 5) * .053;
      tone.type = 'bandpass';
      tone.frequency.value = frequency;
      tone.Q.value = q;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime(amplitude, start + attack);
      volume.gain.exponentialRampToValueAtTime(.0003, start + decay);
      shot.connect(tone).connect(volume).connect(direct);
      const release = () => {
        this.#shots.delete(shot);
        shot.onended = null;
        shot.disconnect();
        tone.disconnect();
        volume.disconnect();
      };
      this.#shots.set(shot, release);
      shot.onended = release;
      shot.start(start, step * .079 + offset);
      shot.stop(start + decay + .012);
    };
    if (pose.waterY !== undefined) {
      play(475, .92, .23, .017, .14, 0);
      play(2430, .63, .28, .011, .23, .19, .018);
      play(3450, .90, .10, .016, .21, .29, .046);
    } else {
      play(535 - wet * 80, .83, .39 - wet * .10, .006, .09 + wet * .02, 0);
      play(1800, .76, .13 * (1 - wet), .0025, .047, .13);
      play(2580, .67, .21 * wet, .009, .15, .24, .011);
    }
  }
}
