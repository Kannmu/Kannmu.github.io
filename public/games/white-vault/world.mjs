// The four boundary cuts are functions of the shared edge only. Everything
// behind a cut, including the axis of the nave, belongs to the local seed.
export function build(i, j, mason, mix) {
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
  const X = home ? 16 : galleries ? 13 + pick(5) : 9 + pick(14);
  const Z = home ? 18 : galleries ? 14 + pick(9) : 10 + pick(13);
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
  const cuts = [];
  // One long sight line may meet a folded approach on the far side.
  // Edge parity guarantees that two opposing passages cannot both be straight.
  const longApproach = (state >>> 28) & 3;
  const halfX = flip ? Z : X,
    halfZ = flip ? X : Z;
  a.fill(-X, X, bottom, H + 1, -Z, Z, 1);
  a.fill(-X, X, H + 1, 34, -Z, Z, -1);
  a.box(-X - 0.06, X + 0.06, -2, bottom, -Z - 0.06, Z + 0.06, 't');
  if (wet) {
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
      if (home ? sx !== 1 || sz !== -1 : seed % 5 > 0) continue;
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
      a.box(x - r, x + r, -1, y, z - r, z + r, 't');
      const o = r * (0.26 + 0.1 * ((seed >>> 20) % 5));
      a.box(x - r - 0.08, x - o, top, top + 1, z - r - 0.08, z + r + 0.08, 'br');
      a.box(x + o, x + r + 0.08, top, top + 1, z - r - 0.08, z + r + 0.08, 'bl');
      a.box(x - o, x + o, top, top + 1, z - r - 0.08, z - o, 'bn');
      a.box(x - o, x + o, top, top + 1, z + o, z + r + 0.08, 'bf');
      if (seed & 1) {
        for (let k = 0; k < 8; k++) {
          const angle = (Math.PI * (k + 0.5)) / 4;
          const px = x + Math.cos(angle) * r * 0.71,
            pz = z + Math.sin(angle) * r * 0.71;
          a.column(px, pz, 0.37, y, top, true);
          a.box(px - 0.49, px + 0.49, top - 0.4, top, pz - 0.49, pz + 0.49);
        }
      } else {
        for (const dir of [-1, 1]) arcade(a, x - r + 0.5, x + r - 0.5, z + dir * (r - 2.4), 1, y, top, 3, 0.86, true);
      }
    }

  // A displaced landing hides the next nave. The two halves can meet even
  // when one is at the foot of a stair and the other leads to a high gallery.
  function passage(f, cross, side, span, limit, raised) {
    const eastWest = f === mason.across;
    const dx = eastWest ? side : 0,
      dz = eastWest ? 0 : side;
    const edge = hash(2 * i + dx, 2 * j + dz);
    const end = (edge & 1 ? 1 : -1) * (5 + ((edge >>> 1) % 4));
    const first = home && f === a && side > 0;
    const offsetDoor = home && f === a ? 0 : -Math.sign(end) * (2 + pick(Math.max(1, Math.floor(span * 0.55) - 2)));
    const r = first ? 2.07 : 1.15 + 0.25 * pick(6),
      w = 1.25 + ((edge >>> 10) % 4) * 0.25;
    const y = raised ? rise : 0,
      spring = y + (first ? 2.94 : 2.35 + pick(6) * 0.32);
    const top = Math.max(spring + r + 0.5, 5.5);
    const axial =
      !home &&
      longApproach === (eastWest ? 2 : 0) + (side < 0 ? 1 : 0) &&
      (edge >>> 31 ? -1 : 1) === side &&
      Math.abs(end) + r < span - 4;
    const door = axial ? end : offsetDoor;
    const junction = home || courts.some((c) => (f === a ? c.sz : c.sx) === side);
    const turn = junction ? 26 : 25 + ((edge >>> 7) % 3);
    const outer = junction ? 29 : Math.min(30, turn + 2.3 + ((edge >>> 23) % 4) * 0.65);
    const l = Math.min(door - r, end - w) - 0.6,
      h = Math.max(door + r, end + w) + 0.6;
    const cut = { dx, dz, end, w, door, r, limit, y, axial };
    cuts.push(cut);
    mason.mark(cut);
    function space(x, X, z, Z, floor, ceiling) {
      f.fill(x, X, floor, ceiling, side > 0 ? z : -Z, side > 0 ? Z : -z, 1);
    }
    space(door - r, door + r, limit, turn, 0, top);
    space(l, h, turn, outer, 0, 5.5);
    space(end - w, end + w, outer, 32, 0, 4.5);
    function block(x, X, y0, y1, z, Z, faces) {
      f.box(x, X, y0, y1, side * z, side * Z, faces);
    }
    const inner = side > 0 ? 'f' : 'n',
      back = side > 0 ? 'n' : 'f';
    block(-span - 0.08, door - r, -2, H + 0.3, limit, limit + 0.8, inner + 'r' + back);
    block(door + r, span + 0.08, -2, H + 0.3, limit, limit + 0.8, inner + 'l' + back);
    if (raised) block(door - r, door + r, -2, y, limit, limit + 0.8, inner + 't');
    f.arch(door, r, spring, H, side * limit, side * (limit + 0.8), true, Math.min(H - spring - 0.25, r));
    block(door - r - 0.5, door - r, -2, top, limit + 0.8, turn, 'r');
    block(door + r, door + r + 0.5, -2, top, limit + 0.8, turn, 'l');
    if (raised) {
      cross.stair(side * turn, side * (limit + 0.8), door - r, door + r, 0, y, -1);
    } else block(door - r, door + r, -1, 0, limit, turn, 't');
    const barrel = first || pick(2);
    if (barrel) f.arch(door, r, spring + 0.3, top, side * (limit + 0.8), side * turn, false);
    else block(door - r, door + r, top - 0.5, top, limit + 0.8, turn, 'b');
    const bay = first ? 3.5 : [2.75, 3.25, 4, 5.5][(edge >>> 13) & 3];
    const count = Math.floor((turn - limit - 1) / bay);
    for (let t = 1; t <= count; t++) {
      const p = limit + 0.5 + ((turn - limit - 1) * t) / (count + 1),
        base = raised ? (rise * (turn - p)) / (turn - limit - 0.8) : 0;
      const s = base + (first ? 2.26 : 2.3),
        inset = 0.21;
      for (const sign of [-1, 1]) block(door + sign * r, door + sign * (r - inset), 0, s, p, p + 0.42, 'flrn');
      f.arch(door, r - inset, s, top, side * p, side * (p + 0.42));
    }
    // The return has a small well of its own. Keep it away from the ideal
    // edge so both bake domains meet in the shade.
    block(l, h, -1, 0, turn, outer, 't');
    for (const sign of [-1, 1]) {
      const start = sign > 0 ? h : l;
      const court = courts.find((c) => (f === a ? c.sx === sign && c.sz === side : c.sz === sign && c.sx === side));
      if (!court) {
        block(start, start + sign * 0.5, 0, 5.5, turn, outer, sign > 0 ? 'l' : 'r');
        continue;
      }
      const { low, high, y, top } = court;
      const stop = sign * low,
        mid = (side * (turn + outer)) / 2,
        soffit = y + 4.4;
      space(Math.min(start, stop), Math.max(start, stop), turn, outer, 0, soffit);
      block(start, stop, 0, soffit, turn - 0.5, turn, back);
      block(start, stop, 0, soffit, outer, outer + 0.5, inner);
      block(start, stop, soffit, soffit + 0.5, turn, outer, 'b');
      const landing = stop - sign * 0.65;
      f.stair(start, landing, side * turn, side * outer, 0, y, -1);
      block(landing, stop, -1, y, turn, outer, 't');
      cross.arch(mid, 1.5, 2.4, soffit, start, start + sign * 0.36);
      cross.arch(mid, 1.5, y + 2.45, top, landing, stop);
      block(landing, stop, y, top, low, turn, sign > 0 ? 'r' : 'l');
      block(landing, stop, y, top, outer, high, sign > 0 ? 'r' : 'l');
      block(stop, sign * high, y, top + 0.3, high, high + 0.5, inner);
      f.cap(start, stop, soffit + 0.5, side * (turn - 0.75), side * (outer + 0.75));
    }
    block(l, door - r, 0, top, turn - 0.5, turn, back);
    block(door + r, h, 0, top, turn - 0.5, turn, back);
    const low = raised ? 2.5 : Math.min(3.1, spring);
    f.arch(door, r, low, top, side * (turn - 0.38), side * turn, true, Math.min(r, 5.35 - low));
    block(l, end - w, 0, 5.5, outer, outer + 0.5, inner);
    block(end + w, h, 0, 5.5, outer, outer + 0.5, inner);
    f.arch(end, w, 2.4, 5.5, side * outer, side * (outer + 0.5));
    const well = first ? end + Math.sign(end) * (w - 0.1) : door + (end - door) * (0.3 + 0.1 * ((edge >>> 19) % 5));
    const slit = first ? 0.65 : [0.32, 0.55, 0.8, 1.06, 1.58][(edge >>> 14) % 5];
    // The sun sees a continuous stone jacket over the full bend and joint.
    // Its only opening coincides exactly with the light well.
    if (!first && edge & 4) {
      const mid = (side * (turn + outer)) / 2;
      for (const x of [well - slit - 0.31, well + slit + 0.31]) {
        if (x < l + 0.4 || x > h - 0.4) continue;
        const t = 2.32 + 0.28 * ((edge >>> 8) % 4);
        const jamb = (outer - turn) / 2 - 0.18;
        for (const dz of [-jamb, jamb]) cross.column(mid + dz, x, 0.21, 0, t + 0.12, true);
        cross.arch(mid, jamb - 0.16, t, 5.05, x - 0.18, x + 0.18, true, Math.min(jamb - 0.16, 4.92 - t));
      }
    }
    const cover = (a, b, c, d) => f.cap(a, b, 5.8, side * c, side * d);
    cover(l - 3, h + 3, limit + 0.05, turn);
    cover(l - 3, well - slit, turn, outer);
    cover(well + slit, h + 3, turn, outer);
    cover(l - 3, h + 3, outer, 35);
    block(l, well - slit, 5, 5.8, turn, outer, 'br');
    block(well + slit, h, 5, 5.8, turn, outer, 'bl');
    space(well - slit, well + slit, turn, outer, 5, 6);
    f.fill(well - slit, well + slit, 6, 34, side > 0 ? turn : -outer, side > 0 ? outer : -turn, -1);
    block(end - w, end + w, -1, 0, outer, 32, 't');
    block(end - w - 0.5, end - w, 0, 4.5, outer, 32, 'r');
    block(end + w, end + w + 0.5, 0, 4.5, outer, 32, 'l');
    block(end - w, end + w, 4.5, 5, outer + 0.5, 32, 'b');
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
        const steps = Math.ceil((crest - rise) / 0.18);
        for (let t = 0; t < steps; t++) {
          const x = l + ((r - l) * t) / steps,
            X = l + ((r - l) * (t + 1)) / steps;
          const y = rise + ((crest - rise) * (t + 1)) / steps;
          a.box(x, X, y - 0.85, y, -1.85, 1.85);
          for (const direction of [-1, 1]) a.box(x, X, y, y + 0.72, direction * 1.52, direction * 1.85);
        }
        b.arch(0, 1.56, crest - 2.7, crest - 0.65, r - side * 0.77, r + side * 0.77);
        for (const direction of [-1, 1]) {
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
        if (Math.abs(z - gate.door) > gate.r + 0.8)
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
      a.box(p - w, p + w, H - 0.65, H + 0.35, -Z, Z, 'lrb');
    }
    for (let k = 0; k <= nz; k++) {
      const p = -Z + (k * 2 * Z) / nz,
        w = Math.max(0.4, Z / nz - size);
      a.box(-X, X, H - 0.55, H + 0.35, p - w, p + w, 'fnb');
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
  return { i, j, halfX, halfZ, water, cuts, courts, solids: mason.solids, flip };
}
