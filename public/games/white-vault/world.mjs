import { mixUint32 } from '../shared/world-hash.mjs';
import { field, BOX, COLUMN, ARCH_X, ARCH_Z, EYE, DOME, GROIN, POOL, SLOPE, PITCH } from './field.mjs';
import { createPortalGraph, validatePortalGraph } from './topology.mjs';
import { bakeRadiancePage } from './radiance.mjs';
import { buildDistancePage } from './implicit.mjs';

// A street line belongs to the whole city. Adjoining buildings need neither a
// shared edge profile nor a tile seam: a stair street runs from door to door.
const dice = (i, j, s, n) =>
  mixUint32((Math.imul(i, 73856093) + Math.imul(j, 19349663)) ^ Math.imul(s, 83492791)) % n;
const stride = 70;
const line = (i, k) => stride * i + dice(i, k, 31, 15) - 7;
const lift = 5.1;
export function court(i, j) {
  const pick = (s, n) => dice(i, j, s, n);
  const length = 15 + pick(3, 9);
  const nave = 6.5 + pick(5, 10) * 0.5,
    aisle = 4.8 + pick(6, 5) * 0.8;
  const level = (pick(7, 3) - 1) * 1.2;
  const bridge = pick(8, 5) < 2,
    west = bridge || !pick(9, 3),
    east = bridge || !pick(10, 3);
  // An odd number of arches leaves the centre of a crossing clear.
  const bays = 4 + 2 * pick(2, 3) + Number(bridge),
    bay = (2 * length) / bays;
  // The barrel beside the nave springs ABOVE both rows of openings.
  // Otherwise its solid haunch clips the crown seen from a high bridge.
  const loft = west || east || !!pick(15, 2);
  const pier = Math.min(0.88, bay * 0.123),
    opening = bay * 0.5 - pier * 0.92;
  const spring = loft ? 6.8 + pick(16, 3) * 0.65 : 6.5;
  const clearance = Math.max(spring + opening, (west || east ? lift : 0) + 2.8 + 2.15);
  const height = Math.max(12 + pick(11, 9), Math.ceil(clearance + aisle * 0.5 + 0.65)),
    roof = pick(12, 7);
  return {
    x: line(i, 1),
    z: line(j, 2),
    i,
    j,
    bays,
    length,
    bay,
    nave,
    width: nave + aisle,
    level,
    bridge,
    west,
    east,
    height,
    roof,
    pool: pick(13, 6),
    round: !!pick(14, 3),
    loft,
    pier,
    opening,
    spring: loft ? spring : height - aisle * 0.5 - 0.65 - opening,
    pick,
  };
}

// Change frame, not geometry: the same mason makes the longitudinal and
// transverse arches, flights, and landings. Small positive laps are in stone.
function frame(add, x, y, z, turn = false) {
  return (a, b, c, A, B, C, kind = BOX, ...args) =>
    turn
      ? add(
          x + c,
          y + b,
          z + a,
          x + C,
          y + B,
          z + A,
          kind === ARCH_Z ? ARCH_X : kind === ARCH_X ? ARCH_Z : kind,
          ...args,
        )
      : add(x + a, y + b, z + c, x + A, y + B, z + C, kind, ...args);
}
function coping(put, x, X, z, Z, bottom, from, to, turn = false) {
  const grade = (to - from) / (Z - z);
  put(x, bottom, z, X, Math.max(from, to), Z, SLOPE, turn ? grade : 0, turn ? 0 : grade);
}
function arch(put, x, spring, z, radius, crown, depth) {
  put(x - radius, spring, z - depth / 2, x + radius, crown, z + depth / 2, ARCH_Z, radius);
}
function shaft(put, x, z, r, bottom, top, round) {
  const pier = (w, y, h, cyl = false) => put(x - w, y, z - w, x + w, h, z + w, cyl ? COLUMN : BOX, w, 0, 0.024);
  pier(r + 0.14, bottom, bottom + 0.24);
  pier(r + 0.055, bottom + 0.22, bottom + 0.39, round);
  pier(r, bottom + 0.37, top - 0.29, round);
  pier(r + 0.075, top - 0.32, top - 0.14, round);
  pier(r + 0.17, top - 0.16, top + 0.025);
}

function basin(put, x, X, z, Z, level, steps, base = -2) {
  const bed = level - steps * 0.15;
  put(x, base, z, X, bed, Z);
  // Broad immersion stair at both ends. Side shelves let the walker leave the
  // pool at any point, even between the supports of a viaduct.
  for (let k = 1; k < steps; k++) {
    const h = level - k * 0.15,
      a = (k - 1) * 0.48,
      b = (k - 1) * 0.33;
    put(x, bed - 0.01, z + a, X, h, z + a + 0.48, BOX, 0, 0, 0.012);
    put(x, bed - 0.01, Z - a - 0.48, X, h, Z - a, BOX, 0, 0, 0.012);
    put(x + b, bed - 0.01, z, x + b + 0.33, h, Z);
    put(X - b - 0.33, bed - 0.01, z, X - b, h, Z);
  }
  put(x, bed, z, X, level - 0.08, Z, POOL);
}
// A second, elevated bath is approached from all four sides. The water
// volumes never touch: each rests inside its own stepped stone shell.
function terrace(put, p, z, Z) {
  for (let k = 0; k < 4; k++) {
    const inset = k * 0.42,
      r = p - inset;
    const y = 0.15 * (k + 1),
      u = z + inset,
      v = Z - inset;
    put(-r, -2, u, r, y, u + 0.42);
    put(-r, -2, v - 0.42, r, y, v);
    put(-r, -2, u + 0.42, -r + 0.42, y, v - 0.42);
    put(r - 0.42, -2, u + 0.42, r, y, v - 0.42);
  }
  basin(put, 1.68 - p, p - 1.68, z + 1.68, Z - 1.68, 0.6, 3, -2);
}
function floor(put, h) {
  const { nave: a, width: w, length: b, pool, bridge, pick } = h,
    p = a - 1.12,
    q = b - 2.5;
  put(-w, -2, -b, -p, 0, b);
  put(p, -2, -b, w, 0, b);
  put(-p, -2, -b, p, 0, -q);
  put(-p, -2, q, p, 0, b);
  if (pool === 5 && !bridge) {
    // A dry processional path between two long, sunken mirrors.
    put(-1.35, -2, -q, 1.35, 0, q);
    basin(put, -p, -1.35, -q, q, 0, 3);
    basin(put, 1.35, p, -q, q, 0, 4);
  } else if (pool >= 3) {
    const m = bridge ? 0 : pick(25, 9) - 4;
    const bank = bridge ? 1.8 : 1.45;
    put(-p, -2, m - bank, p, 0, m + bank);
    if (!bridge && pool === 4) terrace(put, p, -q, m - bank);
    else basin(put, -p, p, -q, m - bank, 0, 4);
    basin(put, -p, p, m + bank, q, -0.045, 5);
  } else basin(put, -p, p, -q, q, 0, 4 + pool);
}

function side(put, cross, h, s) {
  const { nave: a, length: b, width: w, bay, bays, round, height: H, loft, pick } = h;
  const high = s === -1 ? h.west : h.east;
  const x = s * a,
    { pier: r, opening, spring } = h;
  const strip = (l, y, z, L, Y, Z, ...args) => put(s > 0 ? l : -L, y, z, s > 0 ? L : -l, Y, Z, ...args);
  // Outer wall, pierced either on the piano nobile or on the lower walk.
  const door = high ? lift : 0;
  strip(w, -2, -b, w + 1.6, H + 1.2, -2.15);
  strip(w, -2, 2.15, w + 1.6, H + 1.2, b);
  if (high) strip(w, -2, -2.15, w + 1.6, lift, 2.15);
  arch(cross, 0, door + 2.8, s * (w + 0.8), 2.15, H + 1.2, 1.6);
  if (loft) {
    // A landing supported on a transverse barrel. Both flights are solid to
    // the floor; shafts live in a disjoint strip beside the stairs.
    const l = a + 1.08,
      t = w - 0.24,
      rail = !!h.pick(61 + s, 3),
      run = (b - 5.4) / 34;
    arch(cross, 0, 1.98, (s * (l + w)) / 2, 2.4, lift, w - l);
    for (const d of [-1, 1]) {
      strip(l, 0, d > 0 ? 2.4 : -3.2, w, lift, d > 0 ? 3.2 : -2.4);
      const stairs = high || d === (s > 0 ? -1 : 1);
      if (stairs) {
        for (let k = 0; k < 34; k++) {
          const at = 3.2 + k * run;
          const end = 3.2 + (k + 1) * run;
          strip(rail ? l + 0.2 : l, -0.02, d > 0 ? at : -end, t, lift - k * 0.15, d > 0 ? end : -at, BOX, 0, 0, 0.014);
        }
        const z0 = d > 0 ? 3.2 : 2.2 - b,
          z1 = d > 0 ? b - 2.2 : -3.2;
        coping(strip, t, w, z0, z1, -0.01, d > 0 ? lift + 0.86 : 0.86, d > 0 ? 0.86 : lift + 0.86);
        if (rail)
          coping(strip, l, l + 0.2, z0, z1, -0.01, d > 0 ? lift + 0.68 : 0.68, d > 0 ? 0.68 : lift + 0.68);
      }
    }
    if (!high) {
      // A high loggia continues above the lower aisle.
      const u = s > 0 ? 3.2 : -b,
        v = s > 0 ? b : -3.2;
      const base = lift - 1.05;
      strip(l, base, u, w, lift, u + 0.95);
      strip(l, base, v - 0.95, w, lift, v);
      strip(l, base, u + 0.95, l + 0.86, lift, v - 0.95);
      strip(w - 0.52, base, u + 0.95, w, lift, v - 0.95);
      basin(strip, l + 0.86, w - 0.52, u + 0.95, v - 0.95, lift, 3, base);
      const spans = Math.ceil((v - u) / 6),
        pitch = (v - u) / spans;
      for (let k = 0; k < spans; k++) {
        const c = u + k * pitch;
        strip(l, 0, c, l + 0.72, base, c + 0.68);
        arch(cross, c + 0.34 + pitch * 0.5, 1.52, s * (l + 0.36), pitch * 0.5 - 0.34, base, 0.72);
      }
    }
  }
  // Where both spring lines leave headroom above the arcade, a second
  // order of smaller lights connects the two vaults. Its piers bear on
  // the existing capitals, never in the stair or the pool below.
  const radius = (w - a) * 0.5;
  const sill = spring + opening + 0.52,
    head = H - radius - 0.4;
  const lights = head - sill > 2.65 && pick(92 + s, 4) !== 0;
  const cap = lights ? sill : H + 0.04;
  for (let k = 0; k <= bays; k++) {
    const z = -b + k * bay;
    shaft(put, x, z, r, 0, spring, round);
    if (k === bays) continue;
    arch(cross, z + bay * 0.5, spring, x, opening, cap, r * 1.98);
    strip(a - r * 0.99, spring, z - r, a + r * 0.99, cap, z + r);
    if (k === bays - 1) strip(a - r * 0.99, spring, b - r, a + r * 0.99, cap, b + r);
    if (!lights) continue;
    const n = bay > 5.5 ? 2 : 1,
      span = bay / n,
      half = Math.min(span * 0.5 - 0.34, (head - sill) * 0.42);
    const mid = z + bay * 0.5;
    strip(a - r - 0.11, sill - 0.16, z, a + r + 0.11, sill, z + bay);
    for (let j = 0; j < n; j++) {
      const u = mid + (j - n * 0.5) * span,
        v = u + span,
        c = (u + v) * 0.5;
      strip(a - r * 0.99, sill, u, a + r * 0.99, H + 0.04, c - half);
      strip(a - r * 0.99, sill, c + half, a + r * 0.99, H + 0.04, v);
      arch(cross, c, head - half, x, half, H + 0.04, r * 1.98);
    }
  }
  // Side vaults have their own spring line and ribs beneath the nave roof.
  const vault = (u, v) => arch(put, s * (a + radius), H - radius - 0.35, (u + v) * 0.5, radius, H + 1.2, v - u);
  if (loft && pick(56 + s, 3) !== 0) {
    // A cut over the flight or the upper bath, independent of the nave.
    const center = (pick(59 + s, 2) ? 1 : -1) * b * 0.41;
    const u = center - b * 0.24,
      v = center + b * 0.24;
    vault(-b, u);
    vault(v, b);
    strip(a, H - 0.65, u, a + radius * 0.49, H + 1.2, v);
    strip(w - radius * 0.49, H - 0.65, u, w, H + 1.2, v);
  } else vault(-b, b);
}

function viaduct(put, h) {
  const a = h.nave,
    r = Math.min(3.1, a * 0.34),
    w = a + 1.1;
  const outer = (w - r - 1.25) / 2;
  const edge = Math.min(1.68, h.bay * 0.5 - h.pier - 0.02);
  arch(put, 0, lift - r - 0.52, 0, r, lift, 2 * edge);
  for (const s of [-1, 1]) {
    const x = s * (r + 0.625);
    put(x - 0.625, -1, -edge, x + 0.625, lift, edge);
    arch(put, s * (w - outer), lift - outer - 0.52, 0, outer, lift, 2 * edge);
  }
}

// Two ranks of piers continue the coffer beams to the ground, changing a
// clear-span court into a hypostyle hall without intersecting a stair.
function colonnade(put, cross, h) {
  const { nave: a, height: H, length: b } = h;
  const extent = b - 6.5,
    n = Math.floor(extent / 3),
    step = (2 * extent) / n;
  const r = 0.59,
    spring = H - step * 0.5 - 1;
  for (const s of [-1, 1]) {
    const x = s * a * 0.45;
    for (let i = 0; i <= n; i++) {
      const z = -extent + i * step;
      shaft(put, x, z, r, -1, spring, true);
      put(x - r, spring, z - r, x + r, H, z + r);
      if (i < n) arch(cross, z + step * 0.5, spring, x, step * 0.5 - r, H, 2 * r);
    }
    for (const sign of [-1, 1]) {
      const span = b - extent - r;
      arch(cross, sign * (b - span * 0.5), spring, x, span * 0.5, H, 2 * r);
    }
  }
}
function ceiling(put, h) {
  const { nave: a, length: b, height: y, roof, bay, bays, pick } = h;
  if (roof === 5) {
    // Close the springing line of the groins against the lower side aisles.
    put(-a - 0.8, y, -b, -a, y + bay * 0.5 + 1, b);
    put(a, y, -b, a + 0.8, y + bay * 0.5 + 1, b);
  }
  const aperture = (z, Z, r) => {
    put(-a, y, z, -r, y + 1.2, Z);
    put(r, y, z, a, y + 1.2, Z);
  };
  if (roof <= 2) {
    // Square pendentive cut with a vertical oculus. The north and south
    // lunettes continue as two half-barrels.
    put(-a, y, -a, a, y + a + 1, a, DOME, a, a * (0.32 + 0.09 * pick(22, 5)));
    for (const s of [-1, 1]) arch(put, 0, y, s * (a + b) * 0.5, a, y + a + 1, b - a);
  } else if (roof === 3 || roof === 4) {
    const n = roof === 3 ? 1 : 3,
      span = (2 * b) / n;
    for (let k = 0; k < n; k++) {
      const z = k * span - b,
        cut = span * (roof === 3 ? 0.18 : 0.32);
      put(-a, y, z, a, y + 1.2, z + cut);
      put(-a, y, z + span - cut, a, y + 1.2, z + span);
      aperture(z + cut, z + span - cut, a * (roof === 3 ? 0.84 : 0.695));
    }
    // In the tallest split courts, carry the roof across the light well
    // on the existing pier lines. Each rib springs within both wall heads.
    if (roof === 3 && y >= 18 && h.pool >= 3) {
      for (let k = 1; k < bays; k++) {
        const z = k * bay - b;
        if (Math.abs(z) < b * 0.61) arch(put, 0, y + 0.32 - a, z, a, y + 1.2, h.pier * 1.6);
      }
    }
  } else if (roof === 5) {
    // Groins follow the bay divisions. The open bay is a full light well.
    const well = pick(21, bays - 1);
    for (let k = 0; k < bays; k++) {
      const z = k * bay - b;
      if (k === well) {
        aperture(z, z + bay, a * 0.7);
        continue;
      }
      const n = Math.ceil((2 * a) / bay),
        w = (2 * a) / n;
      for (let j = 0; j < n; j++)
        put(-a + j * w, y, z, -a + (j + 1) * w, y + bay * 0.5 + 1, z + bay, GROIN, w * 0.5);
    }
  } else {
    const n = 5,
      w = (2 * a) / n,
      m = Math.round((2 * b) / w),
      l = (2 * b) / m;
    for (let i = 0; i <= n; i++) put(i * w - a - 0.19, y, -b, i * w - a + 0.19, y + 0.76, b);
    for (let j = 0; j <= m; j++) put(-a, y, j * l - b - 0.19, a, y + 0.76, j * l - b + 0.19);
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        if (i === 2 || (i % 2 && j % 3 === 1)) continue;
        put(i * w - a, y + 0.72, j * l - b, (i + 1) * w - a, y + 1.5, (j + 1) * l - b);
      }
  }
}
// Offset a procession axis only as far as both flanking piers allow.
export function gate(h, n) {
  const shift = h.pick(53, 5) - 2;
  const clearance = Math.min(
    h.nave - 2.2 - (2.65 + h.pick(28, 4) * 0.45),
    n.nave - 2.2 - (2.65 + n.pick(26, 4) * 0.45),
  );
  return Math.abs(shift) === 2 ? Math.sign(shift) * Math.min(3.8, clearance) : 0;
}
// The sill of a clerestory must clear the roof at BOTH ends of the street.
function facade(put, door, h, neighbour, p, r, offset, top, columns) {
  const { width: w, nave: a, height: H, pick } = h;
  const sill = Math.max(9.45 + Math.max(0, neighbour.level - h.level), r + 5.3);
  const windows = H - sill >= 3.1 && pick(p > 0 ? 70 : 71, 4) !== 0;
  const cap = windows ? sill : top;
  put(-w - 1.6, -2, p - 0.8, offset - r, cap, p + 0.8);
  put(offset + r, -2, p - 0.8, w + 1.6, cap, p + 0.8);
  arch(door, 0, 3.25, p, r, cap, 1.6);
  if (!windows) return;
  const n = columns || pick(p > 0 ? 72 : 73, 3) === 0 ? 1 : 3;
  const radius = Math.min((H - sill) * 0.53, (a * (columns ? 0.45 : 0.83) - 0.86) / n);
  const spring = H - radius - 0.7;
  let last = -w - 1.6;
  for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) * 0.5) * (radius * 2 + 0.71);
    put(last, sill, p - 0.8, x - radius, top, p + 0.8);
    arch(put, x, spring, p, radius, top, 1.6);
    last = x + radius;
  }
  put(last, sill, p - 0.8, w + 1.6, top, p + 0.8);
}
function hall(add, h) {
  const { x, z, level: y, length: b, height: H, nave: a, pick } = h;
  const columns = !h.bridge && a >= 7.5 && h.pool <= 2 && pick(52, 3) === 1;
  const put = frame(add, x, y, z),
    cross = frame(add, x, y, z, true);
  floor(put, h);
  for (const s of [-1, 1]) {
    side(put, cross, h, s);
    const p = s * (b + 0.8),
      r = 2.65 + pick(27 + s, 4) * 0.45;
    const top = H + (h.roof <= 2 ? a + 1 : h.roof === 5 ? h.bay * 0.5 + 1 : 1.5);
    const neighbour = court(h.i, h.j + s);
    const offset = s > 0 ? gate(h, neighbour) : gate(neighbour, h);
    const door = frame(add, x + offset, y, z);
    facade(put, door, h, neighbour, p, r, offset, top, columns);
    // Recessed archivolt in front of the throat.
    for (const d of [-1, 1]) shaft(door, d * (r + 0.46), s * (b - 0.45), 0.45, 0, 3.25, false);
    const face = s * (b - 0.39);
    arch(door, 0, 3.25, face, r, 4.05 + r, 0.8);
    for (const d of [-1, 1]) {
      const x = d * (r + 0.45);
      door(x - 0.45, 3.25, face - 0.4, x + 0.45, 4.05 + r, face + 0.4);
    }
    door(-r - 1.04, 4 + r, face - 0.48, r + 1.04, 4.23 + r, face + 0.48, BOX, 0, 0, 0.025);
  }
  if (h.bridge) viaduct(put, h);
  else if (columns) colonnade(put, cross, h);
  ceiling(put, h);
}

// A gap wide enough between four halls can belong to both longitudinal
// streets. It creates a new loop, not a room reached through a single door.
const deck = 2.4,
  bank = -1.5;
export function crossing(i, j) {
  const h = court(i, j);
  if (!h.pick(85, 3)) return null;
  const n = court(i, j + 1),
    m = court(i + 1, j),
    t = court(i + 1, j + 1);
  const width = (n.z - h.z) * 0.5 - Math.max(h.length, n.length, m.length, t.length) - 2;
  if (width < 12.5) return null;
  return {
    x: h.x + gate(h, n) + 7,
    X: m.x + gate(m, t) - 7,
    z: (h.z + n.z) * 0.5,
    w: Math.min(width, 17),
    pick: h.pick,
  };
}
function aqueduct(add, { x, X, z, w, pick }) {
  const L = X - x,
    put = frame(add, x, 0, z),
    cross = frame(add, x, 0, z, true);
  const top = 11 + pick(86, 7),
    covered = pick(87, 3) !== 0;
  // The two stair pairs run outside both the baths and the arcade.
  for (const s of [-1, 1]) {
    const u = s < 0 ? -w : w - 3.6;
    put(0, -4, s < 0 ? u - 0.67 : u, L, bank, u + 3.6 + (s < 0 ? 0 : 0.67));
    put(0, -4, s < 0 ? -w - 1 : w + 0.66, L, top, s < 0 ? -w - 0.66 : w + 1);
    // A deep blind arcade belongs to the retaining wall. Its springing
    // line clears the upper landings, its toes stay outside the baths.
    const count = Math.ceil((L - 2) / (6.5 + pick(89, 4))),
      pitch = (L - 2) / count;
    const r = pitch * 0.5 - 0.62,
      back = s * (w + 0.33);
    for (let j = 0; j <= count; j++) {
      const x = 1 + j * pitch;
      put(x - 0.62, bank, back - 0.33, x + 0.62, top, back + 0.33);
      if (j < count) arch(put, x + pitch * 0.5, top - r - 1.15, back, r, top, 0.66);
    }
    for (let k = 0; k < 26; k++) {
      const a = 3 + k * 0.4,
        y = deck - k * 0.15;
      put(a, bank - 0.01, u, a + 0.4, y, u + 3.6, BOX, 0, 0, 0.014);
      put(L - a - 0.4, bank - 0.01, u, L - a, y, u + 3.6, BOX, 0, 0, 0.014);
    }
    const v = s < 0 ? -w + 3.6 : 3.4,
      V = s < 0 ? -3.4 : w - 3.6;
    put(3, -4, v, 13.4, bank, V);
    put(L - 13.4, -4, v, L - 3, bank, V);
    basin(put, 13.4, L - 13.4, v, V, bank, 4, -4);
    const a = s < 0 ? 0 : L - 3;
    put(a, -4, -w, a + 3, deck, w);
    // End walls leave the entire mouth of the crossing street unobstructed.
    const wall = s < 0 ? 0 : L - 1;
    put(wall, deck, -w, wall + 1, top, -3.5);
    put(wall, deck, 3.5, wall + 1, top, w);
  }
  put(3, -4, -3.4, L - 3, bank, 3.4);
  const spans = Math.ceil((L - 6) / 5.8),
    pitch = (L - 6) / spans;
  const r = (pitch - 1.28) * 0.5;
  for (let k = 0; k <= spans; k++) {
    const u = 3 + k * pitch;
    put(u - 0.64, bank, -2.4, u + 0.64, deck, 2.4);
    if (k < spans) arch(put, u + pitch * 0.5, deck - 0.55 - r, 0, r, deck, 4.8);
    for (const d of [-1, 1]) {
      const v = d * 1.8;
      if (covered) {
        shaft(put, u, v, 0.45, deck, 7.15, true);
        put(u - 0.45, 7.15, v - 0.45, u + 0.45, 10.6, v + 0.45);
        if (k < spans) arch(put, u + pitch * 0.5, 7.15, v, pitch * 0.5 - 0.45, 10.6, 0.9);
      } else if (k === 0) {
        put(3, deck, v - 0.18, L - 3, deck + 0.68, v + 0.18, BOX, 0, 0, 0.024);
      }
    }
  }
  if (covered) arch(cross, 0, 8.55, L * 0.5, 1.8, 10.9, L);
}
function avenue(add, h, n) {
  const west = crossing(h.i - 1, h.j),
    east = crossing(h.i, h.j);
  if (!west && !east) {
    street(add, h, n, false);
    return;
  }
  const x = h.x + gate(h, n),
    z = (h.z + n.z) * 0.5;
  street(add, h, n, false, [h.z + h.length, z - 3.5, h.level, deck]);
  street(add, h, n, false, [z + 3.5, n.z - n.length, deck, n.level]);
  const put = frame(add, x, 0, z),
    cross = frame(add, x, 0, z, true);
  put(-7, deck - 2, -3.5, 7, deck, 3.5);
  put(-7, 9, -3.5, 7, 11.4, 3.5, EYE, 1.8);
  for (const s of [-1, 1]) {
    const a = s < 0 ? -7 : 5.6;
    if (s < 0 ? west : east) {
      put(a, deck, -3.5, a + 1.4, 11.4, -2.45);
      put(a, deck, 2.45, a + 1.4, 11.4, 3.5);
      arch(cross, 0, deck + 3, s * 6.3, 2.45, 11.4, 1.4);
    } else put(a, deck, -3.5, a + 1.4, 11.4, 3.5);
    const u = s < 0 ? -3.5 : 2.45;
    put(-7, deck, u, -2.65, 11.4, u + 1.05);
    put(2.65, deck, u, 7, 11.4, u + 1.05);
    arch(put, 0, deck + 3, s * 2.975, 2.65, 11.4, 1.05);
  }
  if (east) aqueduct(add, east);
}
function street(add, h, n, turn, segment) {
  const [a, b, y, Y] = segment ?? [
    turn ? h.x + h.width : h.z + h.length,
    turn ? n.x - n.width : n.z - n.length,
    h.level + (turn && h.east ? lift : 0),
    n.level + (turn && n.west ? lift : 0),
  ];
  const put = frame(add, turn ? 0 : h.x + gate(h, n), 0, turn ? h.z : 0, turn);
  const r = turn ? 2.15 : 2.65,
    run = Math.round(Math.abs(Y - y) / 0.15),
    length = b - a;
  // The two landings own the first and last nosing. N risers need N-1
  // intermediate treads, in either direction. Share every cut coordinate.
  const steps = Math.max(0, run - 1),
    tread = Math.min(0.39, (length - 4) / Math.max(1, steps)),
    start = (a + b - steps * tread) / 2,
    end = start + steps * tread;
  const low = Math.min(y, Y) - 2,
    top = Math.max(y, Y) + 9;
  if (!run) put(-r, low, a, r, y, b);
  else {
    put(-r, low, a, r, y, start, BOX, 0, 0, y > Y ? 0.014 : 0);
    put(-r, low, end, r, Y, b, BOX, 0, 0, Y > y ? 0.014 : 0);
    for (let i = 1; i <= steps; i++)
      put(-r, low, start + (i - 1) * tread, r, y + (i * (Y - y)) / run, start + i * tread, BOX, 0, 0, 0.014);
  }
  const count = Math.max(2, Math.min(Math.floor(length / 4.4), Math.round(length / (4 + h.pick(turn ? 38 : 39, 4))))),
    step = length / count;
  const slit = h.pick(turn ? 44 : 45, 4) === 1;
  const w = r + 1.65 + h.pick(turn ? 41 : 42, 3) * 0.6;
  // Two consecutive ribs can open sideways into a small immersion court.
  // Keep the opening between their plinths, wholly on a level landing.
  const side = h.pick(66, 2) ? 1 : -1;
  const cloister = !turn && run === 0 && count >= 5 && step > 3.6;
  const bath = !cloister && run === 0 && count >= 4 && step > 4.5 ? side : 0;
  const garden = (s) => cloister && (s === side || !h.pick(67, 3));
  const gap = a + step * Math.floor(count / 2),
    span = step * 0.5 - 0.7;
  const spring = turn ? 2.68 : 3.05;
  for (const s of [-1, 1]) {
    const strip = (l, L, z, Z, t) => put(s > 0 ? l : -L, low, z, s > 0 ? L : -l, t, Z);
    if (garden(s)) {
      // The street itself becomes a colonnade between open baths. Start and
      // end on a rib, outside the footprints of either transverse street.
      const from = a + step * 1.5,
        to = b - step * 1.5,
        u = w + 1.4,
        v = u + 6 + h.pick(75 + s, 6);
      strip(w, w + 1.4, a, from, top);
      strip(w, w + 1.4, to, b, top);
      strip(r, w + 1.4, from, to, y);
      for (let k = 1; k < count - 1; k++) {
        const z = a + step * (k + 0.5);
        strip(w, w + 1.4, z - 0.53, z + 0.53, top);
        if (k < count - 2) {
          const x = s > 0 ? w : -w - 1.4;
          put(x, y + spring, z + 0.53, x + 1.4, top, z + step - 0.53, ARCH_X, step * 0.5 - 0.53);
        }
      }
      strip(u, v, from - 1, from, top);
      strip(u, v, to, to + 1, top);
      strip(v, v + 1, from - 1, to + 1, top);
      strip(u, v, from, from + 1, y);
      strip(u, v, to - 1, to, y);
      strip(u, u + 1, from + 1, to - 1, y);
      strip(v - 1, v, from + 1, to - 1, y);
      basin(put, (s > 0 ? u : -v) + 1, (s > 0 ? v : -u) - 1, from + 1, to - 1, y, 4, low);
    } else if (s !== bath) strip(w, w + 1.4, a, b, top);
    else {
      strip(w, w + 1.4, a, gap - span, top);
      strip(w, w + 1.4, gap + span, b, top);
      const wall = s > 0 ? w : -w - 1.4;
      put(wall, y + spring, gap - span, wall + 1.4, top, gap + span, ARCH_X, span);
      strip(w, w + 1.4, gap - span, gap + span, y);
      const u = w + 1.4,
        v = u + 9;
      strip(u, v, gap - 5, gap - 4, top);
      strip(u, v, gap + 4, gap + 5, top);
      strip(v, v + 1, gap - 5, gap + 5, top);
      strip(u, v, gap - 4, gap - 2.7, y);
      strip(u, v, gap + 2.7, gap + 4, y);
      strip(u, u + 1.4, gap - 2.7, gap + 2.7, y);
      strip(v - 1.4, v, gap - 2.7, gap + 2.7, y);
      const x = s > 0 ? u : -v;
      basin(put, x + 1.4, x + 7.6, gap - 2.7, gap + 2.7, y, 4, low);
      put(x, top - 1.35, gap - 4, x + 9, top, gap + 4, EYE, 2.55);
    }
    if (!run) strip(r, w, a, b, y);
  }
  const floorAt = (z) => y + (Y - y) * Math.max(0, Math.min(1, (z - start) / Math.max(0.01, end - start)));
  if (cloister || bath) {
    // At each bath mouth the two voids meet in a groin. A plain barrel
    // would cut a horizontal chord straight across the transverse arch.
    arch(put, 0, y + spring, a + step * 0.25, w, top, step * 0.5);
    arch(put, 0, y + spring, b - step * 0.25, w, top, step * 0.5);
    for (let i = 1; i < count; i++) {
      const z = a + i * step;
      const cut = cloister && i >= 2 && i <= count - 2 ? step * 0.5 - 0.53 : bath && z === gap ? span : 0;
      if (cut) put(-w, y + spring, z - step * 0.5, w, top, z + step * 0.5, GROIN, turn ? cut : w, turn ? w : cut);
      else arch(put, 0, y + spring, z, w, top, step);
    }
  }
  for (let i = 0; i < count; i++) {
    const z = a + i * step,
      center = z + step * 0.5;
    const level = floorAt(center),
      ceiling = Math.max(floorAt(z), floorAt(z + step)) + spring;
    if (!cloister && !bath) {
      if (!slit || i !== Math.floor(count / 2)) arch(put, 0, ceiling, center, w, top, step);
      else {
        put(-w, top - 2, z, -1.2, top, z + step);
        put(1.2, top - 2, z, w, top, z + step);
      }
    }
    // The 1 m square foot sits entirely on a level ashlar. The inclined
    // stone ends at its face, never underneath it or inside an end jamb.
    const rib = r + 0.16;
    for (const s of [-1, 1]) {
      const strip = (l, L, y, Y, d) => put(s > 0 ? l : -L, y, center - d, s > 0 ? L : -l, Y, center + d);
      if (run) {
        const u = s < 0 ? -w : r,
          v = s < 0 ? -r : w,
          from = i ? center - 0.54 : a + 1.6,
          to = i + 1 < count ? center + 0.54 : b - 1.6;
        put(u, low, from, v, level + 0.92, to);
        if (i + 1 < count) {
          const next = floorAt(center + step),
            stop = center + step - 0.54;
          if (next === level) put(u, low, to, v, level + 0.92, stop);
          else coping(put, u, v, to, stop, low, level + 0.92, next + 0.92, turn);
        }
      } else if (garden(s) && i > 0 && i < count - 1) {
        strip(r, w, low, level + 0.92, 0.53);
        if (i === 1 || i === count - 2) {
          const z0 = i === 1 ? z : center;
          put(s > 0 ? r : -w, low, z0, s > 0 ? w : -r, level + 0.92, z0 + step * 0.5);
        }
      } else if (s === bath && Math.abs(center - gap) < step) {
        const u = center < gap ? center - step * 0.5 : gap + span,
          v = center < gap ? gap - span : center + step * 0.5;
        put(s > 0 ? r : -w, low, u, s > 0 ? w : -r, level + 0.92, v);
      } else strip(r, w, low, level + 0.92, step * 0.5);
      shaft(put, s * (rib + 0.36), center, 0.36, level + 0.9, level + spring, false);
      strip(rib, w, level + spring, top, 0.38);
    }
    arch(put, 0, level + spring, center, rib, top, 0.76);
  }
  // The step up to the first rib must not open a view under the building.
  for (const [z, level] of [
    [a + 0.8, y],
    [b - 0.8, Y],
  ]) {
    put(-w, low, z - 0.8, -r, top, z + 0.8);
    put(r, low, z - 0.8, w, top, z + 0.8);
    arch(put, 0, level + spring, z, r, top, 1.6);
  }
}

// Every street is owned by its western or northern endpoint. Yield between
// rows so that a moving traveller can keep using the complete previous field.
export function* buildWorld(x, z) {
  const snap = (v) => Math.round(v / (4 * PITCH)) * 4 * PITCH;
  const f = field(snap(x), snap(z)),
    i = Math.round(x / stride),
    j = Math.round(z / stride);
  for (let k = i - 3; k <= i + 3; k++) {
    for (let l = j - 3; l <= j + 3; l++) {
      const h = court(k, l);
      hall(f.add, h);
      street(f.add, h, court(k + 1, l), true);
      avenue(f.add, h, court(k, l + 1));
    }
    yield;
  }
  const result = f.finish();
  const graph = createPortalGraph(x, z, 3);
  if (!validatePortalGraph(graph)) throw Error('Invalid White Vault portal graph');
  result.graph = graph;
  result.radiance = bakeRadiancePage(graph);
  const radianceMean = result.radiance.reduce((sum, value, index) => sum + (index % 4 === 0 ? value : 0), 0) / (result.radiance.length / 4);
  result.radianceGain = 1 + (radianceMean - 0.45) * 0.35;
  // Keep the runtime page sparse. Higher-resolution pages are available to
  // offline validation and can be promoted by a streaming worker later.
  result.distancePage = buildDistancePage(result, { nx: 4, ny: 2, nz: 4, span: 76 });
  return result;
}

export function world(x, z) {
  const rows = buildWorld(x, z);
  let step;
  do step = rows.next();
  while (!step.done);
  return step.value;
}
