import { mixUint32 } from '../shared/world-hash.mjs';
import { cover, finished } from './forest.mjs';

// Draw at atlas resolution. All coordinates below are landscape pixels, never CSS pixels.
const colors = [
  ['#cf8050','#df965a','#eaa55f','#efb369','#f6c477','#ffda91','#ffe7aa'],
  ['#993f39','#b55539','#cf673a','#df7943','#ee9253','#ffb768','#ffd78b'],
  ['#be927f','#d3ac93','#e4c4a4','#edd3b6','#f3dfc5','#f8eaca','#fff8e4'],
  ['#4c3541','#644350','#74505a','#825b60','#996861','#b68370','#e9a277'],
];
const leaves = [
  ['#1d5841','#26714a','#439642','#78b938','#bada4c'],
  ['#174e46','#15634b','#208450','#47ad5a','#8bcf58'],
  ['#466335','#607b29','#8aa124','#babd34','#ecd84a'],
  ['#244850','#245959','#267364','#429567','#80b55d'],
];
const grass = ['#569a4b','#64a74b','#72b251','#85bd51','#97c951','#afce56','#cad66c'];
const { sin, cos, floor, round, min, max, hypot, PI } = Math;
const roll = n => mixUint32(n) / 4294967296;
const clamp = (n, a, b) => min(b, max(a, n));
function rect(c, color, x, y, w = 1, h = 1) {
  c.fillStyle = color;
  c.fillRect(round(x), round(y), round(w), round(h));
}
function oval(c, color, x, y, rx, ry) {
  c.fillStyle = color;
  for (let j = -floor(ry); j <= ry; j++) {
    const dx = round(rx * Math.sqrt(1 - (j / ry) ** 2));
    c.fillRect(round(x) - dx, round(y) + j, 2 * dx + 1, 1);
  }
}
function line(c, color, x, y, dx, dy, size = 1) {
  const steps = max(1, Math.ceil(max(Math.abs(dx), Math.abs(dy))));
  for (let i = 0; i <= steps; i++) rect(c, color, x + dx * i / steps, y + dy * i / steps, size, size);
}
function noise(x, y, seed) {
  const a = floor(x), b = floor(y);
  const h = a + b * 65537 + seed;
  const fx = (1 - cos(PI * (x - a))) / 2, fy = (1 - cos(PI * (y - b))) / 2;
  return (roll(h) * (1 - fx) + roll(h + 1) * fx) * (1 - fy) + (roll(h + 65537) * (1 - fx) + roll(h + 65538) * fx) * fy;
}
function rock(c, x, y, r, seed, kind) {
  const t = kind === 3 ? ['#42303a','#573643','#764851','#9b5960','#c57767','#e9a075'] :
    ['#964939','#b65b39','#cc703f','#e48c4d','#f3a761','#ffd083'];
  const height = round(r * (0.6 + roll(seed) * (kind === 1 ? 1.5 : 0.7)));
  oval(c, '#822f2440', x + r * 0.6, y + 1, 1.5 * r, r * 0.5);
  for (let i = 0; i < height; i++) {
    const level = i / height, lip = i % 7 === 0;
    const width = r * (1 - 0.4 * level) + (lip ? 1 : 0);
    const split = x + sin(seed) * r / 3 + floor(level * 3);
    rect(c, t[lip ? 2 : 3], x - width, y - i, width * 2);
    rect(c, t[lip ? 4 : 5], x - width, y - i, width * 0.3);
    rect(c, t[lip ? 0 : 1], split, y - i, x + width - split + 1);
    rect(c, t[lip ? 1 : 2], x + width * 0.68, y - i, width * 0.25);
  }
  oval(c, t[4], x, y - height, r * 0.65, 0.25 * r);
  rect(c, t[5], x - 0.53 * r, y - height - 1, r * 0.8);
}
function cactus(c, x, y, h, flip) {
  oval(c, '#96411f4d', x + 3, y, 7, 2);
  for (const [dx, dy, len] of [[0, 0, h], [-4, -4, h / 3], [4, -7, h / 3]]) {
    const a = x + dx * flip, b = y + dy;
    if (dx) rect(c, '#567445', min(a, x), b - 1, 6, 3);
    rect(c, '#436247', a - 1, b - len, 3, len + 1);
    rect(c, '#74913f', a - 1, b - len, 2, len);
    rect(c, '#b4b957', a - 1, b - len, 1, len - 2);
    rect(c, '#71903d', a, b - len - 1);
  }
  rect(c, '#d95236', x - 1, y - h - 2, 2, 2);
}
function desert(c, w, h, seed, kind) {
  const sand = colors[kind];
  const stone = kind === 1 ? 1.55 : kind === 2 ? 0.5 : 1;
  for (let y = 0; y < h; y++) {
    let last = -1, start = 0;
    for (let x = 0; x <= w; x++) {
      const a = noise(x / 85, y / 56, seed), b = noise(x / 21, y / 26, seed + 313);
      const wave = y / 63 + x / 340 + 0.35 * sin(x / 54 + seed) + a * 0.8 + b * 0.045;
      const ridge = wave - floor(wave);
      let band = ridge < .024 ? 5 : ridge < .115 ? 1 : ridge < .22 ? 2 : ridge < .46 ? 3 : 4;
      if (kind === 1) band = floor((a * 3 + b * 0.5 + ridge) % 4) + 1;
      if (kind === 2) band = Math.abs(b - 0.5) < 0.025 ? 5 : floor(2.4 + a * 2 + b * 0.6);
      if (kind === 3) band = Math.abs(a - .6) < .016 ? 5 : floor(a * 3 + b * 1.7);
      const value = min(6, max(0, band + (b > .77 ? 1 : 0) - (a < .2 ? 1 : 0)));
      if (last !== value || x === w) {
        if (x > start) rect(c, sand[last], start, y, x - start);
        start = x; last = value;
      }
    }
  }
  let word = seed;
  const rng = () => roll(++word);
  for (let i = 0; i < w * h / 40; i++) {
    const x = rng() * w, y = rng() * h;
    rect(c, rng() > .5 ? '#fff2b661' : '#91392126', x, y, 1 + rng() ** 5 * 5);
  }
  for (let i = 0; i < w * h / 360; i++) {
    const x = rng() * w, y = rng() * h;
    if (i % 5) {
      rect(c, '#813b2644', x, y, 3);
      rect(c, sand[1], x, y - 1, 2); rect(c, sand[5], x, y - 1);
    } else {
      for (let j = 0; j < 3; j++) {
        const u = x + rng() * 9, v = y + rng() * 5;
        line(c, '#a1583199', u, v, rng() * 5 - 3, -2 - rng() * 2);
        line(c, '#fff0a7', u, v - 1, -2, -2);
      }
    }
  }
  const sites = [];
  for (let i = 0; i < w * h / 9200 * stone + 2; i++) {
    const x = rng() * w, y = rng() * h, r = rng() * 10 + 3;
    if (hypot(x - w / 2, y - h / 2) < 44) continue;
    for (let j = 0; j < 5; j++) sites.push([x + (rng() - .5) * 4 * r, y + (rng() - .5) * r, j ? 1 + rng() * r / 2 : r]);
  }
  for (let i = 0; i < w * h / 17300; i++) sites.push([rng() * w, rng() * h, 0]);
  for (const [x, y, r] of sites.sort((a, b) => a[1] - b[1])) {
    if (r) rock(c, x, y, r, ++word, kind);
    else cactus(c, x, y, 13 + rng() * 6, rng() < .5 ? 1 : -1);
  }
}

function tree(c, x, y, seed, size, type) {
  const pal = leaves[type];
  const trunk = round(size * .95);
  oval(c, '#17482e62', x + size * .5, y, size, size * .38);
  rect(c, '#623f2d', x - 1, y - trunk, 3, trunk + 1);
  rect(c, '#ac6c36', x - 1, y - trunk, 1, trunk);
  y -= trunk;
  if (type === 1 && seed % 3) {
    for (const d of [-1, 1]) for (let i = 0; i < size * 1.35; i++) {
      const fall = (i / size - .55) ** 2 * size;
      rect(c, pal[0], x + d * i, y + fall - 1, 1, i % 3 ? 3 : 1);
      rect(c, pal[d < 0 ? 3 : 2], x + d * i, y + fall - 3, 1, 3);
      rect(c, pal[4], x + d * i / 2, y + fall - size * .9, 1, 2);
      rect(c, pal[2], x + d * i / 2, y + fall - size * .9 + 2, 1, 3);
    }
    rect(c, '#faad39', x - 1, y, 2, 2); return;
  }
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + seed, r = size * (.35 + roll(seed + i) * .26);
    const u = x + cos(a) * size * .55, v = y - size * .36 + sin(a) * size * .34;
    const tone = i < 3 ? 1 : (v < y - size * .4 || u < x ? 3 : 2);
    oval(c, pal[0], u + 1, v + 1, r, r * .8);
    oval(c, pal[tone], u, v, r, r * .78);
    rect(c, pal[tone + 1], u - r * .58, v - r * .52, r);
  }
  if (seed % 7 === 1) for (let i = 0; i < 4; i++) rect(c, '#ffb841', x + sin(i * 5) * size * .6, y - i, 2, 2);
}

// Bake canopy silhouettes once. Late forests contain thousands of crowns.
const sprites = new Map();
function canopy(c, x, y, id, size, roundId) {
  const type = (id % 5 === 0 ? roundId + 1 : id % 4 + roundId) % 4;
  const variant = id % 13, radius = round(size);
  const key = radius * 100 + type * 13 + variant;
  if (!sprites.has(key)) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 34;
    tree(sprite.getContext('2d'), 16, 25, variant, radius, type);
    sprites.set(key, sprite);
  }
  c.drawImage(sprites.get(key), x - 16, y - 25);
}

// Rank pixels once, not once per tick. The wavy advancing front has no unfillable
// corners, even when the first sapling is at the very edge of a portrait phone.
function watershed(w, h, seed, ox, oy) {
  const size = w * h;
  const distance = new Uint32Array(size), tone = new Uint8Array(size);
  const bins = new Uint32Array(Math.ceil((hypot(w, h * 1.32) + 40) * 32));
  const order = new Uint32Array(size), rank = new Uint32Array(size);
  const lake = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const x = i % w, y = floor(i / w);
    const a = noise(x / 38, y / 30, seed), b = noise(x / 11, y / 9, seed + 939);
    const d = hypot(x - ox, (y - oy) * 1.32);
    distance[i] = floor(32 * (d + min(1, d / 90) * (45 * (a - .5) + 17 * (b - .5) + 3 * roll(i))));
    bins[distance[i]]++;
    tone[i] = floor(a * 3 + b * 2 + roll(i));
    lake[i] = hypot(x - ox, (y - oy) * 1.55) * (.75 + a * .38 + b * .23);
  }
  for (let i = 1; i < bins.length; i++) bins[i] += bins[i - 1];
  for (let i = size - 1; i >= 0; i--) order[--bins[distance[i]]] = i;
  for (let i = 0; i < size; i++) rank[order[i]] = i;
  return { order, rank, tone, lake };
}
function paint(c, base, s, w, h, field, seed, ox, oy) {
  c.drawImage(base, 0, 0);
  if (!s.trees) return;
  // At continent scale one pixel represents a grove. Give the first few hundred
  // trees a legible footprint, then progressively zoom out to the full census.
  const area = min(1, cover(s) ** .42), n = round(w * h * area);
  const lakeRadius = cover(s) < .01 ? 0 : min(w, h) * (.058 + area * .109);
  const { order, rank, tone, lake } = field;
  const pixels = c.getImageData(0, 0, w, h);
  const data = new Uint32Array(pixels.data.buffer);
  const ramp = [...grass, '#bad860','#dfdb75','#e8dd92','#8dd9bc','#50cfc2','#21b9be','#139bab','#18879b'].map(hex => {
    // Canvas ImageData channels are RGBA regardless of host byte order.
    return new Uint32Array(new Uint8Array([...hex.slice(1).match(/../g).map(v => parseInt(v, 16)), 255]).buffer)[0];
  });
  const rim = finished(s) ? n : n - Math.sqrt(n) * 12;
  for (let j = 0; j < n; j++) {
    const i = order[j], depth = lakeRadius - lake[i];
    let color = tone[i];
    if (j > rim) color = min(8, color + 3);
    if (lakeRadius && depth > -3) color = depth < -1 ? 9 : depth < 1 ? 10 : depth < 3 ? 11 : depth < 6 ? 12 : depth < 11 ? 13 : 14;
    data[i] = ramp[color];
  }
  c.putImageData(pixels, 0, 0);
  const trees = [];
  for (let i = 0; i < n; i += 21) {
    const pos = order[i];
    if (lake[pos] < lakeRadius + 2) continue;
    const x = pos % w, y = floor(pos / w);
    const color = ['#fbcd44','#fef8bd','#ff9661','#c4e774','#598937'][pos % 5];
    rect(c, '#588b34', x, y, 1, 2);
    rect(c, color, x, y - 1, 1 + pos % 2, 1);
    const id = mixUint32(pos + seed);
    if (id % 4 === 1 && tone[pos] <= 3 && trees.length < Math.floor(s.trees) - s.marks.length) {
      trees.push([x, y, id >>> 2, 3 + roll(pos + seed) * 5]);
    }
  }
  for (let i = 0; i < s.marks.length; i++) {
    const [a,b] = s.marks[i], x = round(a * (w - 1)), y = round(b * (h - 1));
    if (lakeRadius && lake[y * w + x] < lakeRadius + 1) continue;
    if (rank[y * w + x] >= n) {
      oval(c, '#cedb62', x, y, 7, 4); oval(c, '#8fc34f', x, y, 5, 3);
    }
    trees.push([x, y, mixUint32(x + w * y), i === 0 ? 10 : 5]);
  }
  trees.sort((a,b) => a[1] - b[1]);
  for (const [x, y, id, size] of trees) canopy(c, x, y, id, size, s.round);
  if (lakeRadius) for (let j = 0; j < 9; j++) {
    const x = ox + cos(j * 7) * lakeRadius * .65, y = oy + sin(j * 7) * lakeRadius * .37;
    rect(c, '#56dbd7', x, y, 3 + j % 4); rect(c, '#99eee1', x + 3, y - 1, 2);
  }
}
function life(c, s, w, h, ox, oy, t) {
  const fraction = cover(s);
  if (s.trees >= 500) for (let i = 0; i < 6; i++) {
    const x = ox + sin(i + t * .6) * (12 + i * 5), y = oy - 10 + sin(3 * i + t * 1.7) * 12;
    const flap = round(1 + sin(t * 14 + i));
    rect(c, '#673d31', x, y, 1, 2);
    for (const d of [-1,1]) rect(c, i % 2 ? '#ff8b22' : '#fffad0', x + d * flap - (d < 0), y - 1, 2, 2);
  }
  if (fraction >= .01) {
    const r = min(w,h) * (.058 + fraction ** .42 * .109);
    for (let j = 0; j < 13; j++) {
      const x = ox + sin(j * 7 + .25 * t) * r * .67, y = oy + cos(j * 3.4) * .43 * r;
      rect(c, '#cdfff4', x, y, 2 + 2 * sin(t * 2 + j));
    }
  }
  if (fraction >= .1) for (let i = 0; i < 8; i++) {
    const x = ((t * 13 + i * 11) % (w + 95)) - 45, y = h * .32 + Math.abs(4 - i) * 6 + sin(.9 * t + i) * 3;
    for (const d of [-1,1]) line(c, '#304047', x, y, d * 4, sin(t * 6 + i) * 2 - 1);
    rect(c, '#fff7de', x - 1, y - 1, 3); rect(c, '#203e423d', x + 7, y + 14, 6);
  }
  if (fraction >= .4) for (let j = 0; j < 4; j++) {
    const x = clamp(ox, w * .3, w * .7) - 36 + j * 23 + sin(t * .45 + j) * 5;
    const y = clamp(oy, h * .25, h * .54) + h * .15 + (j % 2) * 12;
    oval(c, '#37562499', x, y, 7, 2);
    for (const d of [-1, 1]) line(c, '#553524', x + 3 * d, y - 6, sin(j + t * 3) * d, 6);
    oval(c, '#f5bc66', x, y - 6, 5, 2); rect(c, '#fff1be', x - 4, y - 5, 7);
    line(c, '#c37532', x + 3, y - 6, 2, -4, 2); rect(c, '#ffe39d', x + 5, y - 11, 4, 2);
    rect(c, '#553524', x + 7, y - 11); line(c, '#513929', x + 5, y - 11, -2, -4);
  }
  if (s.levels[3] && !finished(s)) {
    const x = w * (.5 + .4 * sin(t * .34)), y = h * (.48 + .26 * sin(t * .69));
    oval(c, '#392c3038', x + 7, y + 17, 7, 2);
    rect(c, '#394b4b', x - 7, y, 15, 2); rect(c, '#f4f5d6', x - 4, y - 2, 9, 4);
    rect(c, '#da5d28', x - 2, y, 5, 2);
    for (const d of [-1, 1]) {
      rect(c, '#2e5454', x + d * 7, y - 2, 2, 4);
      rect(c, '#fff8ce', x + d * 7 - 3, y - 3, 7);
    }
    for (let j = 0; j < 6; j++) rect(c, '#fff287', x + sin(j + t * 9) * 3, y + 3 + (j * 3 + t * 18) % 18);
  }
  if (s.levels[4] && !finished(s)) {
    const x = w * (.5 + .37 * sin(t * .17)), y = h * .24;
    for (let i = 0; i < 25; i++) line(c, '#c4f9ff', x + i * 19 % 43 - 21, y + (i * 13 + t * 51) % 38, -1, 3);
    for (let i = -2; i <= 2; i++) {
      oval(c, '#b6dadd', x + i * 8, y, 10, 11 - Math.abs(i) * 3);
      oval(c, '#fffbe6', x + i * 8 - 1, y - 3, 10, 11 - Math.abs(i) * 3);
    }
  }
}

export function landscape(canvas) {
  const base = document.createElement('canvas'), map = document.createElement('canvas');
  const c = canvas.getContext('2d', { alpha: false });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let state, field, seed, w, h, ox, oy, dirty = true, lastPaint = -Infinity, lastFrame = -Infinity;
  const bursts = [];
  let blossomAt = -Infinity;
  function update(s, force = false) {
    if (finished(s) && state && !finished(state)) blossomAt = performance.now();
    if (!finished(s)) blossomAt = -Infinity;
    if (!state || force || state.round !== s.round || !w) {
      const scale = max(1.65, canvas.clientWidth / 830, canvas.clientHeight / 570);
      w = canvas.width = map.width = base.width = max(1, round(canvas.clientWidth / scale));
      h = canvas.height = map.height = base.height = max(1, round(canvas.clientHeight / scale));
      seed = mixUint32(931 + s.round) % 100000;
      desert(base.getContext('2d'), w, h, seed, s.round % colors.length);
      dirty = true; lastPaint = -Infinity; field = null; bursts.length = 0;
    }
    if (s.marks.length && (!field || s.marks[0] !== state?.marks[0])) {
      ox = round(s.marks[0][0] * (w - 1)); oy = round(s.marks[0][1] * (h - 1));
      field = watershed(w, h, seed, ox, oy);
    }
    if (s.marks !== state?.marks || finished(s) !== (state && finished(state))) lastPaint = -Infinity;
    if (s.trees !== state?.trees || s.marks !== state?.marks) dirty = true;
    state = s;
  }
  function frame(ms) {
    requestAnimationFrame(frame);
    if (!state || ms - lastFrame < 40 || (reduced.matches && !dirty && !bursts.length)) return;
    lastFrame = ms;
    if (dirty && ms - lastPaint > 270) {
      paint(map.getContext('2d', { willReadFrequently: true }), base, state, w, h, field, seed, ox, oy);
      dirty = false; lastPaint = ms;
    }
    const t = reduced.matches ? 0 : ms / 1000;
    c.drawImage(map, 0, 0);
    life(c, state, w, h, ox, oy, t);
    // Wind-blown flowers on the final growth tick. No modal interrupts the view.
    if (!reduced.matches && ms - blossomAt < 6500) {
      for (let i = 0; i < 175; i++) {
        const f = (ms - blossomAt) / 4000 - roll(i + 47) * .55;
        const x = w * roll(seed + 13 * i) + sin(t * 3 + i) * 12;
        const y = h * f;
        rect(c, '#674c3559', x + 1, y + 2, 3, 2);
        rect(c, ['#ffe474','#fff9d6','#ffab79'][i % 3], x, y, 2 + sin(t * 6 + i), 2);
      }
    }
    if (!reduced.matches) for (let j = 0; j < 16; j++) {
      const x = (w * roll(j + seed) + t * (10 + j)) % (w + 28) - 20;
      const y = roll(seed + j * 19) * h + sin(j + t) * 2;
      rect(c, '#fff9c677', x, y, 2 + j % 7);
    }
    for (let j = bursts.length - 1; j >= 0; j--) {
      const [x,y,start] = bursts[j], f = (ms - start) / 550;
      if (f >= 1) { bursts.splice(j, 1); continue; }
      for (let i = 0; i < 10; i++) rect(c, i % 2 ? '#fff6b0' : '#589c37', x + cos(i * 5) * f * 18, y - sin(i * 5) * f * 12 - sin(f * 3) * 12, 2 - f, 2 - f);
    }
  }
  let width = canvas.clientWidth, height = canvas.clientHeight;
  new ResizeObserver(() => {
    if (state && (width !== canvas.clientWidth || height !== canvas.clientHeight)) {
      width = canvas.clientWidth; height = canvas.clientHeight;
      update(state, true);
    }
  }).observe(canvas);
  requestAnimationFrame(frame);
  return { update, burst(x, y) { if (!reduced.matches && bursts.length < 20) bursts.push([x * w, y * h, performance.now()]); } };
}
