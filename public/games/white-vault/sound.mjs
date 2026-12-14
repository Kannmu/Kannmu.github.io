import { firstHit } from '../shared/ray-index.mjs';
import { diffuseTail } from '../shared/diffuse-tail.mjs';

const C = 343,
  tau = 2 * Math.PI;
const { min, max, sqrt, exp, cos, sin, hypot, random } = Math;
const add = (a, b, t) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a) => hypot(...a);
const unit = (a) => {
  const d = length(a) || 1;
  return a.map((v) => v / d);
};
const distance = (a, b) => length(add(a, b, -1));
const rays = Array.from({ length: 96 }, (_, i) => {
  const y = (i + 0.5) / 48 - 1,
    r = sqrt(1 - y * y),
    a = i * 2.39996323;
  return [r * cos(a), y, r * sin(a)];
});

// Keep every path relative to the listener's tile. A ray crossing a section
// continues in the next triangle tree; the section itself never reflects.
export function field(room, get) {
  const blocks = [],
    pools = [];
  for (const { dx, dz } of [{ dx: 0, dz: 0 }, ...room.cuts]) {
    const t = get(room.i + dx, room.j + dz);
    if (!t) continue;
    const offset = [64 * dx, t.base - room.base, 64 * dz];
    blocks.push({ offset, tree: t.boundary });
    for (const p of t.pools)
      pools.push({
        x: p.x + offset[0],
        X: p.X + offset[0],
        z: p.z + offset[2],
        Z: p.Z + offset[2],
        y: p.level + offset[1],
      });
  }
  function cast(from, dir, limit = 85) {
    let nearest = null;
    for (const { tree, offset } of blocks) {
      const p = add(from, offset, -1);
      if (Math.abs(p[0]) > 32 + Math.abs(dir[0]) * limit || Math.abs(p[2]) > 32 + Math.abs(dir[2]) * limit) continue;
      const hit = firstHit(tree, p, dir, limit, 0.004);
      if (hit) {
        nearest = hit;
        limit = hit.distance;
      }
    }
    if (dir[1] < 0)
      for (const { x, X, z, Z, y } of pools) {
        const d = (y - from[1]) / dir[1];
        if (d < 0.004 || d >= limit) continue;
        const [a, , b] = add(from, dir, d);
        if (a >= x && a <= X && b >= z && b <= Z) {
          nearest = { distance: d, normal: [0, 1, 0] };
          limit = d;
        }
      }
    return nearest;
  }
  function clear(a, b) {
    const delta = add(b, a, -1);
    return !cast(a, unit(delta), length(delta) - 0.016);
  }
  return { cast, clear, pools };
}

// Sample actual free paths, including escape through the roof. Eyring decay
// in two bands fitted to the observed survival per reflection and air loss.
export function measure(world, ear) {
  const planes = new Map();
  const paths = [];
  let travelled = 0,
    bounces = 0,
    trials = 0;
  for (const ray of rays) {
    let start = ear,
      dir = ray;
    for (let i = 0; i < 3; i++) {
      trials++;
      const hit = world.cast(start, dir);
      if (!hit) break;
      const { normal: n, distance: d } = hit;
      const point = add(start, dir, d);
      travelled += d;
      paths.push(d);
      bounces++;
      if (!i) {
        const k = [...n, dot(n, point)].map((x) => Math.round(x * 100)).join();
        if (!planes.has(k)) planes.set(k, { n, point });
      }
      dir = add(dir, n, -2 * dot(n, dir));
      start = add(point, n, 0.008);
    }
  }
  const free = travelled / max(1, bounces),
    survival = bounces / trials;
  const decay = (absorption, air) =>
    min(5.5, (13.8155 * free) / C / (air * free - Math.log(max(0.001, survival * (1 - absorption)))));
  // Sample the measured distribution, rather than tuning delay lengths
  // for individual halls. Blend the shortest grazing paths toward the mean.
  paths.sort((a, b) => a - b);
  const delays = Array.from({ length: 8 }, (_, k) => {
    const d = paths[Math.floor(((k + 0.5) * paths.length) / 8)] ?? 0;
    return (0.62 * free + 0.38 * d) / C;
  });
  return {
    planes: [...planes.values()],
    delays,
    free,
    escape: 1 - survival,
    low: decay(0.115, 0.0015),
    high: decay(0.22, 0.005),
  };
}

// Image-source reflection is accepted only if the visible facet is actually
// present at the specular point AND the leg to the shoe is unobstructed.
export function reflections(world, space, ear, source) {
  const echoes = [];
  for (const { n, point } of space.planes) {
    const gap = dot(n, add(source, point, -1));
    if (gap <= 0.01) continue;
    const v = add(add(source, n, -2 * gap), ear, -1),
      d = length(v),
      dir = unit(v);
    const hit = world.cast(ear, dir, d);
    if (!hit || dot(n, hit.normal) < 0.999) continue;
    const q = add(ear, dir, hit.distance);
    if (Math.abs(dot(n, add(q, point, -1))) > 0.022 || !world.clear(add(q, n, 0.012), source)) continue;
    echoes.push({ dir, delay: d / C, gain: 0.81 / (1 + d) });
  }
  return echoes.sort((a, b) => a.delay - b.delay).slice(0, 12);
}

// Test real shoreline sites. For a blocked ray, look for a short visible
// two-leg path through an adjacent opening; its excess length removes highs.
export function route(world, ear, source) {
  const direct = distance(ear, source),
    dir = unit(add(source, ear, -1));
  const wall = world.cast(ear, dir, direct - 0.02);
  if (!wall) return { source, arrival: source, d: direct, transmission: 1, hz: 12000 };
  let best;
  for (const radius of [0.65, 1.55, 3.3, 6.4]) {
    for (const side of [-1, 1, 0]) {
      const edge = add(ear, dir, min(direct * 0.88, wall.distance + 0.32));
      const q = side ? add(edge, [dir[2], 0, -dir[0]], side * radius) : add(edge, [0, 1, 0], radius);
      if (!world.clear(ear, q) || !world.clear(q, source)) continue;
      const d = distance(ear, q) + distance(q, source),
        loss = sqrt(1 + 12 * max(0, d - direct));
      if (!best || best.d > d) best = { source, arrival: q, d, transmission: 0.68 / loss, hz: 440 + 3100 / loss };
    }
    if (best) return best;
  }
  return null;
}
function shore(world, ear) {
  const points = [];
  for (const { x, X, z, Z, y } of world.pools) {
    for (const dir of [-1, 1])
      for (const u of [0.19, 0.51, 0.81]) {
        // Stay off the emerged first tread of a submerged stair.
        const a = dir < 0 ? x + 0.42 : X - 0.42,
          b = dir < 0 ? z + 0.42 : Z - 0.42;
        for (const q of [
          [a, y + 0.045, z + (Z - z) * u],
          [x + (X - x) * u, y + 0.045, b],
        ]) {
          const d = distance(ear, q);
          if (d > 45) continue;
          // A site embedded in a stepped pier cannot emit water sounds.
          if (!world.cast(q, [0, -1, 0], 0.06) || world.cast(q, [0, 1, 0], 0.25)) continue;
          points.push({ q, score: d * (0.72 + random() * 0.72) });
        }
      }
  }
  let best;
  for (const { q } of points.sort((a, b) => a.score - b.score).slice(0, 12)) {
    const path = route(world, ear, q);
    if (!path) continue;
    if (!best || path.transmission / (4 + path.d) > best.transmission / (4 + best.d)) best = path;
    if (best.transmission === 1) break;
  }
  return best;
}

// Finite impact, never a loop. A damped heel and a softer toe exciting the
// same stone modes. The wet component is a cloud of decaying air cavities;
// their resonant frequencies follow the inverse radius (Minnaert relation).
function voice(ctx, speed, depth, lap) {
  const rate = ctx.sampleRate,
    buffer = ctx.createBuffer(1, Math.ceil(rate * (lap ? 0.86 : 0.5)), rate);
  const out = buffer.getChannelData(0),
    wet = lap ? 1 : min(1, depth * 2.8);
  function burst(start, duration, amplitude, frequency, roughness) {
    let filtered = 0;
    // Recurrence for the damped chirp: phase is quadratic in sample time,
    // so the rotation of the oscillator itself advances at a constant rate.
    const decay = exp(-1 / (rate * duration)),
      step = (tau * frequency) / rate;
    const accel = (0.1 * step) / (duration * rate),
      ca = cos(accel),
      sa = sin(accel);
    let c = cos(step + accel * 0.5),
      s = sin(step + accel * 0.5),
      x = 0.28,
      y = 0;
    let noise = (random() * 0x7fffffff) | 1;
    const begin = Math.floor(start * rate),
      end = min(out.length, begin + Math.ceil(duration * rate * 6));
    for (let i = begin; i < end; i++) {
      noise ^= noise << 13;
      noise ^= noise >>> 17;
      noise ^= noise << 5;
      filtered += (noise / 2147483648 - filtered) * roughness;
      out[i] += amplitude * Math.min(1, ((i - begin) * 2800) / rate) * (filtered + y);
      amplitude *= decay;
      const nextX = x * c - y * s,
        nextC = c * ca - s * sa;
      y = x * s + y * c;
      x = nextX;
      s = c * sa + s * ca;
      c = nextC;
    }
  }
  if (!lap) {
    const force = (0.72 + speed * 0.12) * (0.86 + 0.24 * random()) * (1 - 0.91 * wet);
    const heel = 95 + random() * 37;
    for (const [t, g] of [
      [0, force],
      [0.142 - 0.011 * speed, force * 0.53],
    ]) {
      burst(t, 0.027, g * 0.56, heel, 0.052);
      burst(t + 0.001, 0.009, g * 0.245, 590 + random() * 90, 0.44);
      burst(t, 0.006, g * 0.17, 0, 0.91);
      burst(t + 0.018, 0.031, g * 0.083, 0, 0.24);
    }
  }
  if (wet) {
    const force = wet * (lap ? 0.34 : 0.53 + speed * 0.106);
    const span = lap ? 0.58 : 0.095 + depth * 0.135;
    for (let i = 0; i < (lap ? 46 : 20 + depth * 18); i++) {
      const u = random(),
        r = 0.00065 + random() ** 2 * 0.006;
      burst(u * span, 0.006 + r * 2, force * (0.026 + 0.057 * random()) * sin(Math.PI * u) ** 0.6, 3.26 / r, 0.18);
    }
    burst(0.016, span * 0.42, 0.21 * force, 0, 0.065);
  }
  return buffer;
}

export function acoustics(unavailable) {
  let ctx,
    output,
    level = 0,
    dead = false,
    stepAt = 0.38,
    lastDistance = 0,
    lapAt = 0.24;
  let bus,
    where,
    roomAt,
    side = 1;
  const voices = new Set();
  const fading = new Set();
  function start() {
    if (dead) return;
    try {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        output = ctx.createGain();
        output.gain.value = level;
        output.connect(ctx.destination);
      }
      if (ctx.state !== 'running') ctx.resume().catch(unavailable);
    } catch {
      dead = true;
      unavailable();
    }
  }
  function volume(v) {
    level = v;
    if (output) output.gain.setTargetAtTime(v, ctx.currentTime, 0.018);
  }
  function pause() {
    if (ctx && ctx.state !== 'closed') ctx.suspend().catch(unavailable);
  }
  function update(p, room, get, depth, dt) {
    const speed = min(6, (p.distance - lastDistance) / max(0.001, dt));
    lastDistance = p.distance;
    for (const tail of fading)
      if (ctx.currentTime > tail.end) {
        tail.dispose();
        fading.delete(tail);
      }
    if (!ctx || ctx.state !== 'running' || !level) {
      stepAt = p.distance + 0.35;
      return;
    }
    const now = ctx.currentTime;
    const pan = (dir) => max(-1, min(1, cos(p.yaw) * dir[0] + sin(p.yaw) * dir[2]));
    for (const v of voices) {
      if (v.end < now) {
        voices.delete(v);
        continue;
      }
      v.node.pan.setTargetAtTime(
        pan(unit([v.x - p.x - (p.i - v.i) * 64, v.y - p.eye + v.base - room.base, v.z - p.z - (p.j - v.j) * 64])),
        now,
        0.04,
      );
    }
    const step = p.distance >= stepAt && speed > 0.05 && !p.fall;
    if (!step && now < lapAt) return;
    const ear = [p.x, p.eye, p.z],
      world = field(room, get);
    const lap = !step;
    let path;
    if (lap) {
      lapAt = now + 0.58 + random() * 1.84;
      path = shore(world, ear);
      if (!path) return;
    } else {
      stepAt = p.distance + 0.91 + 0.147 * speed - 0.17 * min(depth, 1);
      side *= -1;
      const shoe = [p.x + 0.094 * side * cos(p.yaw), p.foot + depth + 0.05, p.z + 0.094 * side * sin(p.yaw)];
      path = { source: shoe, arrival: shoe, d: distance(ear, shoe), transmission: 1, hz: 14500 };
    }
    const space = measure(world, ear);
    if (!bus || room !== roomAt || distance(where, ear) > 4.5) {
      if (bus) fading.add(bus);
      bus = null;
      if (space.low > 0) {
        bus = diffuseTail(ctx, space.delays, space.low, space.high);
        bus.input.gain.value *= 0.46 * (1 - space.escape);
        bus.output.connect(output);
        bus.decay = space.low;
      }
      where = ear;
      roomAt = room;
    }
    const source = ctx.createBufferSource(),
      tone = ctx.createBiquadFilter();
    source.buffer = voice(ctx, speed, depth, lap);
    tone.frequency.value = min(ctx.sampleRate * 0.45, path.hz);
    tone.Q.value = -4;
    source.connect(tone);
    function send(signal, dir, gain) {
      const g = ctx.createGain(),
        stereo = ctx.createStereoPanner();
      g.gain.value = gain;
      stereo.pan.value = pan(dir);
      signal.connect(g).connect(stereo).connect(output);
      return stereo;
    }
    const strength = path.transmission * (lap ? 3.7 / (3 + path.d) : 0.9);
    const direct = send(tone, unit(add(path.arrival, ear, -1)), strength);
    if (bus) {
      direct.connect(bus.input);
      bus.end = now + path.d / C + source.buffer.duration + bus.decay + 0.2;
    }
    if (lap) {
      const [x, y, z] = path.arrival;
      voices.add({ node: direct, x, y, z, i: p.i, j: p.j, base: room.base, end: now + 1.1 });
    }
    if (path.transmission === 1)
      for (const echo of reflections(world, space, ear, path.source)) {
        const tap = ctx.createDelay(),
          loss = ctx.createBiquadFilter();
        tap.delayTime.value = max(0, echo.delay - path.d / C);
        loss.frequency.value = 8700 / (1 + echo.delay * 9);
        loss.Q.value = -4;
        tone.connect(tap).connect(loss);
        send(loss, echo.dir, echo.gain * (lap ? 1.8 : 1));
      }
    source.start(now + path.d / C);
  }
  return { start, pause, volume, update };
}
