import { diffuseTail } from '../../games/shared/diffuse-tail.mjs';
import samples from './samples.mjs';

// The performance and animation consume the same scheduled attack objects.
// Output timestamps refer to the speakers rather than the render-ahead cursor.
export const previewSeconds = 4;
const pan = [0, -.33, -.22, -.46, .45, .34, .13];
const level = [.66, .90, .60, .64, .48, .42, .51];
const release = [.065, .13, .22, .39, .46, .32, .14];
const asset = name => new URL(name + new URL(import.meta.url).search, import.meta.url);

export function sampleFor({ voice, pitch }) {
  const [key, offset, length] = samples[voice].reduce((a, b) =>
    Math.abs(b[0]-pitch) < Math.abs(a[0]-pitch) ? b : a);
  return { offset, length, rate: voice === 0 ? 1 : 2**((pitch-key)/12) };
}

function strike(ctx, buffer, outputs, event) {
  const { voice, at, duration, velocity } = event;
  const { offset, length, rate } = sampleFor(event);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  if (voice) {
    source.loopStart = offset + 1.25;
    source.loopEnd = offset + length;
    source.loop = true;
  }
  // Separate envelopes for rearticulated or overlapping notes of the same pitch.
  const gain = ctx.createGain();
  const amp = level[voice] * (velocity/100)**1.55;
  const held = voice ? duration : Math.min(length, duration);
  const end = at + held + release[voice];
  const attack = Math.min(.003, held/2);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(amp, at + attack);
  const sustain = voice >= 1 && voice <= 4 ? Math.exp(-Math.max(0, held-length/rate)*.9) : 1;
  gain.gain.exponentialRampToValueAtTime(amp*sustain, at + held);
  gain.gain.exponentialRampToValueAtTime(.00001, end);
  source.connect(gain).connect(outputs[voice]);
  source.start(at, offset);
  source.stop(voice ? end : Math.min(end, at + length));
  return source;
}

export function createRadio(ctx, { ready, failed, pull, buffering, prepared }) {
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
  let reel, current, pauseTimer, playing = false, loudness = .6;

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
    reel = undefined;
    void ctx.suspend();
    failed(error);
  }

  async function refill(take, seed) {
    take.pulling = true;
    try {
      const notes = await pull({ count: 12, seed });
      if (take !== current) return;
      for (const note of notes) take.voices.add(note.voice);
      take.pending.push(...notes);
      take.pulling = false;
      pump(take);
    } catch (error) { fail(take, error); }
  }

  function pump(take) {
    if (take !== current || !playing) return;
    const now = ctx.currentTime;
    const { pending, events } = take;
    const first = take.origin === null;
    const next = pending[0]?.seconds ?? 0;
    const boundary = pending.at(-1)?.seconds ?? 0;
    const late = !first && next + take.origin < now;
    // If inference falls behind, refill a whole window instead of playing
    // a succession of short, late batches. Keep the same iterator and tempo.
    const ahead = first || late ? boundary - next : boundary + take.origin - now;
    // Generate a full opening window even while the sample reel is decoding.
    // Bound speculative work and never schedule until all audio assets are ready.
    if (!take.pulling && ahead < previewSeconds + (take.buffer ? 2 : 0)) void refill(take);
    if (first || late) {
      const fraction = Math.min(1, ahead / previewSeconds);
      if (take.buffered !== fraction) buffering(fraction);
      take.buffered = fraction;
      if (!take.buffer || fraction < 1) return;
    }
    // An onset is complete only once the decoder advances. Never schedule
    // part of a chord just because an inference batch ended.
    if (next === boundary) return;
    if (first) {
      take.origin = now + (take.opening ? .29 : .085);
      take.bus.gain.setTargetAtTime(1, take.origin - .055, take.opening ? .24 : .095);
    }
    if (late) take.origin = now + .06 - next;
    // Keep a small margin beyond the top of the roll. A visible note is
    // always a real scheduled source, even across a transport correction.
    while (pending.length && pending[0].seconds < boundary && pending[0].seconds + take.origin < now + previewSeconds + .35) {
      const note = pending.shift();
      const event = { ...note, at: take.origin + note.seconds };
      const source = strike(ctx, take.buffer, take.outputs, event);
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
      voices: new Set(), sources: new Set() };
    playing = true;
    try {
      const running = ctx.resume();
      void refill(take, seed);
      reel ??= fetch(asset('studio.mp3'), { signal: AbortSignal.timeout(120000) }).then(response => {
        if (!response.ok) throw Error(`Sample reel: ${response.status}`);
        return response.arrayBuffer();
      }).then(bytes => ctx.decodeAudioData(bytes));
      [take.buffer] = await Promise.all([reel, running, visuals]);
      if (take !== current) return;
      if (opening) prepared?.();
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
