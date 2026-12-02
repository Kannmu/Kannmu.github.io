import { DIRECTIONS, LEVEL, TILE } from '../foldlight/grid.js';
import { SIZE, MIN_Y, MAX_Y, adjacent, bit, index } from '../foldlight/world-grid.js';
import { DECK_BY_NAME, KEEP_BY_NAME } from './palace-catalog.js';

const sides = [0, 1, 2, 3];
const bridge = f => !f || ['truss', 'unrailed', 'stone'].includes(f.frame) || f.name.includes('bridge');

export function assembleStructure(cells, fields, reserved, cy) {
  const placed = new Map(cells.map(c => [index(c.x, c.y, c.z), c]));
  for (const [i, c] of placed) {
    const f = fields[i], below = adjacent(i, 5);
    c.density = f.density; c.mood = c.contract?.mood ?? f.mood; c.region = f.region;
    c.orientation ??= 4;
    c.hallId = c.hall?.id || c.contract?.hallId || '';
    if (!c.contract && c.kind === 'deck' && !c.role && f.hall > .4 && !bridge(DECK_BY_NAME[c.form])) {
      c.hallId = `hall:${f.basin}:${cy}`;
    }
    c.ridgeAxis = c.hall?.ridgeAxis ?? c.contract?.ridgeAxis ?? c.keepSocket?.ridgeAxis ??
      Number(Math.abs(f.axis[0]) > Math.abs(f.axis[2]));
    c.hallMask = c.roofMask = c.railMask = 0;
    c.hallRoof = true; c.supports = []; c.struts = []; c.floating = false;
    if (c.role === 'bridgehead' || c.role === 'overlook') {
      c.hallRoof = false; c.railMask = c.role === 'bridgehead' ? 15 : bit(c.outlook); c.underside = 'coffer';
    }
    if (c.underside === 'mirror' && (below < 0 || reserved.has(below) || placed.has(below) || c.orientation !== 4)) c.underside = 'coffer';
  }
  for (const [i, c] of placed) {
    if (!c.hallId) continue;
    for (const d of sides) if (c.ports & bit(d)) {
      const j = adjacent(i, d), other = placed.get(j);
      if (j < 0 ? c.contract?.style === 'hall' : other?.hallId === c.hallId && (other.ports & bit((d + 2) & 3))) c.hallMask |= bit(d);
    }
    c.railMask = c.roofMask = c.hallMask;
    c.hallRoof = !c.hallMask;
  }
  function clear(c, from, to, target, radius = .14) {
    // Test the timber envelope, not only its centreline, against the protected
    // volume. Only the two masses that the timber is joining may intersect it.
    const steps = Math.max(1, Math.ceil(Math.hypot(...to.map((v, k) => v - from[k])) / .28));
    const placedCenters = (h, pitch) => [Math.floor((h - radius) / pitch), Math.floor((h + radius) / pitch)];
    for (let n = 0; n <= steps; n++) {
      const t = n / steps, lerp = k => from[k] + t * (to[k] - from[k]);
      const [x0, x1] = placedCenters((c.x + .5) * TILE + lerp(0), TILE);
      const [z0, z1] = placedCenters((c.z + .5) * TILE + lerp(2), TILE);
      const [y0, y1] = placedCenters(c.y * LEVEL + lerp(1), LEVEL);
      if (x0 < 0 || x1 >= SIZE || z0 < 0 || z1 >= SIZE || y0 < MIN_Y || y1 > MAX_Y) return false;
      for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
        const i = index(x, y, z), other = placed.get(i);
        if (other !== c && other !== target && (reserved.has(i) || other)) return false;
      }
    }
    return true;
  }
  const settled = new Set(), courses = Array.from({ length: MAX_Y - MIN_Y + 1 }, () => []), tails = [];
  for (const [i, c] of placed) {
    if (c.kind === 'core') { c.supportKind = 'tower'; settled.add(i); }
    else if (c.kind === 'deck' || c.kind === 'keep') {
      const form = KEEP_BY_NAME[c.form];
      (form?.upper === 2 ? tails : courses[c.y - MIN_Y]).push(i);
    }
  }
  function vertical(i, c) {
    const form = KEEP_BY_NAME[c.form], under = adjacent(i, 5);
    if (form?.lower === 1 && c.y === MIN_Y && c.keepSocket) {
      c.supportKind = 'joined'; c.supportSocket = c.keepSocket.id; return true;
    }
    if (form?.lower === 1 && settled.has(under)) {
      c.supportKind = 'joined'; c.supportAnchor = under; return true;
    }
    if (c.orientation !== 4 || form?.flip || c.drop) return false;
    // Stop at the first occupied course, even if it cannot serve as a pier.
    for (let depth = 1; depth <= 6 && c.y - depth >= MIN_Y; depth++) {
      const j = index(c.x, c.y - depth, c.z), anchor = placed.get(j);
      if (reserved.has(j)) break;
      if (!anchor) continue;
      const target = KEEP_BY_NAME[anchor.form];
      if (!settled.has(j) || !target || anchor.orientation !== 4 || target.flip || target.open || target.upper) break;
      for (const s of [-1, 1]) {
        const from = [s * .9, -.12, s * .9], to = [s * .9, -depth * LEVEL + target.height + target.pitch * .18, s * .9];
        if (to[1] < -.25 && clear(c, from, to, anchor, .2)) c.supports.push({ from, to, anchor: j, depth });
      }
      break;
    }
    if (!c.supports.length) return false;
    c.supportKind = 'bearing'; return true;
  }
  function lateral(i, c) {
    if (c.drop) return false;
    const hanging = c.orientation !== 4;
    const dirs = hanging && c.orientation < 4 ? [(c.orientation + 2) & 3] : sides;
    for (const d of dirs) {
      const j = adjacent(i, d), anchor = placed.get(j), [dx, dz] = DIRECTIONS[d];
      if (!settled.has(j) || anchor.orientation !== 4 || anchor.role === 'drop') continue;
      const target = KEEP_BY_NAME[anchor.form];
      if (target?.flip) continue;
      const span = target ? (d & 1 ? target.hx : target.hz) - .18 : anchor.kind === 'core' ? 3.88 : .82;
      if (hanging) {
        if (!target && anchor.kind !== 'core') continue;
        const rise = LEVEL / 2, offset = c.orientation === 5 ? .52 : rise + .11;
        const from = [dx * offset, c.orientation === 5 ? LEVEL + .11 : rise, dz * offset];
        const to = [dx * (TILE - span), Math.min(LEVEL - .28, target ? target.height - .32 : rise), dz * (TILE - span)];
        if (!clear(c, from, to, anchor, .2)) continue;
        c.supportKind = 'suspended'; c.supports.push({ from, to, anchor: j, depth: 0 }); return true;
      }
      // Beams join slab undersides and braces terminate inside the receiving frame.
      const from = [dx * .75, -.13, dz * .75], to = [dx * (TILE - span), target ? .55 : -.17, dz * (TILE - span)];
      const elbow = [dx * (TILE - span), -.84, dz * (TILE - span)];
      if (!clear(c, from, to, anchor, .2) || !clear(c, from, elbow, anchor) || !clear(c, elbow, to, anchor)) continue;
      c.supportKind = 'cantilever'; c.supports.push({ from, to, anchor: j, depth: 0 });
      c.struts.push({ from, to: elbow, anchor: j }, { from: elbow, to, anchor: j }); return true;
    }
    return false;
  }
  function ballast(i) {
    const c = placed.get(i);
    c.supportKind = 'floating'; c.floating = true; settled.add(i);
  }
  for (const course of courses) {
    let pending = course.filter(i => {
      if (!vertical(i, placed.get(i))) return true;
      settled.add(i); return false;
    });
    // Every load path points toward an already settled node. Start isolated
    // clusters at an explicit floating mass rather than pretending reciprocal
    // beams or an unconnected sideways roof carry them.
    while (pending.length) {
      const count = pending.length;
      pending = pending.filter(i => {
        if (!lateral(i, placed.get(i))) return true;
        settled.add(i); return false;
      });
      if (pending.length !== count) continue;
      const root = pending.findIndex(i => placed.get(i).kind === 'keep' && placed.get(i).orientation === 4);
      ballast(pending.splice(Math.max(0, root), 1)[0]);
    }
  }
  for (const i of tails) {
    const c = placed.get(i), anchor = adjacent(i, 4);
    if (settled.has(anchor)) { c.supportKind = 'joined'; c.supportAnchor = anchor; settled.add(i); }
    else ballast(i);
  }
  return cells;
}
