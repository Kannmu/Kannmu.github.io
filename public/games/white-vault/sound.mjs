import { diffuseTail } from '../shared/diffuse-tail.mjs';

const { min, max, exp, cos, sin, hypot, random } = Math;

// Stochastic contact pressure in broad bands, with separate heel, roll and
// toe envelopes. No tonal excitation, even in the lowest band.
export function footfall(ctx, speed, depth) {
  const rate = ctx.sampleRate,
    buffer = ctx.createBuffer(1, Math.ceil(rate * 0.56), rate),
    samples = buffer.getChannelData(0),
    wet = 1 - exp(-5 * depth),
    force = (0.67 + 0.1 * speed) * (0.89 + 0.21 * random());
  function contact(time, attack, decay, gain, lo, hi) {
    const a = 1 - exp(-6.283 * lo / rate),
      b = 1 - exp(-6.283 * hi / rate),
      fall = exp(-1 / (decay * rate)),
      rise = exp(-1 / (attack * rate)),
      start = Math.floor(time * rate),
      end = min(samples.length, Math.ceil(start + 7 * decay * rate));
    let high = 0, low = 0, env = 1, seed = (random() * 0x7fffffff) | 1;
    for (let i = start; i < end; i++) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      high += b * (seed / 2147483648 - high);
      low += a * (high - low);
      samples[i] += gain * (1 - env) * (high - low);
      gain *= fall;
      env *= rise;
    }
  }
  const heel = force * (1 - wet * 0.91);
  const toe = 0.123 - 0.01 * speed + 0.021 * random();
  for (const [t, g] of [[0, heel], [toe, heel * (0.38 + random() * 0.19)]]) {
    contact(t, 0.002, 0.036, 1.82 * g, 48, 165 + 72 * random());
    contact(t + 0.002, 0.001, 0.013, 0.41 * g, 205, 880 + 380 * random());
    contact(t + 0.004, 0.001, 0.006, 0.13 * g, 850, 3600);
    contact(t + 0.013, 0.012, 0.037, 0.089 * g, 510, 2700 + 1100 * random());
  }
  if (wet) {
    const span = 0.1 + depth * 0.18, g = force * wet;
    contact(0, 0.006, span * 0.53, g * 0.64, 68, 465);
    contact(toe, 0.012, span * 0.38, g * 0.36, 310, 1510);
    for (let i = 0; i < 24 + depth * 33; i++) {
      const u = random(), hz = 740 + random() ** 2 * 4200;
      contact(u * span, 0.0014, 0.005 + random() * 0.016, g * 0.14 * random(), hz * 0.34, hz);
    }
  }
  return buffer;
}

export function acoustics(unavailable) {
  let ctx, output, send, worker, bus, lastField, measured;
  let level = 0, dead = false, ready = false, pending = false;
  let stepAt = 0.38, stride = 0, side = 1, echoes = [];
  const shores = new Map(), fading = new Set();
  function fail(error) {
    if (dead) return;
    dead = true;
    worker?.terminate();
    ctx?.close();
    console.error(error);
    unavailable();
  }
  function start() {
    if (dead) return;
    try {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        output = ctx.createGain();
        output.gain.value = level;
        output.connect(ctx.destination);
        send = ctx.createGain();
        worker = new Worker(import.meta.resolve('./acoustic.mjs'), { type: 'module' });
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          pending = false;
          if (dead || !level) return;
          try {
            echoes = data.echoes;
            room(data.space);
            water(data.water);
          } catch (error) {
            fail(error);
          }
        };
        ctx.audioWorklet.addModule(import.meta.resolve('./water.mjs')).then(() => { ready = true; }, fail);
      }
      if (ctx.state !== 'running') ctx.resume().catch(fail);
    } catch (error) {
      fail(error);
    }
  }
  function volume(v) {
    level = v;
    if (output && !dead) output.gain.setTargetAtTime(v, ctx.currentTime, 0.018);
  }
  function pause() {
    if (ctx && !dead) ctx.suspend().catch(fail);
  }
  function place(node, point, time = 0) {
    for (const [i, param] of [node.positionX, node.positionY, node.positionZ].entries()) {
      if (time) param.setTargetAtTime(point[i], ctx.currentTime, time);
      else param.value = point[i];
    }
  }
  function spatial(source, point, gain, hz) {
    const tone = ctx.createBiquadFilter(), level = ctx.createGain(), pan = ctx.createPanner();
    pan.panningModel = 'HRTF';
    pan.rolloffFactor = 0; // Path loss already includes the actual detour.
    place(pan, point);
    tone.frequency.value = min(ctx.sampleRate * 0.45, hz);
    tone.Q.value = -4;
    level.gain.value = gain;
    source.connect(tone).connect(level).connect(pan).connect(output);
    return { source, tone, level, pan };
  }
  function room({ low, high, diffuse, escape, delays }) {
    const now = ctx.currentTime;
    const gain = (0.17 + 0.48 * diffuse) * (1 - escape);
    if (bus && Math.abs(low - bus.low) < 0.28 * bus.low) {
      bus.input.gain.setTargetAtTime(gain * bus.scale, now, 0.09);
      return;
    }
    if (bus) {
      bus.input.gain.setTargetAtTime(0, now, 0.09);
      bus.end = now + bus.low + 0.65;
      fading.add(bus);
      bus = null;
    }
    if (low <= 0) return;
    bus = diffuseTail(ctx, delays, low, high);
    bus.low = low;
    bus.scale = bus.input.gain.value;
    bus.input.gain.value = 0;
    bus.input.gain.setTargetAtTime(gain * bus.scale, now, 0.075);
    send.connect(bus.input);
    bus.output.connect(output);
  }
  function water(paths) {
    const now = ctx.currentTime;
    for (const path of paths) {
      let voice = shores.get(path.id);
      if (!voice) {
        const source = new AudioWorkletNode(ctx, 'vault-shore', { numberOfInputs: 0, outputChannelCount: [1] });
        source.onprocessorerror = fail;
        voice = spatial(source, path.arrival, 0, path.hz);
        voice.level.connect(send);
        shores.set(path.id, voice);
      }
      place(voice.pan, path.arrival, 0.11);
      voice.tone.frequency.setTargetAtTime(path.hz, now, 0.11);
      voice.level.gain.setTargetAtTime(path.gain, now, 0.14);
      voice.end = Infinity;
    }
    for (const [id, voice] of shores) {
      if (voice.end !== Infinity || paths.some((p) => p.id === id)) continue;
      voice.level.gain.setTargetAtTime(0, now, 0.14);
      voice.end = now + 1.25;
    }
  }
  function update(p, world, { distance, wet }, dt) {
    if (!ctx || dead || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    for (const tail of fading) {
      if (now <= tail.end) continue;
      send.disconnect(tail.input);
      tail.dispose();
      fading.delete(tail);
    }
    for (const [id, voice] of shores) {
      if (now <= voice.end) continue;
      voice.source.port.postMessage('stop');
      voice.source.disconnect();
      voice.pan.disconnect();
      voice.level.disconnect();
      shores.delete(id);
    }
    if (!level) {
      if (measured) {
        water([]);
        measured = null;
      }
      return;
    }
    const ear = [p.x, p.eye, p.z], c = cos(p.yaw), s = sin(p.yaw),
      t = sin(p.pitch), l = cos(p.pitch), listener = ctx.listener;
    place(listener, ear);
    listener.forwardX.value = s * l;
    listener.forwardY.value = t;
    listener.forwardZ.value = -c * l;
    listener.upX.value = -s * t;
    listener.upY.value = l;
    listener.upZ.value = c * t;
    const shoe = [p.x, p.y + wet + 0.05, p.z];
    const moved = !measured || hypot(p.x - measured[0], p.eye - measured[1], p.z - measured[2]) > 0.48;
    if (ready && !pending && (lastField !== world || moved)) {
      pending = true;
      measured = ear;
      const { ox, oz, packed, refs } = world;
      worker.postMessage(lastField === world ? { ear, shoe } : { ear, shoe, ox, oz, packed, refs });
      lastField = world;
    }
    stride += distance;
    const speed = min(6, distance / max(0.001, dt));
    if (stride < stepAt || speed < 0.05) return;
    stepAt = stride + 0.91 + 0.147 * speed - 0.17 * min(wet, 1);
    side *= -1;
    shoe[0] += 0.094 * side * c;
    shoe[2] += 0.094 * side * s;
    const source = ctx.createBufferSource();
    source.buffer = footfall(ctx, speed, wet);
    const delay = hypot(0.094, ear[1] - shoe[1]) / 343;
    spatial(source, shoe, 0.86, 12000).level.connect(send);
    for (const echo of echoes) {
      const tap = ctx.createDelay();
      tap.delayTime.value = max(0, echo.delay - delay);
      source.connect(tap);
      spatial(tap, echo.image, echo.gain, 8700 / (1 + echo.delay * 9));
    }
    source.start(now + delay);
  }
  return { start, pause, volume, update };
}
