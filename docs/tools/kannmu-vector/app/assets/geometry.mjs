// Local-space geometry for the editor and interchange. No DOM, canvas, or global state needed.
// A contour is { nodes: [{x,y,in?,out?}], closed }; controls are absolute points.
import clip, {
  GeometryEpsilon,
  SegmentLine,
  SegmentCurve,
  segmentsIntersect,
} from './polybool-2.0.11.mjs';

const EPS = 1e-9,
  TAU = Math.PI * 2,
  geo = new GeometryEpsilon(1e-10);
const pt = (x, y) => ({ x, y }),
  copy = (p) => pt(p.x, p.y),
  arr = (p) => [p.x, p.y];
const add = (a, b) => pt(a.x + b.x, a.y + b.y),
  sub = (a, b) => pt(a.x - b.x, a.y - b.y),
  mul = (a, k) => pt(a.x * k, a.y * k);
const dot = (a, b) => a.x * b.x + a.y * b.y,
  norm = (p) => Math.hypot(p.x, p.y),
  dist = (a, b) => norm(sub(a, b));
const unit = (p) => mul(p, 1 / (norm(p) || 1)),
  mix = (a, b, t) => add(a, mul(sub(b, a), t));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  num = (n, f = 0) => (Number.isFinite(+n) ? +n : f);
const same = (a, b) => dist(a, b) < EPS,
  fmt = (n) => String(n),
  xy = (p) => `${fmt(p.x)} ${fmt(p.y)}`;
const curve = (a, b, c1, c2) => ({ a, b, c1, c2 }),
  cubic = (s) => !!(s.c1 || s.c2);
const controls = (s) => [s.a, s.c1 || s.a, s.c2 || s.b, s.b];
function evalSeg(s, t) {
  if (!cubic(s)) return mix(s.a, s.b, t);
  const [a, b, c, d] = controls(s);
  return mix(
    mix(mix(a, b, t), mix(b, c, t), t),
    mix(mix(b, c, t), mix(c, d, t), t),
    t
  );
}
function split(s, t) {
  if (!cubic(s)) {
    const m = mix(s.a, s.b, t);
    return [curve(s.a, m), curve(m, s.b)];
  }
  const [a, b, c, d] = controls(s),
    ab = mix(a, b, t),
    bc = mix(b, c, t),
    cd = mix(c, d, t),
    lo = mix(ab, bc, t),
    hi = mix(bc, cd, t),
    m = mix(lo, hi, t);
  return [curve(a, m, ab, lo), curve(m, d, hi, cd)];
}
function section(s, l, r) {
  if (l <= 0 && r >= 1) return s;
  const tail = l > 0 ? split(s, l)[1] : s;
  return r < 1 ? split(tail, (r - l) / (1 - l))[0] : tail;
}
const rev = (s) => curve(s.b, s.a, s.c2, s.c1);
function tangent(s) {
  for (const p of [s.c1, s.c2, s.b])
    if (p && !same(p, s.a)) return unit(sub(p, s.a));
  return pt(0, 0);
}
function segs(c) {
  const n = c.nodes || [],
    out = [];
  for (let i = 0; i < n.length - (c.closed ? 0 : 1); i++) {
    const a = n[i],
      b = n[(i + 1) % n.length];
    out.push(curve(a, b, a.out, b.in));
  }
  return out;
}
function contour(parts, closed) {
  if (!parts.length) return { nodes: [], closed };
  const nodes = [copy(parts[0].a)];
  for (const s of parts) {
    if (cubic(s)) {
      nodes.at(-1).out = copy(s.c1 || s.a);
      nodes.push({ ...copy(s.b), in: copy(s.c2 || s.b) });
    } else nodes.push(copy(s.b));
  }
  if (closed && same(nodes[0], nodes.at(-1))) {
    const end = nodes.pop();
    if (end.in) nodes[0].in = end.in;
  }
  return { nodes, closed };
}
function deviation(p, a, b) {
  const v = sub(b, a),
    t = clamp(dot(sub(p, a), v) / (dot(v, v) || 1), 0, 1);
  return dist(p, mix(a, b, t));
}
// Adapt to curvature, not segment count. The control hull bounds deviation from the chord.
function samples(s, tolerance = 0.12) {
  const out = [{ p: s.a, t: 0 }];
  function walk(q, l, r, depth) {
    const chord = dist(q.a, q.b),
      [a, b, c, d] = controls(q);
    if (
      !cubic(q) ||
      depth >= 16 ||
      (Math.max(deviation(b, a, d), deviation(c, a, d)) <= tolerance &&
        dist(a, b) + dist(b, c) + dist(c, d) - chord <= 2 * tolerance)
    ) {
      out.push({ p: q.b, t: r });
      return;
    }
    const [u, v] = split(q, 0.5),
      m = (l + r) / 2;
    walk(u, l, m, depth + 1);
    walk(v, m, r, depth + 1);
  }
  walk(s, 0, 1, 0);
  return out;
}
function arcTable(s) {
  const a = samples(s, 0.035);
  let len = 0;
  a.forEach((v, i) => {
    if (i) len += dist(v.p, a[i - 1].p);
    v.len = len;
  });
  return { a, len };
}
function paramAt(table, len) {
  const a = table.a;
  let lo = 0,
    hi = a.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m].len < len) lo = m;
    else hi = m;
  }
  return (
    a[lo].t +
    (a[hi].t - a[lo].t) *
      clamp((len - a[lo].len) / (a[hi].len - a[lo].len || 1), 0, 1)
  );
}

// Trim the two incident segments and join them with a tangent circular-arc cubic.
// Adjacent corners share short edges proportionally rather than overlapping or flipping.
export function roundContour(c) {
  const n = c.nodes || [];
  if (!n.some((p) => num(p.radius) > 0)) return c;
  const s = segs(c);
  if (!s.length) return c;
  const L = s.map(arcTable),
    cuts = n.map(() => 0),
    incoming = [],
    outgoing = [];
  for (let i = 0; i < n.length; i++) {
    if ((!c.closed && (i === 0 || i === n.length - 1)) || !(n[i].radius > 0))
      continue;
    const prev = (i + s.length - 1) % s.length,
      a = tangent(rev(s[prev])),
      b = tangent(s[i]);
    const angle = Math.acos(clamp(dot(a, b), -1, 1));
    if (angle < 1e-5 || angle > Math.PI - 1e-5) continue;
    cuts[i] = Math.max(0, num(n[i].radius)) / Math.tan(angle / 2);
  }
  const scale = n.map(() => 1);
  for (let i = 0; i < s.length; i++) {
    const j = (i + 1) % n.length,
      k = L[i].len / (cuts[i] + cuts[j] || 1);
    scale[i] = Math.min(scale[i], k);
    scale[j] = Math.min(scale[j], k);
  }
  const trimmed = s.map((edge, i) => {
    const j = (i + 1) % n.length;
    const l = paramAt(L[i], cuts[i] * scale[i]),
      r = paramAt(L[i], L[i].len - cuts[j] * scale[j]);
    const trimmed = section(edge, l, Math.max(l, r));
    // Even when a corner consumes its entire neighbouring segment, use the
    // original endpoint tangent; a zero-length remainder has no direction.
    const direction = (t) =>
      t >= 1 - EPS
        ? mul(tangent(rev(edge)), -1)
        : t <= EPS
          ? tangent(edge)
          : tangent(section(edge, t, 1));
    outgoing[i] = { point: trimmed.a, dir: direction(l) };
    incoming[j] = { point: trimmed.b, dir: direction(r) };
    return trimmed;
  });
  const parts = [];
  for (let i = 0; i < s.length; i++) {
    const j = (i + 1) % n.length;
    const q = trimmed[i];
    if (dist(q.a, q.b) > EPS || cubic(q)) parts.push(q);
    if (!(cuts[j] > 0)) continue;
    const a = incoming[j].point,
      b = outgoing[j].point,
      dirA = incoming[j].dir,
      dirB = outgoing[j].dir,
      turn = Math.acos(clamp(dot(dirA, dirB), -1, 1));
    const handle = (dist(a, b) / (3 * (1 + Math.cos(turn / 2)))) * 2;
    parts.push(
      curve(a, b, add(a, mul(dirA, handle)), sub(b, mul(dirB, handle)))
    );
  }
  return contour(parts, !!c.closed);
}

function ellipseArc(cx, cy, rx, ry, start, sweep) {
  const count = Math.ceil(Math.abs(sweep) / (Math.PI / 2) - 1e-12);
  if (!count) return [];
  const out = [];
  const at = (t) => pt(cx + rx * Math.cos(t), cy + ry * Math.sin(t)),
    vel = (t) => pt(-rx * Math.sin(t), ry * Math.cos(t));
  for (let i = 0; i < count; i++) {
    const t = start + (sweep * i) / count,
      u = start + (sweep * (i + 1)) / count,
      k = (4 / 3) * Math.tan((u - t) / 4),
      a = at(t),
      b = at(u);
    out.push(curve(a, b, add(a, mul(vel(t), k)), sub(b, mul(vel(u), k))));
  }
  return out;
}
function ellipse(o, x, y, w, h) {
  const rx = w / 2,
    ry = h / 2,
    cx = x + rx,
    cy = y + ry,
    start = (num(o.startAngle) * Math.PI) / 180,
    end = num(o.endAngle, 360),
    sweep = (clamp(end - num(o.startAngle), -360, 360) * Math.PI) / 180;
  const mode = o.arcMode || 'sector',
    ratio = clamp(num(o.innerRadius), 0, 1),
    outer = ellipseArc(cx, cy, rx, ry, start, sweep);
  if (!outer.length) return [];
  const full = Math.abs(Math.abs(sweep) - TAU) < EPS,
    inner =
      ratio > 0 && mode !== 'arc'
        ? ellipseArc(cx, cy, rx * ratio, ry * ratio, start + sweep, -sweep)
        : [];
  if (full)
    return [
      contour(outer, true),
      ...(inner.length ? [contour(inner, true)] : []),
    ];
  if (mode === 'arc') return [contour(outer, false)];
  const a = outer[0].a,
    b = outer.at(-1).b;
  return [
    contour(
      inner.length
        ? [...outer, curve(b, inner[0].a), ...inner, curve(inner.at(-1).b, a)]
        : [...outer, curve(b, pt(cx, cy)), curve(pt(cx, cy), a)],
      true
    ),
  ];
}
function rect(o, x, y, w, h) {
  const p = [pt(x, y), pt(x + w, y), pt(x + w, y + h), pt(x, y + h)],
    r = o.radii ?? o.radius ?? 0;
  return [
    roundContour({
      nodes: p.map((n, i) => ({
        ...n,
        radius: Math.max(0, num(Array.isArray(r) ? r[i] : r)),
      })),
      closed: true,
    }),
  ];
}
function polygon(o, x, y, w, h) {
  const star = o.type === 'star',
    n = clamp(
      Math.round(num(star ? (o.points ?? o.sides) : o.sides, star ? 5 : 3)),
      3,
      1024
    ),
    count = n * (star ? 2 : 1),
    inner = clamp(num(o.innerRadius, 0.45), 0.001, 1);
  return [
    {
      nodes: Array.from({ length: count }, (_, i) => {
        const theta = (TAU * i) / count - Math.PI / 2,
          r = star && i % 2 ? inner : 1;
        return pt(
          x + (w * (1 + r * Math.cos(theta))) / 2,
          y + (h * (1 + r * Math.sin(theta))) / 2
        );
      }),
      closed: true,
    },
  ];
}
export function transformContours(cs, m) {
  if (!m || m.length !== 6) return cs;
  const f = (p) =>
    pt(m[0] * p.x + m[2] * p.y + m[4], m[1] * p.x + m[3] * p.y + m[5]);
  return cs.map((c) => ({
    closed: c.closed,
    nodes: c.nodes.map((p) => ({
      ...f(p),
      ...(p.in ? { in: f(p.in) } : {}),
      ...(p.out ? { out: f(p.out) } : {}),
    })),
  }));
}
export function contoursData(cs) {
  return cs
    .map((c) => {
      const ns = c.nodes;
      if (!ns.length) return '';
      const words = ['M', xy(ns[0])];
      for (let i = 0; i < ns.length - (c.closed ? 0 : 1); i++) {
        const a = ns[i],
          b = ns[(i + 1) % ns.length];
        if (a.out || b.in)
          words.push('C', xy(a.out || a), ' ', xy(b.in || b), ' ', xy(b));
        else if (!c.closed || i < ns.length - 1) words.push('L', xy(b));
      }
      if (c.closed) words.push('Z');
      return words.join('');
    })
    .join('');
}

// Trace a Path2D or canvas context directly; do not round-trip live curves through SVG text.
export function traceContours(target, contours) {
  for (const c of contours) {
    const ns = c.nodes;
    if (!ns.length) continue;
    target.moveTo(ns[0].x, ns[0].y);
    for (let i = 0; i < ns.length - (c.closed ? 0 : 1); i++) {
      const a = ns[i],
        b = ns[(i + 1) % ns.length];
      if (a.out || b.in) {
        const p = a.out || a,
          q = b.in || b;
        target.bezierCurveTo(p.x, p.y, q.x, q.y, b.x, b.y);
      } else if (!c.closed || i < ns.length - 1) target.lineTo(b.x, b.y);
    }
    if (c.closed) target.closePath();
  }
  return target;
}
function graph(o) {
  const nodes = new Map((o.nodes || []).map((n) => [n.id, n])),
    edges = [],
    adj = new Map();
  for (const n of nodes.values()) adj.set(n.id, []);
  for (const e of o.edges || []) {
    const a = nodes.get(e.a),
      b = nodes.get(e.b);
    if (!a || !b) continue;
    const s = curve(a, b, e.c1, e.c2);
    if (same(a, b) && !cubic(s)) continue;
    const f = { edge: e, from: a.id, to: b.id, s },
      r = { edge: e, from: b.id, to: a.id, s: rev(s), back: true };
    f.twin = r;
    r.twin = f;
    edges.push(f);
    adj.get(f.from).push(f);
    adj.get(r.from).push(r);
  }
  return { nodes, edges, adj };
}
function trailContour(walk, closed, g) {
  const c = contour(
    walk.map((h) => h.s),
    closed
  );
  for (let i = 0; i < c.nodes.length; i++) {
    const id = i < walk.length ? walk[i].from : walk.at(-1).to;
    if (g.adj.get(id).length === 2)
      c.nodes[i].radius = g.nodes.get(id).radius || 0;
  }
  return roundContour(c);
}
function orderedContour(o) {
  const n = o.nodes || [],
    es = o.edges || [],
    closed = n.length === es.length;
  if (!n.length || (!closed && n.length !== es.length + 1)) return null;
  let curves = false;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.a !== n[i].id || e.b !== n[(i + 1) % n.length].id) return null;
    if (e.c1 || e.c2) curves = true;
  }
  const nodes = curves
    ? n.map((p, i) => ({
        ...p,
        in: es[(i - 1 + n.length) % n.length]?.c2,
        out: es[i]?.c1,
      }))
    : n;
  return { nodes, closed };
}
function strokes(o) {
  const ordered = orderedContour(o);
  if (ordered) return [roundContour(ordered)];
  const g = graph(o),
    used = new Set(),
    out = [];
  function run(start) {
    if (used.has(start.edge)) return;
    let cur = start;
    const walk = [];
    while (cur && !used.has(cur.edge)) {
      used.add(cur.edge);
      walk.push(cur);
      const next = g.adj.get(cur.to);
      cur = next.length === 2 ? next.find((e) => e !== cur.twin) : null;
    }
    out.push(trailContour(walk, walk.at(-1).to === start.from, g));
  }
  for (const es of g.adj.values()) if (es.length !== 2) es.forEach(run);
  g.edges.forEach(run);
  return out;
}
export function networkPath(o) {
  return contoursData(strokes(o));
}
function lookup(o, id) {
  const e = o.edges.find((e) => e.id === id);
  if (!e) return null;
  const a = o.nodes.find((n) => n.id === e.a),
    b = o.nodes.find((n) => n.id === e.b);
  return a && b ? { e, a, b, s: curve(a, b, e.c1, e.c2) } : null;
}
export function edgePoint(o, id, t = 0.5) {
  const r = lookup(o, id);
  return r ? evalSeg(r.s, clamp(t, 0, 1)) : null;
}
const edgeTrees = new WeakMap();
function edgeTree(o) {
  const sig = JSON.stringify([o.nodes, o.edges]),
    cached = edgeTrees.get(o);
  if (cached?.sig === sig) return cached.root;
  const nodes = new Map(o.nodes.map((n) => [n.id, n])),
    items = [];
  for (const e of o.edges) {
    const a = nodes.get(e.a),
      b = nodes.get(e.b);
    if (!a || !b) continue;
    const s = curve(a, b, e.c1, e.c2),
      p = controls(s);
    items.push({
      edge: e,
      s,
      x: Math.min(...p.map((v) => v.x)),
      X: Math.max(...p.map((v) => v.x)),
      y: Math.min(...p.map((v) => v.y)),
      Y: Math.max(...p.map((v) => v.y)),
    });
  }
  function build(es) {
    const z = { x: Infinity, X: -Infinity, y: Infinity, Y: -Infinity };
    for (const e of es) {
      z.x = Math.min(z.x, e.x);
      z.X = Math.max(z.X, e.X);
      z.y = Math.min(z.y, e.y);
      z.Y = Math.max(z.Y, e.Y);
    }
    if (es.length <= 12) {
      z.items = es;
      return z;
    }
    const [a, b] = z.X - z.x >= z.Y - z.y ? ['x', 'X'] : ['y', 'Y'];
    es.sort((p, q) => p[a] + p[b] - q[a] - q[b]);
    const k = es.length >> 1;
    z.l = build(es.slice(0, k));
    z.r = build(es.slice(k));
    return z;
  }
  const root = build(items);
  edgeTrees.set(o, { root, sig });
  return root;
}
export function nearestEdge(o, p) {
  let best = null;
  function check({ edge, s }) {
    const ss = samples(s, 0.2);
    for (let i = 1; i < ss.length; i++) {
      const a = ss[i - 1],
        b = ss[i],
        v = sub(b.p, a.p),
        f = clamp(dot(sub(p, a.p), v) / (dot(v, v) || 1), 0, 1);
      let t = a.t + (b.t - a.t) * f;
      if (cubic(s)) {
        // Bracketed refinement on this flat span (not a single Newton root for a looping cubic).
        let lo = a.t,
          hi = b.t;
        for (let k = 0; k < 12; k++) {
          const l = (2 * lo + hi) / 3,
            r = (lo + 2 * hi) / 3;
          if (dist(evalSeg(s, l), p) < dist(evalSeg(s, r), p)) hi = r;
          else lo = l;
        }
        const mid = (lo + hi) / 2;
        if (dist(evalSeg(s, mid), p) < dist(evalSeg(s, t), p)) t = mid;
      }
      const point = evalSeg(s, t),
        distance = dist(point, p);
      if (!best || distance < best.distance)
        best = { edgeId: edge.id, t, point, distance };
    }
  }
  if (o.edges.length <= 48) {
    graph(o).edges.forEach(check);
    return best;
  }
  const bound = (z) =>
    Math.hypot(
      Math.max(0, z.x - p.x, p.x - z.X),
      Math.max(0, z.y - p.y, p.y - z.Y)
    );
  function visit(z, d) {
    if (best && d > best.distance) return;
    if (z.items) {
      for (const e of z.items) if (!best || bound(e) <= best.distance) check(e);
    } else {
      const l = bound(z.l),
        r = bound(z.r);
      if (l < r) {
        visit(z.l, l);
        visit(z.r, r);
      } else {
        visit(z.r, r);
        visit(z.l, l);
      }
    }
  }
  const root = edgeTree(o);
  visit(root, bound(root));
  return best;
}
const uid = (prefix) =>
  `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`}`;
// In-place editing helpers invalidate derived spatial state. Prefer withMovedNode for shared documents.
export function invalidateNetwork(o) {
  faceCache.delete(o);
  moveHint.delete(o);
  edgeTrees.delete(o);
}
export function splitEdge(o, id, t = 0.5) {
  const rec = lookup(o, id);
  if (!rec) return null;
  if (t <= EPS) return rec.a.id;
  if (t >= 1 - EPS) return rec.b.id;
  const oldPaint =
    Array.isArray(o.faces) && o.faces.length ? networkFaces(o) : null;
  const { e, s } = rec,
    [left, right] = split(s, t),
    node = {
      id: uid('n'),
      ...copy(left.b),
      mode: cubic(s) ? 'angle' : 'corner',
    },
    next = { ...e, id: uid('e'), a: node.id };
  invalidateNetwork(o);
  e.b = node.id;
  if (cubic(s)) {
    e.c1 = left.c1;
    e.c2 = left.c2;
    next.c1 = right.c1;
    next.c2 = right.c2;
  }
  o.nodes.push(node);
  o.edges.splice(o.edges.indexOf(e) + 1, 0, next);
  if (oldPaint) {
    const paints = new Map(o.faces.map((f) => [f.key, f]));
    o.faces = networkFaces(o).flatMap((f) => {
      const old = oldPaint.find((prev) => hasPoint(prev.contours, f.interior)),
        v = old && paints.get(old.key);
      return v ? [{ ...v, key: f.key }] : [];
    });
  }
  return node.id;
}
// Immutable pointer-drag revision: history keeps all untouched nodes, edges and styles by reference.
export function withMovedNode(o, id, x, y) {
  const i = o.nodes.findIndex((n) => n.id === id);
  if (i < 0) return o;
  const n = o.nodes[i],
    d = pt(x - n.x, y - n.y);
  if (!d.x && !d.y) return o;
  const nodes = o.nodes.slice();
  nodes[i] = { ...n, x, y };
  let edges = o.edges;
  for (let j = 0; j < edges.length; j++) {
    const e = o.edges[j],
      c1 = e.a === id && e.c1,
      c2 = e.b === id && e.c2;
    if (!c1 && !c2) continue;
    if (edges === o.edges) edges = o.edges.slice();
    edges[j] = {
      ...e,
      ...(c1 ? { c1: add(c1, d) } : {}),
      ...(c2 ? { c2: add(c2, d) } : {}),
    };
  }
  const child = { ...o, nodes, edges };
  const simple = faceCache.get(o)?.simple;
  if (simple && edges === o.edges) moveHint.set(child, { simple, i });
  return child;
}
export function moveNode(o, id, x, y) {
  const n = o.nodes.find((n) => n.id === id);
  if (!n) return false;
  invalidateNetwork(o);
  const d = pt(x - n.x, y - n.y);
  n.x = x;
  n.y = y;
  for (const e of o.edges) {
    if (e.a === id && e.c1) e.c1 = add(e.c1, d);
    if (e.b === id && e.c2) e.c2 = add(e.c2, d);
  }
  return true;
}
const links = (o, id) =>
  o.edges.flatMap((e) => [
    ...(e.a === id ? [{ e, k: 'c1', other: e.b }] : []),
    ...(e.b === id ? [{ e, k: 'c2', other: e.a }] : []),
  ]);
export function setHandle(o, edgeId, end, p, mode) {
  const r = lookup(o, edgeId);
  if (!r) return false;
  const k = end === 'a' || end === 'c1' || end === 0 ? 'c1' : 'c2',
    node = k === 'c1' ? r.a : r.b;
  invalidateNetwork(o);
  mode = mode || node.mode || 'independent';
  node.mode = mode;
  if (mode === 'corner') {
    for (const l of links(o, node.id)) delete l.e[l.k];
    return true;
  }
  const prior = r.e[k] || (k === 'c1' ? r.b : r.a);
  r.e[k] = copy(p);
  if (mode !== 'angle' && mode !== 'mirror') return true;
  const others = links(o, node.id).filter((l) => l.e !== r.e || l.k !== k);
  if (!others.length) return true;
  const pos = (l) => l.e[l.k] || o.nodes.find((n) => n.id === l.other),
    oldDir = unit(sub(prior, node));
  others.sort(
    (a, b) =>
      dot(unit(sub(pos(a), node)), oldDir) -
      dot(unit(sub(pos(b), node)), oldDir)
  );
  const l = others[0],
    length =
      mode === 'mirror'
        ? dist(p, node)
        : l.e[l.k]
          ? dist(l.e[l.k], node)
          : dist(node, pos(l)) / 3;
  l.e[l.k] = sub(node, mul(unit(sub(p, node)), length));
  return true;
}
export function setNodeMode(o, id, mode) {
  const n = o.nodes.find((n) => n.id === id);
  if (!n) return false;
  invalidateNetwork(o);
  n.mode = mode;
  const ls = links(o, id);
  if (mode === 'corner') {
    for (const l of ls) delete l.e[l.k];
    return true;
  }
  if (!ls.length) return true;
  if (mode === 'independent') {
    for (const l of ls) {
      const end = o.nodes.find((p) => p.id === l.other);
      if (!l.e[l.k] && end) l.e[l.k] = mix(n, end, 1 / 3);
    }
    return true;
  }
  const l = ls.find((l) => l.e[l.k]) || ls[0],
    end = o.nodes.find((p) => p.id === l.other);
  let p = l.e[l.k];
  if (!p) {
    const other = ls.find((v) => v !== l),
      prev = other && o.nodes.find((v) => v.id === other.other),
      dir = unit(sub(end, prev || n));
    p = add(n, mul(dir, dist(n, end) / 3));
  }
  return setHandle(o, l.e.id, l.k, p, mode);
}
// Split at mathematical intersections only for face discovery. The editable source graph is untouched.
// IDs for the resulting subedges depend on source IDs and crossing order, not XY coordinates.
function planar(o) {
  const g = graph(o),
    nodes = new Map(),
    edges = [],
    parent = new Map(),
    rows = [];
  const alias = (id) => {
    let r = id;
    while (parent.has(r)) r = parent.get(r);
    while (parent.has(id)) {
      const old = parent.get(id);
      parent.set(id, r);
      id = old;
    }
    return r;
  };
  const join = (a, b) => {
    a = alias(a);
    b = alias(b);
    if (a !== b) parent.set(b, a);
  };
  for (const n of g.nodes.values())
    nodes.set(JSON.stringify(['n', n.id]), {
      ...n,
      id: JSON.stringify(['n', n.id]),
    });
  for (const h of g.edges) {
    const s = h.s,
      ps = controls(s),
      xs = ps.map((p) => p.x),
      ys = ps.map((p) => p.y);
    rows.push({
      h,
      s,
      x: Math.min(...xs),
      X: Math.max(...xs),
      y: Math.min(...ys),
      Y: Math.max(...ys),
      seg: cubic(s)
        ? new SegmentCurve(...ps.map(arr), geo)
        : new SegmentLine(arr(s.a), arr(s.b), geo),
      cuts: [
        { t: 0, id: JSON.stringify(['n', h.from]) },
        { t: 1, id: JSON.stringify(['n', h.to]) },
      ],
    });
  }
  let serial = 0;
  function cut(r, t) {
    const hit = r.cuts.find((c) => Math.abs(c.t - t) < 1e-8);
    if (hit) return hit.id;
    const id = 'v' + serial++;
    nodes.set(id, { ...evalSeg(r.s, t), id });
    r.cuts.push({ id, t });
    return id;
  }
  const cross = (a, b) => a.x * b.y - a.y * b.x;
  for (const r of rows) {
    if (!cubic(r.s)) continue;
    const [p, q, h, k] = controls(r.s),
      a = add(sub(k, p), mul(sub(q, h), 3)),
      b = mul(add(sub(p, mul(q, 2)), h), 3),
      c = mul(sub(q, p), 3),
      det = cross(a, b);
    if (Math.abs(det) < EPS) continue;
    const sum = -cross(a, c) / det,
      product =
        sum * sum +
        (Math.abs(a.x) > Math.abs(a.y)
          ? (b.x * sum + c.x) / a.x
          : (b.y * sum + c.y) / a.y),
      disc = sum * sum - 4 * product;
    if (disc > EPS) {
      const t = (sum - Math.sqrt(disc)) / 2,
        u = sum - t;
      if (t >= 0 && u <= 1) join(cut(r, t), cut(r, u));
    }
  }
  rows.sort((a, b) => a.x - b.x);
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    for (let j = i + 1; j < rows.length; j++) {
      const b = rows[j];
      if (b.x > a.X + EPS) break;
      if (a.Y + EPS < b.y || b.Y + EPS < a.y) continue;
      const result = segmentsIntersect(a.seg, b.seg, geo);
      if (!result) continue;
      const pairs =
        result.kind === 'tValuePairs'
          ? result.tValuePairs
          : [result.tStart, result.tEnd];
      for (const [t, u] of pairs)
        if (t >= -EPS && t <= 1 + EPS && u >= -EPS && u <= 1 + EPS)
          join(cut(a, clamp(t, 0, 1)), cut(b, clamp(u, 0, 1)));
    }
  }
  const seen = new Set();
  for (const r of rows) {
    r.cuts.sort((a, b) => a.t - b.t);
    for (let i = 1; i < r.cuts.length; i++) {
      const l = r.cuts[i - 1],
        u = r.cuts[i],
        s = section(r.s, l.t, u.t),
        a = alias(l.id),
        b = alias(u.id);
      if (a === b && !cubic(s)) continue;
      const q = [
          a,
          cubic(s) ? xy(s.c1 || s.a) : '',
          cubic(s) ? xy(s.c2 || s.b) : '',
          b,
        ],
        key = [JSON.stringify(q), JSON.stringify(q.reverse())].sort()[0];
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({
        id: JSON.stringify([r.h.edge.id, i - 1]),
        a,
        b,
        c1: s.c1,
        c2: s.c2,
      });
    }
  }
  return graph({
    nodes: [...nodes.values()].filter((n) => alias(n.id) === n.id),
    edges,
  });
}
// Iterative low-link search removes bridges, including ones between two otherwise closed loops.
function bridges(g) {
  const tin = new Map(),
    low = new Map(),
    out = new Set();
  let timer = 0;
  for (const [n] of g.adj) {
    if (tin.has(n)) continue;
    const stack = [{ n, i: 0 }];
    tin.set(n, ++timer);
    low.set(n, timer);
    while (stack.length) {
      const f = stack.at(-1),
        es = g.adj.get(f.n);
      if (f.i === es.length) {
        stack.pop();
        if (f.via) {
          const p = f.via.from;
          if (low.get(f.n) > tin.get(p)) out.add(f.via.edge);
          low.set(p, Math.min(low.get(p), low.get(f.n)));
        }
        continue;
      }
      const e = es[f.i++];
      if (e.edge === f.via?.edge) continue;
      if (tin.has(e.to)) low.set(f.n, Math.min(low.get(f.n), tin.get(e.to)));
      else {
        tin.set(e.to, ++timer);
        low.set(e.to, timer);
        stack.push({ n: e.to, i: 0, via: e });
      }
    }
  }
  return out;
}
function polyPoints(c, tol = 0.08) {
  return segs(c).flatMap((s) =>
    samples(s, tol)
      .slice(0, -1)
      .map((a) => a.p)
  );
}
function area(ps) {
  if (!ps.length) return 0;
  const o = ps[0];
  return (
    ps.reduce((a, p, i) => {
      const q = ps[(i + 1) % ps.length];
      return a + (p.x - o.x) * (q.y - o.y) - (q.x - o.x) * (p.y - o.y);
    }, 0) / 2
  );
}
function inside(ps, p) {
  let hit = false;
  for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
    const a = ps[i],
      b = ps[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    )
      hit = !hit;
  }
  return hit;
}
export function hasPoint(cs, p) {
  let hit = false;
  for (const c of cs) if (c.closed && inside(polyPoints(c), p)) hit = !hit;
  return hit;
}
function sideSample(ps, ar) {
  const ss = ps
    .map((a, i) => ({ a, b: ps[(i + 1) % ps.length] }))
    .sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b));
  for (const { a, b } of ss) {
    const v = sub(b, a),
      m = mix(a, b, 0.5);
    for (let f = 1e-5; f > 1e-13; f /= 10) {
      const p = add(m, mul(pt(-v.y, v.x), f));
      if (inside(ps, p) === ar > 0) return p;
    }
  }
  return ps[0];
}
// Keep persisted paint keys compact even for outlines with thousands of split edges.
const faceKey = (walk) => hashKey(walk.map((v) => v.edge.id));
function hashKey(ids) {
  const text = JSON.stringify(ids.sort());
  let a = 2166136261,
    b = 5381;
  for (let i = 0; i < text.length; i++) {
    a = Math.imul(a ^ text.charCodeAt(i), 16777619);
    b = Math.imul(b, 33) ^ text.charCodeAt(i);
  }
  return `r${ids.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}
// Prefer a point comfortably inside a face. In particular, adding an anchor must retain paint
// even if adaptive sampling of the same cubic produces a slightly different chord sequence.
function faceInterior(loops, fallback) {
  const outer = loops[0];
  let lo = Infinity,
    hi = -Infinity;
  for (const p of outer) {
    lo = Math.min(lo, p.y);
    hi = Math.max(hi, p.y);
  }
  let best = fallback,
    width = 0;
  for (const f of [0.5, 0.25, 0.75, 0.125, 0.875, 0.375, 0.625]) {
    const y = lo + (hi - lo) * f,
      hits = [];
    for (const ps of loops)
      for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
        const a = ps[i],
          b = ps[j];
        if (a.y > y !== b.y > y)
          hits.push(a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y));
      }
    hits.sort((a, b) => a - b);
    for (let i = 1; i < hits.length; i += 2) {
      const w = hits[i] - hits[i - 1];
      if (w > width) {
        width = w;
        best = pt((hits[i] + hits[i - 1]) / 2, y);
      }
    }
  }
  return best;
}
// Large pen/import outlines commonly have one ordered, straight-edge ring. A broad-phase sweep
// proves simplicity before taking the cheap one-face route; crossings and ambiguous contacts
// still use the full planar arrangement. This is not a degree-two => single-face assumption.
const moveHint = new WeakMap();
function makeFace(key, contours, interior) {
  let data;
  return {
    key,
    contours,
    interior,
    get d() {
      return (data ??= contoursData(contours));
    },
  };
}
// All other segments of the base revision were already proved non-intersecting. Only the two
// newly placed sides can introduce a crossing. Fall back on any degenerate/touching case.
function movedSimpleFace(o, { simple, i }) {
  const n = o.nodes,
    N = n.length,
    next = (k) => (k + 1) % N,
    prev = (k) => (k + N - 1) % N;
  if (simple.length !== N || simple.edges !== o.edges) return null;
  const side = (a, b, c) =>
    (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (const k of [prev(i), i, next(i)]) {
    const a = n[prev(k)],
      b = n[k],
      c = n[next(k)];
    if (
      same(a, b) ||
      same(b, c) ||
      (Math.abs(side(a, b, c)) < EPS &&
        (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0)
    )
      return null;
  }
  for (const k of [prev(i), i]) {
    const a = n[k],
      b = n[next(k)],
      x = Math.min(a.x, b.x) - EPS,
      X = Math.max(a.x, b.x) + EPS,
      y = Math.min(a.y, b.y) - EPS,
      Y = Math.max(a.y, b.y) + EPS;
    for (let z = 0; z < N; z++) {
      if (z === k || z === prev(k) || z === next(k)) continue;
      const c = n[z],
        d = n[next(z)];
      if (
        (c.x < x && d.x < x) ||
        (c.x > X && d.x > X) ||
        (c.y < y && d.y < y) ||
        (c.y > Y && d.y > Y)
      )
        continue;
      const l = side(a, b, c),
        r = side(a, b, d),
        u = side(c, d, a),
        v = side(c, d, b);
      if (
        ((l <= EPS && r >= -EPS) || (r <= EPS && l >= -EPS)) &&
        ((u <= EPS && v >= -EPS) || (v <= EPS && u >= -EPS))
      )
        return null;
    }
  }
  const ar = area(n);
  if (Math.abs(ar) < EPS) return null;
  const ns = simple.face.contours[0].nodes.slice();
  ns[simple.positive ? i : N - i - 1] = copy(n[i]);
  if (ar > 0 !== simple.positive) ns.reverse();
  const p = simple.face.interior,
    face = makeFace(
      simple.face.key,
      [{ nodes: ns, closed: true }],
      inside(ns, p) ? p : faceInterior([ns], ns[0])
    );
  return { face, length: N, positive: ar > 0, edges: o.edges };
}
function simpleFace(o) {
  const n = o.nodes,
    edges = o.edges;
  if (!n || n.length < 32 || n.length !== edges?.length) return null;
  const rows = new Array(n.length),
    cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n.length; i++) {
    const j = (i + 1) % n.length,
      e = edges[i],
      a = n[i],
      b = n[j];
    if (e.a !== a.id || e.b !== b.id || e.c1 || e.c2 || same(a, b)) return null;
    const prev = n[(i + n.length - 1) % n.length];
    if (Math.abs(cross(prev, a, b)) < EPS && dot(sub(a, prev), sub(b, a)) < 0)
      return null;
    rows[i] = {
      a,
      b,
      i,
      j,
      x: Math.min(a.x, b.x),
      X: Math.max(a.x, b.x),
      y: Math.min(a.y, b.y),
      Y: Math.max(a.y, b.y),
    };
  }
  rows.sort((a, b) => a.x - b.x);
  for (let k = 0; k < rows.length; k++) {
    const a = rows[k];
    for (let z = k + 1; z < rows.length; z++) {
      const b = rows[z];
      if (b.x > a.X + EPS) break;
      if (b.Y < a.y - EPS || b.y > a.Y + EPS || a.i === b.j || a.j === b.i)
        continue;
      const l = cross(a.a, a.b, b.a),
        r = cross(a.a, a.b, b.b),
        u = cross(b.a, b.b, a.a),
        v = cross(b.a, b.b, a.b);
      if (
        ((l <= EPS && r >= -EPS) || (r <= EPS && l >= -EPS)) &&
        ((u <= EPS && v >= -EPS) || (v <= EPS && u >= -EPS))
      )
        return null;
    }
  }
  const ar = area(n);
  if (Math.abs(ar) < EPS) return null;
  const cn = n.map((p) =>
    p.radius > 0 ? { ...copy(p), radius: p.radius } : copy(p)
  );
  const c = roundContour({ nodes: ar > 0 ? cn : cn.reverse(), closed: true }),
    rounded = c.nodes.some((p) => p.in || p.out),
    ps = rounded ? polyPoints(c) : c.nodes;
  const key = hashKey(edges.map((e) => JSON.stringify([e.id, 0])));
  return {
    face: makeFace(key, [c], faceInterior([ps], ps[0])),
    length: n.length,
    positive: ar > 0,
    edges: cn.some((p) => p.radius > 0) ? null : o.edges,
  };
}
const faceCache = new WeakMap();
export function networkFaces(o) {
  const sig = JSON.stringify([o.nodes, o.edges]),
    cached = faceCache.get(o);
  if (cached?.sig === sig) return cached.list;
  const hint = moveHint.get(o);
  moveHint.delete(o);
  const simple = (hint && movedSimpleFace(o, hint)) || simpleFace(o);
  if (simple) {
    const list = [simple.face];
    faceCache.set(o, { sig, list, simple });
    return list;
  }
  const g = planar(o),
    b = bridges(g),
    order = new Map();
  for (const [id, es] of g.adj) {
    const list = es.filter((h) => !b.has(h.edge));
    for (const h of list) {
      const t = tangent(h.s);
      h.angle = Math.atan2(t.y, t.x);
      const n = sub(evalSeg(h.s, 0.0001), h.s.a);
      h.bend = t.x * n.y - t.y * n.x;
    }
    list.sort((a, b) => a.angle - b.angle || a.bend - b.bend);
    list.forEach((h, i) => (h.slot = i));
    order.set(id, list);
  }
  const bounded = [],
    outer = [],
    used = new Set();
  for (const list of order.values())
    for (const first of list) {
      if (used.has(first)) continue;
      const walk = [];
      let h = first;
      while (!used.has(h)) {
        used.add(h);
        walk.push(h);
        const next = order.get(h.to);
        h = next[(h.twin.slot + next.length - 1) % next.length];
      }
      if (h !== first) continue;
      const c = trailContour(walk, true, g),
        ps = polyPoints(c),
        ar = area(ps);
      if (Math.abs(ar) < 1e-10) continue;
      const region = {
        key: faceKey(walk),
        contours: [c],
        ps,
        ar,
        interior: sideSample(ps, ar),
      };
      (ar > 0 ? bounded : outer).push(region);
    }
  bounded.sort((a, b) => a.ar - b.ar);
  for (const h of outer) {
    const parent = bounded.find((f) => inside(f.ps, h.interior));
    if (parent) parent.contours.push(h.contours[0]);
  }
  const list = bounded.map(({ key, contours, ps, interior }) =>
    makeFace(
      key,
      contours,
      faceInterior(
        [ps, ...contours.slice(1).map((c) => polyPoints(c))],
        interior
      )
    )
  );
  faceCache.set(o, { sig, list });
  return list;
}

const opMap = new Map(
  Object.entries({
    union: 'union',
    subtract: 'difference',
    difference: 'difference',
    intersect: 'intersect',
    intersection: 'intersect',
    exclude: 'xor',
    xor: 'xor',
  })
);
function operand(o) {
  if (o.type === 'group')
    return transformContours(
      booleanContours('union', o.children || []),
      o.matrix
    );
  if (o.type === 'network') {
    const regions = networkFaces(o),
      keys = new Set(
        (o.faces || [])
          .filter((f) => f.fill && f.fill !== 'none')
          .map((f) => f.key)
      );
    const chosen = keys.size ? regions.filter((r) => keys.has(r.key)) : regions;
    return transformContours(
      chosen.flatMap((r) => r.contours),
      o.matrix
    );
  }
  return transformContours(shapeContours(o), o.matrix);
}
function buildShape(cs, linearTolerance) {
  const shape = clip.shape().beginPath();
  for (const c of cs) {
    if (!c.closed || !c.nodes.length) continue;
    const a = c.nodes[0];
    shape.moveTo(a.x, a.y);
    for (const s of segs(c)) {
      if (!cubic(s)) shape.lineTo(s.b.x, s.b.y);
      else if (linearTolerance) {
        for (const { p } of samples(s, linearTolerance).slice(1))
          shape.lineTo(p.x, p.y);
      } else
        shape.bezierCurveTo(
          ...arr(s.c1 || s.a),
          ...arr(s.c2 || s.b),
          ...arr(s.b)
        );
    }
    shape.closePath();
  }
  return shape;
}
function output(shape) {
  const cs = [];
  let nodes;
  shape.output({
    beginPath() {},
    moveTo(x, y) {
      nodes = [pt(x, y)];
      cs.push({ nodes, closed: false });
    },
    lineTo(x, y) {
      nodes.push(pt(x, y));
    },
    bezierCurveTo(x1, y1, x2, y2, x, y) {
      nodes.at(-1).out = pt(x1, y1);
      nodes.push({ x, y, in: pt(x2, y2) });
    },
    closePath() {
      const c = cs.at(-1);
      c.closed = true;
      if (nodes.length > 1 && same(nodes[0], nodes.at(-1))) {
        const n = nodes.pop();
        if (n.in) nodes[0].in = n.in;
      }
    },
  });
  return cs.filter((c) => c.closed && c.nodes.length > 0);
}
// Reattach source cubic intervals to the verified polygonal boundary. The fallback solver
// splits its own chords, so matching a fixed chord and its two parameters is unambiguous.
// Adjacent matches collapse back to one de Casteljau subcurve. Keep the polygon solver's
// exact shared endpoints at intersections, translated controls preserving endpoint tangents.
function recoverCurves(reference, operands, tol) {
  const chords = new Map(),
    epsilon = Math.max(1e-10, tol * 1e-4);
  const key = (p) =>
    `${Math.round(p.x / epsilon)},${Math.round(p.y / epsilon)}`;
  for (const set of operands)
    for (const c of set)
      for (const s of segs(c)) {
        if (!cubic(s)) continue;
        const a = samples(s, tol);
        for (let i = 1; i < a.length; i++) {
          const u = a[i - 1],
            v = a[i],
            h = { s, u, v };
          for (const p of [u.p, v.p]) {
            const k = key(p),
              ls = chords.get(k);
            if (ls) ls.push(h);
            else chords.set(k, [h]);
          }
        }
      }
  const none = [];
  function hit(a, b) {
    const u = chords.get(key(a)) || none,
      v = chords.get(key(b)) || none;
    for (const list of [u, v])
      for (const h of list) {
        const p = h.u.p,
          q = h.v.p,
          d = sub(q, p),
          l = dot(d, d);
        if (l <= epsilon * epsilon) continue;
        const at = (t) => dot(sub(t, p), d) / l,
          lo = at(a),
          hi = at(b),
          e = epsilon / Math.sqrt(l);
        if (
          Math.min(lo, hi) < -e ||
          Math.max(lo, hi) > 1 + e ||
          dist(a, mix(p, q, lo)) > epsilon ||
          dist(b, mix(p, q, hi)) > epsilon
        )
          continue;
        const t = (f) => h.u.t + clamp(f, 0, 1) * (h.v.t - h.u.t);
        return { a, b, s: h.s, l: t(lo), r: t(hi) };
      }
    return { a, b };
  }
  const join = (p, q) =>
    p.s &&
    p.s === q.s &&
    Math.abs(p.r - q.l) < 1e-8 &&
    (p.r - p.l) * (q.r - q.l) > 0;
  return reference.map((c) => {
    const n = c.nodes,
      N = n.length;
    if (N < 2) return c;
    const parts = n.map((p, i) => hit(p, n[(i + 1) % N]));
    let first = 0;
    while (first < N && join(parts[(first + N - 1) % N], parts[first])) first++;
    if (first === N) return c;
    const out = [];
    for (let i = 0; i < N; ) {
      const p = parts[(first + i++) % N];
      let end = p;
      while (i < N && join(end, parts[(first + i) % N]))
        end = parts[(first + i++) % N];
      if (!p.s) {
        out.push(curve(p.a, end.b));
        continue;
      }
      const l = p.l,
        r = end.r,
        s = r >= l ? section(p.s, l, r) : rev(section(p.s, r, l));
      out.push(
        curve(
          p.a,
          end.b,
          add(s.c1 || s.a, sub(p.a, s.a)),
          add(s.c2 || s.b, sub(end.b, s.b))
        )
      );
    }
    return contour(out, true);
  });
}
export function booleanContours(op, objects) {
  const method = opMap.get(op);
  if (!method) throw new RangeError(`Unknown boolean operation: ${op}`);
  const cs = objects.filter((o) => o && o.visible !== false).map(operand);
  if (!cs.length) return [];
  function run(linear) {
    let s = buildShape(cs[0], linear);
    for (let i = 1; i < cs.length; i++)
      s = s.combine(buildShape(cs[i], linear))[method]();
    return output(s);
  }
  // The upstream cubic sweep can finish without throwing yet omit a whole boundary
  // (notably a ring crossing a filleted rectangle). Verify its *geometry*, not just its
  // return status, against a separate sweep of bounded-error straight segments.
  const curved = cs.some((set) =>
    set.some((c) => c.nodes.some((p) => p.in || p.out))
  );
  if (!curved) return run(0);
  let x = Infinity,
    y = Infinity,
    X = -Infinity,
    Y = -Infinity;
  for (const set of cs)
    for (const c of set)
      for (const n of c.nodes)
        for (const p of [n, n.in, n.out])
          if (p) {
            x = Math.min(x, p.x);
            y = Math.min(y, p.y);
            X = Math.max(X, p.x);
            Y = Math.max(Y, p.y);
          }
  const tol = clamp(Math.max(X - x, Y - y) / 10000, 0.0001, 0.04);
  let exact;
  try {
    exact = run(0);
  } catch {
    return recoverCurves(run(tol), cs, tol);
  }
  const reference = run(tol);
  if (exact.length !== reference.length)
    return recoverCurves(reference, cs, tol);
  function stats(list) {
    return list
      .map((c) => {
        const ps = c.nodes.some((p) => p.in || p.out)
          ? polyPoints(c, tol)
          : c.nodes;
        let l = 0,
          x = Infinity,
          y = Infinity,
          X = -Infinity,
          Y = -Infinity;
        for (let i = 0; i < ps.length; i++) {
          const p = ps[i];
          l += dist(p, ps[(i + 1) % ps.length]);
          x = Math.min(x, p.x);
          X = Math.max(X, p.x);
          y = Math.min(y, p.y);
          Y = Math.max(Y, p.y);
        }
        return { a: area(ps), l, x, X, y, Y };
      })
      .sort((a, b) => a.a - b.a);
  }
  const a = stats(exact),
    b = stats(reference);
  for (let i = 0; i < a.length; i++) {
    const u = a[i],
      v = b[i];
    if (
      Math.abs(u.a - v.a) > 2 * tol * (u.l + v.l) ||
      ['x', 'X', 'y', 'Y'].some((k) => Math.abs(u[k] - v[k]) > 4 * tol)
    )
      return recoverCurves(reference, cs, tol);
  }
  return exact;
}
const boolCache = new WeakMap();
export function shapeContours(o) {
  if (!o || o.visible === false) return [];
  const x = num(o.x),
    y = num(o.y),
    w = num(o.width),
    h = num(o.height);
  switch (o.type) {
    case 'rect':
    case 'rectangle':
    case 'frame':
      return rect(o, x, y, w, h);
    case 'ellipse':
      return ellipse(o, x, y, w, h);
    case 'star':
    case 'polygon':
      return polygon(o, x, y, w, h);
    case 'network':
      return strokes(o);
    case 'group':
      return (o.children || []).flatMap((operandChild) =>
        transformContours(shapeContours(operandChild), operandChild.matrix)
      );
    case 'boolean':
    case 'bool': {
      const op = o.op || o.operation || 'union',
        children = o.children || [],
        sig = JSON.stringify([op, children]),
        last = boolCache.get(o);
      if (last?.sig === sig) return last.cs;
      const cs = booleanContours(op, children);
      boolCache.set(o, { sig, cs });
      return cs;
    }
    case 'path':
    case 'compound':
      return (
        o.contours ||
        o.paths || [{ nodes: o.nodes || [], closed: !!o.closed }]
      ).map(roundContour);
    default:
      return [];
  }
}
export function pathData(o) {
  return contoursData(shapeContours(o));
}
// Bake the object's local editable geometry, leaving its own affine matrix/style intact.
export function flattenObject(o) {
  const contours = structuredClone(shapeContours(o)),
    result = { type: 'path' };
  for (const k of [
    'id',
    'name',
    'matrix',
    'style',
    'visible',
    'locked',
    'opacity',
  ])
    if (o[k] !== undefined) result[k] = structuredClone(o[k]);
  if (contours.length === 1) Object.assign(result, contours[0]);
  else result.contours = contours;
  return result;
}

export function bendEdge(o, id, t, p) {
  const r = lookup(o, id);
  if (!r || t <= EPS || t >= 1 - EPS) return false;
  const { s, e } = r,
    c1 = cubic(s) ? s.c1 || s.a : mix(s.a, s.b, 1 / 3),
    c2 = cubic(s) ? s.c2 || s.b : mix(s.a, s.b, 2 / 3);
  const d = sub(p, evalSeg(s, t)),
    w1 = 3 * (1 - t) ** 2 * t,
    w2 = 3 * (1 - t) * t * t,
    k = w1 * w1 + w2 * w2;
  invalidateNetwork(o);
  e.c1 = add(c1, mul(d, w1 / k));
  e.c2 = add(c2, mul(d, w2 / k));
  return true;
}
