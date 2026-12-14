// A sloping datum, not a random walk: closing any loop also closes in height.
export function elevation(i, j) {
  return Math.round(1.6 * i - 2.4 * j + 2.5 * Math.sin(i * 0.49 + j * 0.36) + 2 * Math.sin(j * 0.66));
}

// Both banks of a crossing derive the whole section from its address.
function section(i, j, dx, dz, hash) {
  const x = 2 * i + dx,
    z = 2 * j + dz;
  const seed = hash(x, z);
  const entry = x === 0 && z === 1;
  const apse = x === 0 && z === -1;
  const bays = entry ? 1 : apse ? 3 : [1, 1, 3, 3, 5][seed % 5];
  const end = entry || apse ? 0 : (((seed >>> 6) % 9) - 4) * (bays === 5 ? 0.32 : 0.91);
  const pier = 0.64 + 0.09 * ((seed >>> 11) % 4);
  const r = entry
    ? 2.07
    : bays === 5
      ? 1.08
      : bays === 3
        ? 1.32 + 0.15 * ((seed >>> 16) % 3)
        : 1.24 + 0.38 * ((seed >>> 17) % 6);
  const w = bays * r + ((bays - 1) * pier) / 2;
  const h =
    Math.round((elevation(i, j) + elevation(i + dx, j + dz)) * 0.5) + (entry ? 0 : apse ? 1 : (seed >>> 24) % 4);
  const spring = entry ? 2.94 : 2.52 + 0.54 * ((seed >>> 21) % (bays === 1 ? 4 : 7));
  return { dx, dz, end, w, pier, r, bays, spring, h, seed };
}
export function build(i, j, mason, mix) {
  const base = elevation(i, j);
  const home = i === 0 && j === 0;
  const hash = (x, z) => mix((Math.imul(x, 0x34af827d) + Math.imul(z, 0x667cb29b)) ^ 0xbab5ec91);
  let state = hash(i, j);
  const pick = (n) => mix((state += 0x9e3779b9)) % n;
  const flip = !home && pick(2) === 1;
  const a = flip ? mason.across : mason.along,
    b = flip ? mason.along : mason.across;
  const crypt = !home && !pick(5),
    round = home || pick(3) !== 0;
  const galleries = home ? 2 : crypt ? 0 : pick(3);
  const tiered = galleries === 2 && !home && hash(i + 23, j - 35) & 1;
  const tower = galleries === 1 && hash(i - 22, j) & 1;
  const rise = home ? 5.4 : 3.6 + 0.45 * pick(6);
  // Reserve at least six metres of run up to an elevated watershed.
  const X = home ? 16 : galleries ? 13 + pick(5) : 9 + pick(11);
  const Z = home ? 18 : galleries ? 14 + pick(6) : 10 + pick(10);
  const roof = home ? 0 : pick(4),
    dome = roof === 1 && !crypt;
  const height = home ? 18 : crypt ? 6 + pick(4) : tower ? 19 + pick(4) : dome ? 12 + pick(6) : 11 + pick(13);
  const wet = home || pick(5) !== 0;
  const bottom = wet ? -1.26 : 0,
    water = wet ? (home ? -0.39 : -0.26 - 0.18 * pick(4)) : -8;
  const ledge = home ? 3 : 2 + pick(5) * 0.5;
  // Never put two similar flat bridges back-to-back. A displaced span
  // becomes a hypostyle hall with a lower ceiling and long vaulted bays.
  const colonnade = galleries === 2 && !tiered && (i + j) & 1;
  const levels = colonnade ? 0 : galleries;
  const H = colonnade ? height * 0.65 : height;
  const cuts = [],
    pools = [];
  const halfX = flip ? Z : X,
    halfZ = flip ? X : Z;
  a.fill(-X, X, bottom, H + 1, -Z, Z, 1);
  a.fill(-X, X, H + 1, 34, -Z, Z, -1);
  a.box(-X - 0.06, X + 0.06, -2, bottom, -Z - 0.06, Z + 0.06, 't');
  function pool(x, X, z, Z, level) {
    pools.push(flip ? { x: z, X: Z, z: x, Z: X, level } : { x, X, z, Z, level });
  }
  if (wet) {
    const width = X - ledge,
      length = Z - ledge;
    if (!levels && X > 11 && hash(i - 6, j + 1) % 3 === 0) {
      const split = (pick(5) - 2) * 1.2;
      a.box(split - 0.81, split + 0.81, bottom, 0, -length, length);
      pool(-width, split - 0.81, -length, length, -0.18);
      pool(split + 0.81, width, -length, length, -0.94);
    } else pool(-width, width, -length, length, water);
    // Amphitheatre steps form continuous routes back out of the water.
    for (const side of [-1, 1]) {
      a.box(side * X, side * (X - ledge), bottom, 0, -Z, Z, 'lrt');
      a.box(-X + ledge, X - ledge, bottom, 0, side * Z, side * (Z - ledge), 'tfn');
      b.stair(side * (Z - ledge - 2.8), side * (Z - ledge), -X + ledge, X - ledge, bottom, 0, bottom);
    }
    if (!galleries && pick(2)) {
      const axis = pick(2) ? a : b,
        span = axis === a ? X : Z,
        width = 1 + pick(4) * 0.45;
      axis.box(-span + ledge, span - ledge, bottom, -0.04, -width, width, 'tfn');
    }
  }

  // A corner stair court can join adjacent returns. It has its own level,
  // span and sky opening. Both approaches are derived from the same pair.
  const courts = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const seed = hash(i * 4 + sx, j * 4 + sz);
      if (home ? sx !== 1 || sz !== -1 : seed % 5 > 1) continue;
      const low = Math.max(X + 1, Z + 1, 18 + ((seed >>> 4) % 5)),
        high = 31;
      const C = (low + high) / 2,
        r = (high - low) / 2;
      const y = 1.44 + 0.36 * ((seed >>> 9) % 5),
        top = y + 7 + ((seed >>> 14) % 11);
      courts.push({ sx, sz, low, high, y, top, C });
      const x = sx * C,
        z = sz * C;
      a.fill(x - r, x + r, y, top + 1.5, z - r, z + r, 1);
      a.fill(x - r, x + r, top + 1.5, 34, z - r, z + r, -1);
      if (home || seed & 8) {
        const edge = r - 1.45;
        a.box(x - r, x + r, -1, y - 0.72, z - r, z + r, 't');
        for (const sign of [-1, 1]) {
          a.box(x + sign * edge, x + sign * r, y - 0.72, y, z - r, z + r, 'tlr');
          a.box(x - edge, x + edge, y - 0.72, y, z + sign * edge, z + sign * r, 'tfn');
          b.stair(z + sign * (edge - 1.2), z + sign * edge, x - edge, x + edge, y - 0.72, y, y - 0.72);
        }
        pool(x - edge, x + edge, z - edge, z + edge, y - 0.15);
        courts.at(-1).floor = y - 0.72;
      } else a.box(x - r, x + r, -1, y, z - r, z + r, 't');
      const o = r * (0.26 + 0.1 * ((seed >>> 20) % 5));
      a.box(x - r - 0.08, x - o, top, top + 1, z - r - 0.08, z + r + 0.08, 'br');
      a.box(x + o, x + r + 0.08, top, top + 1, z - r - 0.08, z + r + 0.08, 'bl');
      a.box(x - o, x + o, top, top + 1, z - r - 0.08, z - o, 'bn');
      a.box(x - o, x + o, top, top + 1, z + o, z + r + 0.08, 'bf');
      const footing = courts.at(-1).floor ?? y;
      if (seed & 1) {
        for (let k = 0; k < 8; k++) {
          const angle = (Math.PI * (k + 0.5)) / 4;
          const px = x + Math.cos(angle) * r * 0.71,
            pz = z + Math.sin(angle) * r * 0.71;
          a.column(px, pz, 0.37, footing, top, true);
          a.box(px - 0.49, px + 0.49, top - 0.4, top, pz - 0.49, pz + 0.49);
        }
      } else {
        for (const dir of [-1, 1])
          arcade(a, x - r + 0.5, x + r - 0.5, z + dir * (r - 2.4), 1, footing, top, 3, 0.86, true);
      }
    }

  // Nave, transverse stair court and adjoining nave share a single sightline.
  // The number of openings, sill, width and height persist over the watershed;
  // roof, cadence of ribs, landings and side flights need not be symmetric.
  function passage(f, cross, side, span, limit, raised) {
    const dx = f === mason.across ? side : 0,
      dz = dx ? 0 : side;
    const cut = section(i, j, dx, dz, hash);
    const { end, w, pier, r, bays, spring, seed } = cut;
    const first = home && dz === 1;
    const y = raised ? rise : 0;
    const courtAt = (sign) =>
      courts.find((c) => (f === a ? c.sx === sign && c.sz === side : c.sz === sign && c.sx === side));
    // At some crossings the stair fans out into the nave. A whole bay at
    // a time, independently on each bank, never covering a sideways flight.
    // The narrower watershed is still the exact section of the next hall.
    const bay = 2 * r + pier;
    function wings(sign) {
      if (home || raised || courtAt(sign)) return 0;
      const room = span - (f === a && levels ? 4.25 : 1.5) - w - sign * end;
      const count = Math.max(0, Math.floor(room / bay));
      return (hash(i * 7 + dx * 3 + sign, j * 11 + dz * 3 + sign) >>> 4) % (count + 1);
    }
    const left = wings(-1),
      right = wings(1);
    const l = end - w - left * bay,
      h = end + w + right * bay;
    const sill = cut.h - base,
      turn = 26,
      outer = 29;
    const height = spring + r + 0.54;
    const top = Math.max(y + height, sill + height);
    Object.assign(cut, { limit, y, sill, height });
    cuts.push(cut);
    mason.mark(cut);
    const inner = side > 0 ? 'f' : 'n',
      back = side > 0 ? 'n' : 'f';
    function block(x, X, y0, y1, z, Z, faces) {
      f.box(x, X, y0, y1, side * z, side * Z, faces);
    }
    function space(x, X, z, Z, floor, ceiling, value = 1) {
      f.fill(x, X, floor, ceiling, side > 0 ? z : -Z, side > 0 ? Z : -z, value);
    }
    function screen(at, depth, floor, ceiling, inset, high, narrow = false) {
      const springY = Math.min(floor + high, ceiling - r - 0.3);
      const s = Math.max(floor + 2.18, springY);
      const start = narrow ? end - w : l,
        stop = narrow ? end + w : h;
      const n = narrow ? bays : bays + left + right;
      for (let k = 0; k < n; k++) {
        const c = start + r + k * bay;
        const radius = r - inset;
        if (k || inset) block(k ? c - r - pier - inset : start, c - radius, floor, ceiling, at, at + depth, 'lrfn');
        f.arch(c, radius, s, ceiling, side * at, side * (at + depth), true, Math.min(radius, ceiling - s - 0.16));
      }
      if (inset) block(stop - inset, stop, floor, ceiling, at, at + depth, 'lrfn');
    }
    const low = Math.min(y, sill);
    space(l, h, limit, outer, low, top);
    space(end - w, end + w, outer, 32, sill, sill + height);
    const crown = Math.max(H + 0.42, y + 3.8);
    block(-span - 0.08, l, -2, crown, limit, limit + 0.88, inner + 'r' + back);
    block(h, span + 0.08, -2, crown, limit, limit + 0.88, inner + 'l' + back);
    block(l, h, -2, y, limit, limit + 0.88, inner + 't');
    screen(limit, 0.88, y, crown, 0, spring);
    if (top > crown) block(l, h, crown, top, limit + 0.75, limit + 0.88, back);
    const start = limit + 0.88;
    if (y === sill) block(l, h, low - 1, y, start, turn, 't');
    else {
      // Alternate short and long landings without altering the stair pitch.
      const run = Math.min(turn - start, Math.abs(sill - y) * (1.84 + 0.24 * pick(4)));
      const from = start + (turn - start - run) * (pick(5) / 4),
        to = from + run;
      block(l, h, low - 1, y, start, from, 't');
      block(l, h, low - 1, sill, to, turn, 't');
      cross.stair(side * (y < sill ? from : to), side * (y < sill ? to : from), l, h, low, Math.max(y, sill), low - 1);
    }
    block(l - 0.6, l, low - 1, top, start, turn, 'r');
    block(h, h + 0.6, low - 1, top, start, turn, 'l');
    const pitch = first ? 3.1 : 2.8 + 0.63 * pick(5);
    const count = Math.floor((turn - start) / (left + right ? 6.5 : pitch));
    const barrel = !left && !right && bays === 1 && (first || seed & 8);
    for (let t = 1; t <= count; t++) {
      const at = start + ((turn - start) * t) / (count + 1);
      screen(at, 0.48, low, top, first ? 0.21 : 0.12, Math.max(y, sill) - low + spring - 0.6);
    }
    if (barrel) f.arch(end, r, top - r - 0.34, top, side * start, side * turn, true);
    else block(l, h, top - 0.38, top, start, turn, 'b');
    block(l, h, sill - 1, sill, turn, outer, 't');
    block(end - w, end + w, sill - 1, sill, outer, 32, 't');
    // Distant pools and stairs remain visible between the transverse piers.
    for (const sign of [-1, 1]) {
      const start = sign > 0 ? h : l;
      const court = courtAt(sign);
      if (!court) {
        block(start, start + sign * 0.5, sill, top, turn, outer, sign > 0 ? 'l' : 'r');
        block(start, end + sign * w, sill, top, outer, outer + 0.5, inner);
        continue;
      }
      const { low, high, y, top: roof } = court;
      const stop = sign * low,
        landing = stop - sign * 0.66;
      const mid = (side * (turn + outer)) / 2;
      const soffit = Math.max(y, sill) + 4.5;
      const bottom = Math.min(y, sill) - 1;
      space(Math.min(start, stop), Math.max(start, stop), turn, outer, bottom, soffit);
      block(start, stop, bottom, soffit, turn - 0.5, turn, back);
      block(start, stop, bottom, soffit, outer, outer + 0.5, inner);
      block(start, stop, soffit, soffit + 0.5, turn, outer, 'b');
      if (sill < y) f.stair(start, landing, side * turn, side * outer, sill, y, bottom);
      else if (sill > y) f.stair(landing, start, side * turn, side * outer, y, sill, bottom);
      else block(start, landing, bottom, y, turn, outer, 't');
      block(landing, stop, bottom, y, turn, outer, 't');
      cross.arch(mid, 1.5, sill + 2.45, Math.max(soffit, top), start, start + sign * 0.38);
      cross.arch(mid, 1.5, y + 2.45, roof + 0.3, landing, stop);
      block(landing, stop, y, roof + 0.3, low, turn, sign > 0 ? 'r' : 'l');
      block(landing, stop, y, roof + 0.3, outer, high, sign > 0 ? 'r' : 'l');
      block(stop, sign * high, y, roof + 0.3, high, high + 0.5, inner);
      f.cap(start, stop, soffit + 0.5, side * (turn - 0.75), side * (outer + 0.75));
    }
    const light = !first && ((seed >>> 9) % 3 || bays > 1 || left + right);
    const slit = light ? (h - l) * 0.5 * (0.22 + (seed % 7) * 0.1) : 0;
    const well = (l + h) * 0.5 + ((h - l) * 0.5 - slit) * (((seed >>> 8) % 5) - 2) * 0.37;
    block(l, well - slit, top - 0.44, top + 0.4, turn, outer, 'brfn');
    block(well + slit, h, top - 0.44, top + 0.4, turn, outer, 'blfn');
    block(l, h, top - 0.38, top + 0.4, turn - 0.25, turn, back);
    block(end - w, end + w, sill + height - 0.35, top + 0.4, outer, outer + 0.25, inner);
    if (slit) space(well - slit, well + slit, turn, outer, top, 36, -1);
    screen(outer, 0.65, sill, sill + height, 0.08, spring, true);
    block(end - w - 0.5, end - w, sill, sill + height, outer, 32, 'r');
    block(end + w, end + w + 0.5, sill, sill + height, outer, 32, 'l');
    block(end - w, end + w, sill + height - 0.32, sill + height, outer, 32, 'b');
    const cover = (a, b, c, d) => f.cap(a, b, top + 0.4, side * c, side * d);
    cover(l - 5, h + 5, limit, turn);
    cover(l - 5, well - slit, turn, outer);
    cover(well + slit, h + 5, turn, outer);
    f.cap(end - w - 5, end + w + 5, sill + height, side * outer, side * 32);
    mason.mark(null);
  }
  for (const sign of [-1, 1]) {
    passage(a, b, sign, X, Z, false);
    passage(b, a, sign, Z, X, levels > (sign > 0 ? 0 : 1));
  }
  function arcade(f, start, stop, at, width, base, top, bays, pier, cylinders = false) {
    const bay = (stop - start) / bays,
      r = (bay - pier) / 2;
    const s = Math.max(base + 2.12, top - r - 0.45);
    for (let k = 0; k <= bays; k++) {
      const p = start + bay * k;
      if (cylinders) {
        f.column(p, at, pier * 0.48, base, s, true);
        f.box(p - pier * 0.56, p + pier * 0.56, s - 0.22, s, at - width * 0.59, at + width * 0.59);
      } else f.box(p - pier / 2, p + pier / 2, base, s, at - width / 2, at + width / 2, 'lrfn');
      f.box(p - pier / 2, p + pier / 2, s, top, at - width / 2, at + width / 2, 'fn');
      if (k < bays) f.arch(p + bay / 2, r, s, top, at - width / 2, at + width / 2, true, Math.min(r, top - s - 0.15));
    }
  }
  const G = home ? 3.5 : 3 + pick(3) * 0.5,
    end = X - G,
    span = Z - ledge - 3;
  const bridge = home ? -5.8 : (pick(5) - 2) * 1.45;
  const walkway = home ? 1.65 : 1.15 + pick(3) * 0.35;

  // A transverse upper walk can cross two lower aisles. Keep a clear
  // landing at each crossing, so every elevated route rejoins the network.
  const offset = home ? 1 : hash(i + 91, j + 84) % 2 ? 1 : -1;
  if (levels) {
    for (const side of [1, -1].slice(0, levels)) {
      // The galleries stand on massive lower walls with deep blind arcades.
      const x = side * end;
      a.box(x, side * X, rise - 0.65, rise, -Z, Z, 'lrbt');
      arcade(b, -Z + 0.5, Z - 0.5, side * (end + 0.6), 1.1, bottom, rise - 0.65, Math.floor(Z / 2.35), 0.93);
      const p = home ? (side > 0 ? 6.5 : -11) : side * span * offset;
      const radius = home ? 1.65 : 1.1 + pick(3) * 0.25;
      const run = (rise - bottom) * (home ? 1.84 : 1.72 + 0.18 * pick(3));
      const begin = x - side * run;
      a.stair(begin, x, p - radius, p + radius, bottom, rise, bottom);
      if (pick(2)) {
        for (const s of [-1, 1]) {
          const at = p + s * radius;
          a.parapet(begin, x, at, at + s * 0.28, bottom + 0.72, rise + 0.72, bottom);
        }
      }
      const cuts = [
        [-Z, -Z],
        [p - radius - 0.35, p + radius + 0.35],
        [Z, Z],
      ];
      if (levels === 2 && !tiered) cuts.push([bridge - walkway, bridge + walkway]);
      if (tiered) cuts.push([-1.85, 1.85]);
      if (tower) cuts.push([-p - 1.55, -p + 1.55]);
      cuts.sort((a, b) => a[0] - b[0]);
      for (let k = 1; k < cuts.length; k++) {
        const l = cuts[k - 1][1],
          h = cuts[k][0];
        if (h > l) a.box(x, x + 0.34 * side, rise, rise + 0.84, l, h);
      }
      // Tall side loggias, one clear arch at both landings.
      const n = Math.max(4, Math.floor((2 * Z) / 5.4));
      const edge = side * (end + 1.13);
      const top = home ? 13.8 : Math.min(H - 0.6, rise + 4.8 + pick(6));
      const bays = [-Z + 0.42];
      for (let k = 1; k < n; k++) {
        const z = -Z + (2 * Z * k) / n;
        if (!cuts.some(([l, h]) => z > l - 0.6 && z < h + 0.6)) bays.push(z);
      }
      bays.push(Z - 0.42);
      for (const z of bays) b.column(z, edge, 0.43, rise, top - 1, round);
      for (let k = 1; k < bays.length; k++) {
        const l = bays[k - 1],
          h = bays[k],
          r = (h - l - 0.84) / 2,
          s = Math.max(rise + 2.2, top - r - 0.55);
        b.box(l - 0.42, l + 0.42, s, top, edge - 0.42, edge + 0.42, 'fn');
        b.box(h - 0.42, h + 0.42, s, top, edge - 0.42, edge + 0.42, 'fn');
        b.arch((l + h) / 2, r, s, top, edge - 0.42, edge + 0.42, true, Math.min(r, top - s - 0.28));
      }
      a.box(edge - 0.52, edge + 0.52, top, top + 0.32, -Z, Z);
    }
    if (tiered) {
      const crest = rise + Math.min(3, (end - 3.4) * 0.45);
      a.box(-3, 3, crest - 0.7, crest, -2.15, 2.15);
      for (const side of [-1, 1]) {
        const l = side * end,
          r = side * 3;
        a.stair(l, r, -1.85, 1.85, rise, crest, rise - 0.68, 'lrbtfn', crest - 0.68);
        b.arch(0, 1.56, crest - 2.7, crest - 0.65, r - side * 0.77, r + side * 0.77);
        for (const direction of [-1, 1]) {
          a.parapet(l, r, direction * 1.52, direction * 1.87, rise + 0.72, crest + 0.72, rise - 0.26, crest - 0.26);
          a.box(r - 0.77, r + 0.77, bottom, crest - 0.67, direction * 1.56, direction * 2.14);
          a.box(-3, 3, crest, crest + 0.72, direction * 1.83, direction * 2.15);
        }
      }
    } else if (tower) {
      // A second flight turns onto an elevated, vaulted viewing platform.
      const z = -span * offset,
        height = rise + 4.5;
      const stop = end - 8.7;
      a.stair(end, stop, z - 1.5, z + 1.5, rise, height, bottom);
      a.box(stop - 5, stop, height - 0.62, height, z - 2.2, z + 2.2);
      for (const sign of [-1, 1]) {
        for (const x of [stop - 4.55, stop - 0.45]) a.column(x, z + sign * 1.74, 0.45, bottom, height - 0.62);
        a.box(stop - 5, stop, height, height + 0.77, z + sign * 1.93, z + sign * 2.2);
      }
      a.box(stop - 5, stop - 4.7, height, height + 0.77, z - 1.93, z + 1.93);
    } else if (levels === 2) {
      a.box(-end, end, rise - 0.55, rise, bridge - walkway, bridge + walkway, 'tbfn');
      arcade(a, -end + 0.53, end - 0.53, bridge, walkway * 2, bottom, rise - 0.55, home ? 3 : 4, 0.99);
      for (const s of [-1, 1]) a.box(-end, end, rise, rise + 0.74, bridge + s * walkway, bridge + s * (walkway - 0.34));
    }
  }
  if (!levels || home) {
    // Hypostyle halls, single naves and the colonnades of the first court.
    const rows = colonnade
      ? [-X * 0.64, 0, X * 0.64]
      : home
        ? [-8, 8]
        : dome
          ? []
          : crypt
            ? [-0.63 * X, -0.21 * X, 0.21 * X, 0.63 * X]
            : pick(4)
              ? [-X * 0.55, X * 0.55]
              : [];
    for (const x of rows) {
      if (home) {
        for (const z of [-13.8, -1, 12.4]) {
          if (x < 0 && z < -9) continue;
          a.column(x, z, 0.91, bottom, H - 0.5, true);
          a.box(x - 1.06, x + 1.06, H - 1, H - 0.5, z - 1.06, z + 1.06);
        }
      } else {
        const n = Math.max(3, Math.floor((Z - 2) / 2.6));
        arcade(b, -Z + 2.7, Z - 2.7, x, 1.24, bottom, H - 0.55, n, 1.2, round);
      }
    }
  }

  if (!home && !crypt && (!levels || levels === 1)) {
    // Narrow side chapels and lateral arches in the dry aisle. The end
    // gaps pass behind the last pier, admitting light along the wall.
    const at = Z - 1.58;
    const short = X > 13 ? 5 : 3;
    if (levels || dome || pick(2)) {
      const stop = levels ? end - 1 : X - 2;
      const high = Math.min(H - 0.62, 8 + pick(7));
      arcade(a, -X + 2, stop, at, 1.06, 0, high, short, 1.05, round);
      a.box(-X + 1.37, stop + 0.63, high, high + 0.34, at - 0.65, at + 0.65);
    }
    if (levels && !tower) {
      const length = Z - 3.4;
      arcade(b, -length, length, -X + 2.6, 1.05, bottom, H - 0.5, Math.ceil(length / 3), 1.06, round);
    }
  }
  if (home) {
    // Screen of tall arches across the apse, silhouetted against a high slit.
    arcade(a, -11.9, 11.9, -15.7, 1.28, 0, H - 0.5, 5, 1.15, true);
  }

  if (wet && !levels && X >= 12 && Z >= 13 && hash(i - 1, j + 11) & 1) {
    // Broad islands descend in concentric treads to the bottom. In a few
    // courts only the uppermost courses emerge from the water.
    const count = 5 + pick(5),
      x = (pick(5) - 2) * 0.95,
      z = (pick(5) - 2) * 1.35;
    const sx = 1.8 + pick(4) * 0.48,
      sz = 1.2 + pick(4) * 0.65;
    for (let k = count - 1; k >= 0; k--) {
      const w = sx + k * 0.38,
        d = sz + k * 0.38;
      a.box(x - w, x + w, bottom, bottom + (count - k) * 0.17, z - d, z + d, 'tlrfn');
    }
  }

  // Perforated roofs. Every beam has depth, so the same geometry masks the
  // direct solar projection and the diffuse sky integral.
  if (colonnade || (!home && !levels && !dome && !crypt && roof === 3)) {
    // Parallel barrel vaults interrupted by open transverse cuts. The ribs
    // spring directly from the perimeter, leaving the aisles clear below.
    const count = 2 + pick(4),
      bay = (2 * Z) / count,
      vault = Math.min(H * 0.34, X * 0.64);
    const start = H - vault,
      slit = 0.5 + 0.25 * pick(5);
    for (let k = 0; k < count; k++) {
      const front = -Z + k * bay,
        back = front + bay - (k + 1 === count ? 0 : slit);
      // Embed the end courses in the terminal walls. Coplanar spandrels
      // would compete with the wall and show sunlit edges from outside.
      const from = k === 0 ? -Z - 0.12 : front;
      const to = k + 1 === count ? Z + 0.12 : back;
      a.arch(0, X, start, H + 0.5, from, to, true, vault);
      a.cap(-X - 0.12, X + 0.12, H + 0.5, from, to);
      // The air above the barrel belongs to the sky, not the nave. Skip
      // outside probes when reconstructing light at the crown of the arch.
      a.fill(-X, X, H + 0.5, H + 1, from, to, -1);
      for (const side of [-1, 1]) {
        // At the east and west entrances the load is taken by the jambs.
        const z = back - 0.44,
          gate = cuts.find((c) => (flip ? c.dz : c.dx) === side);
        if (Math.abs(z - gate.end) > gate.w + 0.8)
          a.box(side * X, side * (X - 0.68), bottom, start + 0.82, z - 0.39, z + 0.39);
      }
    }
  } else if (dome) {
    const radius = Math.min(12, X - 1, Z - 1);
    a.fill(-radius, radius, H, H + radius + 1, -radius, radius, 1);
    a.dome(H, radius, 2 + pick(4));
    a.box(-X, -radius, H - 0.3, H + 0.7, -Z, Z, 'br');
    a.box(radius, X, H - 0.3, H + 0.7, -Z, Z, 'bl');
    a.box(-radius, radius, H - 0.3, H + 0.7, -Z, -radius, 'bn');
    a.box(-radius, radius, H - 0.3, H + 0.7, radius, Z, 'bf');
  } else if (roof === 2 || crypt) {
    const nx = 2 + pick(4),
      nz = 3 + pick(5),
      size = crypt ? 0.66 : 1.35;
    for (let k = 0; k <= nx; k++) {
      const p = -X + (k * 2 * X) / nx;
      const w = Math.max(0.28, X / nx - size);
      a.box(Math.max(-X - 0.05, p - w), Math.min(X + 0.05, p + w), H - 0.65, H + 0.35, -Z, Z, 'lrb');
    }
    for (let k = 0; k <= nz; k++) {
      const p = -Z + (k * 2 * Z) / nz,
        w = Math.max(0.4, Z / nz - size);
      a.box(-X, X, H - 0.55, H + 0.35, Math.max(-Z - 0.05, p - w), Math.min(Z + 0.05, p + w), 'fnb');
    }
  } else {
    const rx = home ? 7.3 : X * (0.2 + 0.1 * pick(6)),
      rz = home ? 10 : Z * (0.25 + 0.1 * pick(6));
    const ox = home ? 1.55 : (X - rx) * 0.28 * (pick(5) - 2),
      oz = home ? -1.7 : (Z - rz) * 0.25 * (pick(5) - 2);
    a.box(-X - 0.08, ox - rx, H - 0.5, H + 0.5, -Z - 0.08, Z + 0.08, 'br');
    a.box(ox + rx, X + 0.08, H - 0.5, H + 0.5, -Z - 0.08, Z + 0.08, 'bl');
    if (home) a.box(ox - rx, ox + rx, H - 0.5, H + 0.5, -Z + 1.4, oz - rz, 'bfn');
    else a.box(ox - rx, ox + rx, H - 0.5, H + 0.5, -Z, oz - rz, 'bn');
    a.box(ox - rx, ox + rx, H - 0.5, H + 0.5, oz + rz, Z + 0.08, 'bf');
    if (roof === 3)
      for (let z = oz - rz + 2; z < oz + rz; z += 3) a.box(ox - rx, ox + rx, H - 0.52, H + 0.4, z, z + 0.65);
    if (tower && !dome) {
      for (const x of [-X + 1.5, X - 1.5]) a.box(x - 0.24, x + 0.24, H - 1.38, H - 0.45, -Z, Z);
    }
  }
  return { i, j, base, halfX, halfZ, pools, cuts, courts, solids: mason.solids, flip };
}
