import { diffuseTail } from '../../games/shared/diffuse-tail.mjs';
import { audioClipCache } from '../shared/audio-clip-cache.mjs';
import { verifiedBytes } from '../shared/verified-bytes.mjs';
import samples, { bank } from './samples.mjs';

// The performance and animation consume the same scheduled attack objects.
export const previewSeconds = 4;
const pan = [0, -.12, -.36, -.16, .29, .38, .12];
const level = [.68, .9, .56, .64, .5, .42, .48];
const release = [0, .23, .28, .52, .57, .34, .18];

// The MP3s keep their original byte offsets. Only touch pages for the
// pitch ranges requested by this station, and share in-flight fetches.
export function createRecordings() {
  const parts = new Map(), retry = new Set();
  async function read(offset, length) {
    const part = bank.parts.findLast(p => p.offset <= offset);
    if (!parts.has(part)) {
      const url = new URL('recordings/' + part.file, import.meta.url);
      parts.set(part, verifiedBytes(url, part, 'Instrument samples', {
        timeout: 150_000, cache: retry.delete(part) ? 'reload' : 'default',
      }).catch(error => {
        parts.delete(part);
        retry.add(part);
        throw error;
      }));
    }
    const bytes = await parts.get(part);
    const start = offset - part.offset;
    return bytes.subarray(start, start + length);
  }
  return { length: bank.bytes, read };
}

const instruments = samples.map(rows => {
  const keys = new Map();
  for (const [key, upper, short, offset, length, loopStart, loopEnd] of rows) {
    if (!keys.has(key)) keys.set(key, []);
    keys.get(key).push({ upper, short, offset, length, loopStart, loopEnd });
  }
  return [...keys];
});

export function sampleFor({ voice, pitch, velocity = 80, duration }, turns) {
  const [key, rows] = instruments[voice].reduce((a, b) =>
    Math.abs(b[0]-pitch) < Math.abs(a[0]-pitch) ? b : a);
  const short = Number(voice === 5 && duration <= .19);
  const { upper } = rows.find(row => row.short === short && velocity <= row.upper);
  const takes = rows.filter(row => row.short === short && row.upper === upper);
  // One counter per key and dynamic, reset with the station, independent of
  // request boundaries, polyphony and the order in which clips finish decoding.
  const id = takes[0].offset;
  const turn = turns?.get(id) ?? 0;
  if (takes.length > 1) turns?.set(id, (turn + 1) % takes.length);
  return { ...takes[turn], key, rate: voice === 0 ? 1 : 2**((pitch-key)/12) };
}

function strike(ctx, take, event, clip, buffer) {
  const { voice, at, duration, velocity } = event;
  const { key, rate, loopStart, loopEnd, short } = clip;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  if (loopEnd) {
    source.loopStart = loopStart;
    source.loopEnd = loopEnd;
    source.loop = true;
  }
  const gain = ctx.createGain();
  const cymbal = !voice && [42, 44, 46, 49, 51, 52, 53, 55, 57, 59].includes(key);
  const amp = level[voice] * (cymbal ? .55 : 1) * (velocity/100)**1.35;
  const attack = Math.min(.001, duration/2);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(amp, at + attack);
  // Drums and short bow strokes have their own recorded decay. A pedal
  // or closed hi-hat cuts off the previous open hat, even across batches.
  if (!voice && [42, 44, 46].includes(key)) {
    if (take.hat) take.hat.gain.setTargetAtTime(0, at, .012);
    take.hat = key === 46 ? ctx.createGain() : null;
  }
  if (!voice && key === 46) source.connect(take.hat).connect(gain);
  else source.connect(gain);
  gain.connect(take.outputs[voice]);
  source.start(at);
  if (voice && !short) {
    // Let a hammer, string or breath speak even for a 5 ms MIDI gate.
    const off = at + Math.max(duration, .025);
    const end = off + release[voice];
    // Do not attenuate the recorded attack to simulate a long note. Only
    // continue the decay of plucked strings and keys once the sustain loops.
    const natural = loopEnd && voice <= 4 ? Math.min(duration, loopEnd/rate) : duration;
    gain.gain.setValueAtTime(amp, at + natural);
    // Keep the first part of the damped resonance audible, then taper
    // smoothly to silence. Long decayed loops must never swell on release.
    const sustain = Math.max(.00001, amp * Math.exp((natural-duration)*.95));
    if (natural < duration) gain.gain.exponentialRampToValueAtTime(sustain, off);
    else gain.gain.setValueAtTime(sustain, off);
    gain.gain.exponentialRampToValueAtTime(sustain * .18, off + release[voice] * .38);
    gain.gain.exponentialRampToValueAtTime(.000001, end);
    source.stop(end);
  }
  return source;
}

export function createRadio(ctx, { ready, failed, pull, buffering, prepared, recordings }) {
  const volume = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 6;
  limiter.knee.value = 12;
  limiter.release.value = .21;
  const room = diffuseTail(ctx, [.037, .043, .053, .061, .071, .079], 1.42, .71);
  // Keep the direct stereo recordings intact. Roll off bass in the room
  // send so successive kick and double-bass notes don't mask each other.
  const send = ctx.createBiquadFilter();
  send.type = 'highpass';
  send.frequency.value = 155;
  send.Q.value = -3;
  const wet = ctx.createGain();
  wet.gain.value = .18;
  send.connect(wet).connect(room.input);
  room.output.connect(limiter);
  limiter.connect(volume).connect(ctx.destination);
  const decode = audioClipCache(ctx, recordings, 48 * 1024**2);
  let current, pauseTimer, playing = false, loudness = .6;

  function fade(param, to, seconds) {
    const now = ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setTargetAtTime(to, now, seconds/4);
  }

  function dispose(take) {
    if (!take) return;
    clearInterval(take.timer);
    const tail = playing ? .32 : 0;
    fade(take.bus.gain, 0, tail || .01);
    // Fade sounding voices only. A scheduled attack from the old station
    // must not start during the crossfade.
    for (const [source, at] of take.sources) {
      source.stop(ctx.currentTime + (at <= ctx.currentTime ? tail : 0));
    }
    setTimeout(() => take.bus.disconnect(), 380);
    current = null;
  }

  function fail(take, error) {
    if (take !== current) return;
    dispose(take);
    playing = false;
    void ctx.suspend();
    failed(error);
  }

  async function refill(take, seed) {
    take.pulling = true;
    try {
      const notes = await pull({ count: 12, seed });
      if (take !== current) return;
      const batch = notes.map(note => ({ note, clip: sampleFor(note, take.turns) }));
      take.pending.push(...batch);
      take.pulling = false;
      // Prepare independent batches concurrently with the next inference.
      // An unresolved clip is a barrier for its entire onset, not earlier ones.
      const decoding = batch.map(async item => {
        const [buffer] = await Promise.all([decode(item.clip.offset, item.clip.length), take.visuals(item.note.voice)]);
        item.buffer = buffer;
        take.voices.add(item.note.voice);
      });
      pump(take);
      await Promise.all(decoding);
      pump(take);
    } catch (error) { fail(take, error); }
  }

  function pump(take) {
    if (take !== current || !playing) return;
    const now = ctx.currentTime;
    const { pending, events } = take;
    const first = take.origin === null;
    const next = pending[0]?.note.seconds ?? 0;
    const generated = pending.at(-1)?.note.seconds ?? 0;
    const boundary = pending.find(item => !item.buffer)?.note.seconds ?? generated;
    const late = !first && next + take.origin < now;
    const from = first || late ? next : now - take.origin;
    if (!take.pulling && generated - from < previewSeconds + (first ? 0 : 2)) void refill(take);
    if (first || late) {
      const fraction = Math.min(1, ((take.opening && first ? generated : boundary) - from) / previewSeconds);
      if (take.buffered !== fraction) buffering(fraction);
      take.buffered = fraction;
      if (!take.running || boundary - from < previewSeconds) return;
    }
    // A later onset proves that the previous chord is complete, including
    // when it spans two inference batches or one recording arrives late.
    if (next === boundary) return;
    if (first) {
      if (take.opening) prepared?.();
      take.origin = now + (take.opening ? .29 : .085);
      take.bus.gain.linearRampToValueAtTime(1, take.origin);
    }
    if (late) take.origin = now + .06 - next;
    // Keep a small margin beyond the top of the roll. A visible note is
    // always a real scheduled source, even across a transport correction.
    while (pending.length && pending[0].note.seconds < boundary && pending[0].note.seconds + take.origin < now + previewSeconds + .35) {
      const { note, clip, buffer } = pending.shift();
      const event = { ...note, at: take.origin + note.seconds };
      const source = strike(ctx, take, event, clip, buffer);
      take.sources.set(source, event.at);
      source.onended = () => take.sources.delete(source);
      events.push(event);
    }
    // Audio continues when requestAnimationFrame stops in the background.
    take.events = events.filter(e => e.at + e.duration + .65 >= now);
    if (first) ready();
  }

  async function start(seed, visuals) {
    clearTimeout(pauseTimer);
    const opening = !current;
    dispose(current);
    const bus = ctx.createGain();
    bus.gain.value = 0;
    bus.connect(limiter);
    bus.connect(send);
    const outputs = pan.map(position => {
      const panner = ctx.createStereoPanner();
      panner.pan.value = position;
      panner.connect(bus);
      return panner;
    });
    const take = current = { bus, outputs, origin: null, opening, pending: [], events: [],
      turns: new Map(), voices: new Set(), sources: new Map(), visuals };
    playing = true;
    try {
      const running = ctx.resume();
      void refill(take, seed);
      await running;
      if (take !== current) return;
      take.running = true;
      fade(volume.gain, loudness, .1);
      take.timer = setInterval(() => pump(take), 90);
      pump(take);
    } catch (error) { fail(take, error); }
  }

  return {
    start,
    pause() {
      playing = false;
      fade(volume.gain, 0, .08);
      pauseTimer = setTimeout(() => { if (!playing) void ctx.suspend(); }, 95);
    },
    async resume() {
      clearTimeout(pauseTimer);
      playing = true;
      const take = current;
      try {
        await ctx.resume();
        if (take === current && playing) {
          fade(volume.gain, loudness, .18);
          pump(take);
        }
      } catch (error) { fail(take, error); }
    },
    level(value) {
      loudness = value;
      if (playing) fade(volume.gain, value, .07);
    },
    performance() {
      if (!current || current.origin === null) return;
      const stamp = ctx.getOutputTimestamp?.().contextTime;
      const now = stamp > 0 ? stamp : ctx.currentTime - (ctx.outputLatency || 0);
      return { now, events: current.events, voices: current.voices };
    },
    close() {
      clearTimeout(pauseTimer);
      playing = false;
      dispose(current);
      room.dispose();
      void ctx.close();
    },
  };
}
