import { diffuseTail } from '../../games/shared/diffuse-tail.mjs';
import { audioClipCache } from '../shared/audio-clip-cache.mjs';
import { verifiedBytes } from '../shared/onnx-wasm.mjs';
import samples, { bank } from './samples.mjs';

// The performance and animation consume the same scheduled attack objects.
export const previewSeconds = 4;
const pan = [0, -.12, -.36, -.16, .29, .38, .12];
const level = [.68, .9, .56, .64, .5, .42, .48];
const release = [0, .23, .28, .52, .57, .34, .18];
const asset = name => new URL(name + new URL(import.meta.url).search, import.meta.url);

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
    const off = at + duration;
    const end = off + release[voice];
    // Do not attenuate the recorded attack to simulate a long note. Only
    // continue the decay of plucked strings and keys once the sustain loops.
    const natural = loopEnd && voice <= 4 ? Math.min(duration, loopEnd/rate) : duration;
    gain.gain.setValueAtTime(amp, at + natural);
    if (natural < duration) {
      gain.gain.exponentialRampToValueAtTime(Math.max(.00001, amp*Math.exp((natural-duration)*.95)), off);
    }
    gain.gain.exponentialRampToValueAtTime(.00001, end);
    source.stop(end);
  }
  return source;
}

export function createRadio(ctx, { ready, failed, pull, buffering, prepared, onBytes, refresh }) {
  const volume = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12;
  limiter.ratio.value = 6;
  limiter.knee.value = 12;
  limiter.release.value = .21;
  const room = diffuseTail(ctx, [.037, .043, .053, .061, .071, .079], 1.42, .71);
  const send = ctx.createGain();
  send.gain.value = .17;
  send.connect(room.input);
  room.output.connect(limiter);
  limiter.connect(volume).connect(ctx.destination);
  let library, current, pauseTimer, playing = false, loudness = .6;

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
    for (const source of take.sources) source.stop(ctx.currentTime + tail);
    setTimeout(() => take.bus.disconnect(), 380);
    current = null;
  }

  function fail(take, error) {
    if (take !== current) return;
    dispose(take);
    playing = false;
    library = undefined;
    void ctx.suspend();
    failed(error);
  }

  async function refill(take, seed) {
    take.pulling = true;
    try {
      const notes = await pull({ count: 12, seed });
      if (take !== current) return;
      for (const note of notes) {
        take.voices.add(note.voice);
        take.pending.push({ note, clip: sampleFor(note, take.turns) });
      }
      take.pulling = false;
      pump(take);
    } catch (error) { fail(take, error); }
  }

  async function decodeBatch(take, batch) {
    take.decoding = true;
    try {
      await Promise.all(batch.map(async item => {
        item.buffer = await take.decode(item.clip.offset, item.clip.length);
      }));
      take.decoding = false;
      pump(take);
    } catch (error) { fail(take, error); }
  }

  function pump(take) {
    if (take !== current || !playing) return;
    const now = ctx.currentTime;
    const { pending, events } = take;
    const first = take.origin === null;
    const next = pending[0]?.note.seconds ?? 0;
    const boundary = pending.at(-1)?.note.seconds ?? 0;
    const late = !first && next + take.origin < now;
    // If inference falls behind, refill a whole window instead of playing
    // a succession of short, late batches. Keep the same iterator and tempo.
    const ahead = first || late ? boundary - next : boundary + take.origin - now;
    // Look ahead while downloading, then decode in batches before scheduling.
    if (take.decode && !take.decoding) {
      const missing = pending.filter(item => !item.buffer);
      if (missing.length) void decodeBatch(take, missing);
    }
    if (!take.pulling && ahead < previewSeconds + (take.decode ? 2 : 0)) void refill(take);
    if (first || late) {
      const fraction = Math.min(1, ahead / previewSeconds);
      if (take.buffered !== fraction) buffering(fraction);
      take.buffered = fraction;
      if (!take.decode || fraction < 1) return;
    }
    // An onset is complete only once the decoder advances. Never schedule
    // part of a chord just because an inference batch ended.
    if (take.decoding || next === boundary) return;
    if (first) {
      if (take.opening) prepared?.();
      take.origin = now + (take.opening ? .29 : .085);
      take.bus.gain.setTargetAtTime(1, take.origin - .055, take.opening ? .24 : .095);
    }
    if (late) take.origin = now + .06 - next;
    // Keep a small margin beyond the top of the roll. A visible note is
    // always a real scheduled source, even across a transport correction.
    while (pending.length && pending[0].note.seconds < boundary && pending[0].note.seconds + take.origin < now + previewSeconds + .35) {
      const { note, clip, buffer } = pending.shift();
      const event = { ...note, at: take.origin + note.seconds };
      const source = strike(ctx, take, event, clip, buffer);
      take.sources.add(source);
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
      turns: new Map(), voices: new Set(), sources: new Set() };
    playing = true;
    try {
      const running = ctx.resume();
      void refill(take, seed);
      library ??= verifiedBytes(asset('studio.bin'), bank, 'Instrument samples', {
        timeout: 150_000, cache: refresh ? 'reload' : 'default',
        onBytes(delta) { if (take === current) onBytes?.(delta); },
      }).then(bytes => audioClipCache(ctx, bytes, 48 * 1024**2));
      [take.decode] = await Promise.all([library, running, visuals]);
      if (take !== current) return;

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
