// Module workers don't inherit the document's import map. Follow the same
// asset fingerprint as the caller, including the unversioned Node tests.
const { trace, inStone, POOL } = await import('./field.mjs' + new URL(import.meta.url).search);

const C = 343;
const { min, max, sqrt, cos, sin, hypot } = Math;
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

// Sample actual free paths, including escape through the roof. Eyring decay
// in two bands fitted to the observed survival per reflection and air loss.
function clear(world, a, b) {
  const delta = add(b, a, -1);
  return !trace(world, a, unit(delta), length(delta) - 0.016);
}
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
      const hit = trace(world, start, dir);
      if (!hit) break;
      const { n, t: d } = hit;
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
  // Short, repeated returns remain distinct early echoes. The long paths
  // carry most of the diffuse field in an open nave.
  const diffuse = min(1, max(0, (free - 4.5) / 6));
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
    diffuse,
    low: decay(0.2 - 0.137 * diffuse, 0.0013),
    high: decay(0.33 - 0.186 * diffuse, 0.004),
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
    const hit = trace(world, ear, dir, d);
    if (!hit || dot(n, hit.n) < 0.999) continue;
    const q = add(ear, dir, hit.t);
    if (Math.abs(dot(n, add(q, point, -1))) > 0.022 || !clear(world, add(q, n, 0.012), source)) continue;
    if (!echoes.some((e) => dot(e.dir, dir) > 0.9999 && Math.abs(e.delay - d / C) < 0.00005))
      echoes.push({ dir, image: add(ear, v, 1), delay: d / C, gain: 0.81 / (1 + d) });
  }
  return echoes.sort((a, b) => a.delay - b.delay).slice(0, 12);
}

// Test real shoreline sites. For a blocked ray, look for a short visible
// two-leg path through an adjacent opening; its excess length removes highs.
export function route(world, ear, source) {
  if (inStone(world, source)) return null;
  const direct = distance(ear, source),
    dir = unit(add(source, ear, -1));
  const wall = trace(world, ear, dir, direct - 0.02);
  if (!wall) return { source, arrival: source, d: direct, transmission: 1, hz: 12000 };
  let best;
  for (const radius of [0.65, 1.55, 3.3, 6.4]) {
    for (const side of [-1, 1, 0]) {
      const edge = add(ear, dir, min(direct * 0.88, wall.t + 0.32));
      const q = side ? add(edge, [dir[2], 0, -dir[0]], side * radius) : add(edge, [0, 1, 0], radius);
      if (inStone(world, q) || !clear(world, ear, q) || !clear(world, q, source)) continue;
      const d = distance(ear, q) + distance(q, source),
        loss = sqrt(1 + 12 * max(0, d - direct));
      if (!best || best.d > d) best = { source, arrival: q, d, transmission: 0.68 / loss, hz: 440 + 3100 / loss };
    }
    if (best) return best;
  }
  return null;
}
export function shores(world, ear) {
  const points = [];
  for (const p of world.pools) {
    const x = p[0] + world.ox,
      X = p[4] + world.ox,
      z = p[2] + world.oz,
      Z = p[6] + world.oz,
      y = p[5];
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
          if (
            inStone(world, q) ||
            trace(world, q, [0, -1, 0], 0.06)?.kind !== POOL ||
            trace(world, q, [0, 1, 0], 0.25)
          )
            continue;
          points.push({ q, d });
        }
      }
  }
  const paths = [];
  for (const { q } of points.sort((a, b) => a.d - b.d).slice(0, 24)) {
    const path = route(world, ear, q);
    if (!path) continue;
    path.gain = path.transmission * max(0, 1 - (path.d / 45) ** 2) * 4 / (4 + path.d);
    path.id = q.map((v) => Math.round(v * 100)).join();
    paths.push(path);
  }
  return paths.sort((a, b) => b.gain - a.gain).slice(0, 3);
}

// The renderer has already packed the solids. Recreate only views of the
// table here, once per origin. No generation or ray work on the audio thread.
if (typeof WorkerGlobalScope !== 'undefined') {
  let world;
  self.onmessage = ({ data }) => {
    const { packed, refs, ox, oz, ear, shoe } = data;
    if (packed) {
      const blocks = Array.from({ length: packed.length / 16 }, (_, i) => packed.subarray(i * 16, i * 16 + 16));
      world = { ox, oz, blocks, refs, pools: blocks.filter((b) => b[3] === POOL) };
    }
    const space = measure(world, ear);
    const echoes = reflections(world, space, ear, shoe).slice(0, 5);
    delete space.planes;
    self.postMessage({ space, echoes, water: shores(world, ear) });
  };
}
