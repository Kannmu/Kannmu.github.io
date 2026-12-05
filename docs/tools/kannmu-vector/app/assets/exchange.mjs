// Local interchange boundary: never attach source XML, CSS, URLs, or arbitrary JSON to the editor.
import {
  pathData,
  shapeContours,
  contoursData,
  networkFaces,
} from './geometry.mjs';
import {
  appearance,
  strokeAlign,
  arrowheadData,
  networkFillFaces,
  BLEND_MODES as blends,
  MAX_PAINT_LAYERS,
} from './appearance.mjs';

const NS = 'http://www.w3.org/2000/svg',
  I = [1, 0, 0, 1, 0, 0];
const MAX_INPUT = 12 * 1024 * 1024,
  MAX_ITEMS = 200000,
  MAX_DEPTH = 64;
const NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
const fail = (message) => {
  throw new Error(message);
};
function num(v, fallback = 0) {
  if (v == null || v === '') return fallback;
  if (
    !['number', 'string'].includes(typeof v) ||
    !Number.isFinite(+v) ||
    Math.abs(+v) > 1e9
  )
    fail('Coordinate outside supported range');
  return +v;
}
const fmt = (v) =>
  num(v)
    .toFixed(7)
    .replace(/(?:\.0+|(\.\d*?[1-9])0+)$/, '$1')
    .replace(/^-0$/, '0');
const pt = (x, y) => ({ x, y });
const point = (p) => pt(num(p.x), num(p.y));
const apply = ([a, b, c, d, e, f], p) =>
  pt(num(a * p.x + c * p.y + e), num(b * p.x + d * p.y + f));
const mul = ([a, b, c, d, e, f], [g, h, i, j, k, l]) =>
  [
    a * g + c * h,
    b * g + d * h,
    a * i + c * j,
    b * i + d * j,
    a * k + c * l + e,
    b * k + d * l + f,
  ].map((v) => num(v));
const same = (a, b) => a.x === b.x && a.y === b.y;
const escapeXML = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&apos;',
      })[c]
  );
const safeText = (s, max = 256) =>
  typeof s === 'string'
    ? s
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
        .slice(0, max)
    : '';
const list = (v, max = MAX_ITEMS) =>
  Array.isArray(v) && v.length <= max ? v : fail('Invalid or oversized list');
const oneOf = (v, choices, def) => (choices.includes(v) ? v : def);
const matrix = (m) =>
  m == null
    ? [...I]
    : list(m, 6).length === 6
      ? m.map((v) => num(v))
      : fail('Invalid matrix');
const cap = (v) => Math.max(0, Math.min(1, num(v, 1)));
const uid = () =>
  'kv-' +
  (globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${(++uid.counter).toString(36)}`);
uid.counter = 0;

// A streaming scanner handles adjacent negative numbers, exponents, and single-digit arc flags.
function scanner(s) {
  let i = 0;
  const skip = () => {
    while (i < s.length && /[\s,]/.test(s[i])) i++;
  };
  return {
    peek() {
      skip();
      return s[i];
    },
    take() {
      skip();
      return s[i++];
    },
    number() {
      skip();
      NUMBER.lastIndex = i;
      const m = NUMBER.exec(s);
      if (!m) fail('Invalid SVG number');
      i = NUMBER.lastIndex;
      return num(m[0]);
    },
    flag() {
      skip();
      const c = s[i++];
      return c === '0' ? 0 : c === '1' ? 1 : fail('Invalid arc flag');
    },
  };
}
function numbers(s, max = MAX_ITEMS) {
  const r = scanner(s || ''),
    a = [];
  while (r.peek()) {
    if (a.length >= max) fail('Too many numbers');
    a.push(r.number());
  }
  return a;
}
export function parseTransform(s = '') {
  let m = [...I],
    i = 0,
    n = 0;
  const rx = /[\s,]*([a-zA-Z]+)\s*\(([^()]*)\)/y;
  while (i < s.length && s.slice(i).trim()) {
    rx.lastIndex = i;
    const a = rx.exec(s);
    if (!a || ++n > 256) fail('Invalid SVG transform');
    i = rx.lastIndex;
    const v = numbers(a[2], 6),
      [x, y, z] = v,
      angle = (x * Math.PI) / 180,
      c = Math.cos(angle),
      t = Math.sin(angle);
    let b;
    switch (a[1]) {
      case 'matrix':
        if (v.length === 6) b = v;
        break;
      case 'translate':
        if (v.length === 1 || v.length === 2) b = [1, 0, 0, 1, x, y ?? 0];
        break;
      case 'scale':
        if (v.length === 1 || v.length === 2) b = [x, 0, 0, y ?? x, 0, 0];
        break;
      case 'rotate':
        if (v.length === 1 || v.length === 3)
          b = [
            c,
            t,
            -t,
            c,
            (y || 0) * (1 - c) + (z || 0) * t,
            (z || 0) * (1 - c) - (y || 0) * t,
          ];
        break;
      case 'skewX':
        if (v.length === 1) b = [1, 0, Math.tan(angle), 1, 0, 0];
        break;
      case 'skewY':
        if (v.length === 1) b = [1, Math.tan(angle), 0, 1, 0, 0];
        break;
    }
    if (!b) fail('Unsupported SVG transform');
    m = mul(m, b);
  }
  return m;
}
function arcTo(p, q, rx, ry, degrees, large, sweep, curve, line) {
  if (same(p, q)) return;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (!rx || !ry) {
    line(q);
    return;
  }
  const a = (degrees * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    dx = (p.x - q.x) / 2,
    dy = (p.y - q.y) / 2;
  const x = c * dx + s * dy,
    y = -s * dx + c * dy,
    scale = Math.max(1, Math.hypot(x / rx, y / ry));
  rx *= scale;
  ry *= scale;
  const h = (x / rx) ** 2 + (y / ry) ** 2,
    k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (1 - h) / h));
  const cx = (k * rx * y) / ry,
    cy = (-k * ry * x) / rx,
    ox = c * cx - s * cy + (p.x + q.x) / 2,
    oy = s * cx + c * cy + (p.y + q.y) / 2;
  const start = Math.atan2((y - cy) / ry, (x - cx) / rx),
    end = Math.atan2((-y - cy) / ry, (-x - cx) / rx);
  let delta = end - start;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  const steps = Math.ceil(Math.abs(delta) / (Math.PI / 2));
  const pos = (t) =>
    pt(
      ox + c * rx * Math.cos(t) - s * ry * Math.sin(t),
      oy + s * rx * Math.cos(t) + c * ry * Math.sin(t)
    );
  const deriv = (t) =>
    pt(
      -c * rx * Math.sin(t) - s * ry * Math.cos(t),
      -s * rx * Math.sin(t) + c * ry * Math.cos(t)
    );
  for (let i = 0; i < steps; i++) {
    const t = start + (delta * i) / steps,
      u = start + (delta * (i + 1)) / steps,
      f = (4 / 3) * Math.tan((u - t) / 4),
      v = pos(t),
      w = pos(u),
      d = deriv(t),
      e = deriv(u);
    curve(
      pt(v.x + f * d.x, v.y + f * d.y),
      pt(w.x - f * e.x, w.y - f * e.y),
      i === steps - 1 ? q : w
    );
  }
}
export function parsePath(s = '') {
  if (typeof s !== 'string' || s.length > MAX_INPUT) fail('Invalid path data');
  const r = scanner(s),
    contours = [];
  let cmd = '',
    prev = '',
    p = pt(0, 0),
    sub = null,
    control = null,
    n = 0;
  const start = (q) => {
    sub = { nodes: [q], closed: false };
    contours.push(sub);
    p = q;
  };
  const line = (q) => {
    sub.nodes.push(q);
    p = q;
  };
  const curve = (a, b, q) => {
    p.out = a;
    q.in = b;
    line(q);
  };
  const reflect = (a) => pt(2 * p.x - a.x, 2 * p.y - a.y);
  while (r.peek()) {
    if (++n > MAX_ITEMS) fail('Too many path segments');
    if (/[a-z]/i.test(r.peek())) cmd = r.take();
    else if (!cmd) fail('Expected path command');
    const c = cmd.toUpperCase(),
      rel = cmd !== c,
      read = () =>
        pt(
          num(r.number() + (rel ? p.x : 0)),
          num(r.number() + (rel ? p.y : 0))
        );
    if (!sub && c !== 'M') fail('Path must begin with moveto');
    if (sub?.closed && c !== 'M' && c !== 'Z') start(point(p));
    if (c === 'M') {
      start(read());
      cmd = rel ? 'l' : 'L';
    } else if (c === 'Z') {
      sub.closed = true;
      const first = sub.nodes[0],
        last = sub.nodes.at(-1);
      if (sub.nodes.length > 1 && same(first, last)) {
        if (last.in) first.in = last.in;
        sub.nodes.pop();
      }
      p = first;
      cmd = '';
    } else if (c === 'L') line(read());
    else if (c === 'H') line(pt(num(r.number() + (rel ? p.x : 0)), p.y));
    else if (c === 'V') line(pt(p.x, num(r.number() + (rel ? p.y : 0))));
    else if (c === 'C' || c === 'S') {
      const a =
          c === 'C'
            ? read()
            : ['C', 'S'].includes(prev)
              ? reflect(control)
              : point(p),
        b = read(),
        q = read();
      curve(a, b, q);
      control = b;
    } else if (c === 'Q' || c === 'T') {
      const a =
          c === 'Q'
            ? read()
            : ['Q', 'T'].includes(prev)
              ? reflect(control)
              : point(p),
        q = read();
      curve(
        pt((p.x + 2 * a.x) / 3, (p.y + 2 * a.y) / 3),
        pt((q.x + 2 * a.x) / 3, (q.y + 2 * a.y) / 3),
        q
      );
      control = a;
    } else if (c === 'A') {
      const rx = r.number(),
        ry = r.number(),
        degrees = r.number(),
        large = r.flag(),
        sweep = r.flag(),
        q = read();
      arcTo(p, q, rx, ry, degrees, large, sweep, curve, line);
    } else fail('Unknown SVG path command');
    prev = c;
  }
  return contours;
}

// Color tokens cannot reference CSS variables, paint servers or external resources.
function color(s, fallback = '#000000') {
  if (typeof s !== 'string') return fallback;
  s = s.trim().toLowerCase();
  if (s === 'none' || s === 'transparent') return s;
  if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(s)) return s;
  if (
    !/^(?:[a-z]{1,24}|(?:rgba?|hsla?)\([\d.,%+\-/\s]+\))$/.test(s) ||
    /^(inherit|initial|unset|revert|currentcolor)$/.test(s)
  )
    return fallback;
  if (typeof document !== 'undefined') {
    const ctx = (color.ctx ??= document
      .createElement('canvas')
      .getContext('2d'));
    if (ctx) {
      ctx.fillStyle = '#010203';
      ctx.fillStyle = s;
      const a = ctx.fillStyle;
      ctx.fillStyle = '#030201';
      ctx.fillStyle = s;
      return ctx.fillStyle === a ? a : fallback;
    }
  }
  return /^(red|green|blue|black|white|yellow|gray|grey|orange|purple|pink)$/.test(
    s
  )
    ? s
    : fallback;
}
function paint(p, fallback) {
  if (!p || typeof p !== 'object') return color(p, fallback);
  if (p.type !== 'linear' && p.type !== 'radial') return fallback;
  const g = {
    type: p.type,
    stops: list(p.stops, 256).map((s) => ({
      offset: cap(s.offset),
      color: color(s.color),
      ...(s.opacity != null ? { opacity: cap(s.opacity) } : {}),
    })),
  };
  for (const k of g.type === 'linear'
    ? ['x1', 'y1', 'x2', 'y2']
    : ['cx', 'cy', 'r', 'fx', 'fy'])
    if (p[k] != null) g[k] = num(p[k]);
  if (g.type === 'linear') {
    g.x1 = num(g.x1);
    g.y1 = num(g.y1);
    g.x2 = num(g.x2, 1);
    g.y2 = num(g.y2);
  }
  if (g.type === 'radial') {
    g.cx = num(g.cx);
    g.cy = num(g.cy);
    g.r = Math.max(0, num(g.r));
    if (p.matrix) g.matrix = matrix(p.matrix);
  }
  if (!g.stops.length) return fallback;
  return g;
}
function style(s = {}) {
  const r = {
    fill: paint(s.fill, '#000000'),
    stroke: paint(s.stroke, 'none'),
    strokeWidth: Math.max(0, num(s.strokeWidth, 1)),
    opacity: cap(s.opacity),
    lineCap: oneOf(s.lineCap, ['round', 'square', 'butt'], 'butt'),
    lineJoin: oneOf(s.lineJoin, ['round', 'bevel', 'miter'], 'miter'),
  };
  if (s.dash != null) {
    const a =
      typeof s.dash === 'string'
        ? numbers(s.dash === 'none' ? '' : s.dash, 128)
        : list(s.dash, 128).map((v) => num(v));
    if (a.some((x) => x > 0) && a.every((x) => x >= 0)) r.dash = a;
  }
  for (const k of ['fillOpacity', 'strokeOpacity'])
    if (s[k] != null) r[k] = cap(s[k]);
  if (s.dashOffset != null) r.dashOffset = num(s.dashOffset);
  if (s.fillRule)
    r.fillRule = oneOf(s.fillRule, ['evenodd', 'nonzero'], 'nonzero');
  if (s.lineCap === 'arrow') r.lineCap = 'arrow';
  if (s.blendMode) r.blendMode = oneOf(s.blendMode, blends, 'normal');
  if (s.strokeAlign)
    r.strokeAlign = oneOf(
      s.strokeAlign,
      ['inside', 'center', 'outside'],
      'center'
    );
  if (s.miterLimit != null) r.miterLimit = Math.max(1, num(s.miterLimit));
  const entry = (item, stroke) => {
    const a = {
      paint: paint(item.paint, stroke ? 'none' : '#000000'),
      opacity: cap(item.opacity),
      enabled: item.enabled !== false,
    };
    if (stroke) {
      a.width = Math.max(0, num(item.width, r.strokeWidth));
      a.align = oneOf(item.align, ['inside', 'center', 'outside'], 'center');
      a.lineCap = oneOf(
        item.lineCap,
        ['round', 'square', 'butt', 'arrow'],
        r.lineCap
      );
      a.lineJoin = oneOf(
        item.lineJoin,
        ['round', 'miter', 'bevel'],
        r.lineJoin
      );
      a.miterLimit = Math.max(1, num(item.miterLimit, r.miterLimit ?? 4));
      a.dash = list(item.dash ?? [], 128).map((v) => Math.max(0, num(v)));
      a.dashOffset = num(item.dashOffset);
    }
    return a;
  };
  if (s.fills != null)
    r.fills = list(s.fills, MAX_PAINT_LAYERS).map((v) => entry(v, false));
  if (s.strokes != null)
    r.strokes = list(s.strokes, MAX_PAINT_LAYERS).map((v) => entry(v, true));
  return r;
}
const safeId = (v) =>
  typeof v === 'string' &&
  /^[\w:-]{1,100}$/.test(v) &&
  !['__proto__', 'constructor', 'prototype'].includes(v);
function idKeeper() {
  const used = new Set();
  return (v) => {
    const id = safeId(v) && !used.has(v) ? v : uid();
    used.add(id);
    return id;
  };
}
// Unlike labels made from arbitrary imported SVG, persisted editor data must not be truncated.
// A face key is an opaque topology identifier, not display text; changing one character loses its paint.
function projectText(value = '') {
  if (
    typeof value !== 'string' ||
    value.length > MAX_INPUT ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ud800-\udfff\ufffe\uffff]/u.test(
      value
    )
  )
    fail('Invalid or oversized project string');
  return value;
}
function exceedsFileLimit(s) {
  return (
    s.length > MAX_INPUT ||
    (s.length > MAX_INPUT / 3 && new Blob([s]).size > MAX_INPUT)
  );
}
function validDoc(d) {
  if (d?.version !== 1 || !Array.isArray(d.layers) || !d.layers.length)
    fail('Unsupported project version or missing layers');
  let budget = MAX_ITEMS;
  const id = idKeeper(),
    count = () => {
      if (--budget < 0) fail('Project too large');
    };
  const node = (n) => {
    count();
    const p = point(n);
    for (const k of ['in', 'out']) if (n[k]) p[k] = point(n[k]);
    if (n.radius != null) p.radius = Math.max(0, num(n.radius));
    if (n.mode)
      p.mode = oneOf(
        n.mode,
        ['mirror', 'angle', 'corner', 'independent'],
        'corner'
      );
    if (n.id != null) p.id = safeId(n.id) ? n.id : fail('Invalid node ID');
    return p;
  };
  const contour = (c) => ({
    nodes: list(c.nodes).map(node),
    closed: c.closed === true,
  });
  function obj(o, depth = 0) {
    count();
    if (!o || depth > MAX_DEPTH) fail('Invalid project object');
    const t = o.type,
      r = {
        id: id(o.id),
        type: t,
        name: projectText(o.name),
        matrix: matrix(o.matrix),
        style: style(o.style),
      };
    for (const k of ['visible', 'locked'])
      if (typeof o[k] === 'boolean') r[k] = o[k];
    if (t === 'path' || t === 'compound') {
      if (t === 'compound') r.paths = list(o.paths).map(contour);
      else if (o.contours) r.contours = list(o.contours).map(contour);
      else Object.assign(r, contour(o));
    } else if (t === 'group' || t === 'boolean') {
      r.children = list(o.children).map((c) => obj(c, depth + 1));
      if (t === 'boolean')
        r.op = oneOf(
          o.op,
          ['union', 'subtract', 'intersect', 'exclude'],
          'union'
        );
    } else if (t === 'network') {
      r.nodes = list(o.nodes).map(node);
      const ids = new Set(r.nodes.map((p) => p.id)),
        edgeIds = new Set();
      if (ids.size !== r.nodes.length || r.nodes.some((n) => !safeId(n.id)))
        fail('Invalid network node ID');
      r.edges = list(o.edges).map((e) => {
        count();
        if (!ids.has(e.a) || !ids.has(e.b)) fail('Unknown network node');
        if (!safeId(e.id) || edgeIds.has(e.id)) fail('Invalid network edge ID');
        edgeIds.add(e.id);
        const q = { id: e.id, a: e.a, b: e.b };
        for (const k of ['c1', 'c2']) if (e[k]) q[k] = point(e[k]);
        return q;
      });
      r.faces = list(o.faces ?? []).map((f) => ({
        key:
          typeof f.key === 'string' && f.key.length
            ? projectText(f.key)
            : fail('Missing network face key'),
        fill: paint(f.fill, 'none'),
        ...(typeof f.appearance === 'boolean'
          ? { appearance: f.appearance }
          : {}),
      }));
    } else if (
      ['rect', 'frame', 'ellipse', 'polygon', 'star', 'text'].includes(t)
    ) {
      for (const k of [
        'x',
        'y',
        'width',
        'height',
        'startAngle',
        'endAngle',
        'innerRadius',
        'sides',
        'points',
        'fontSize',
        'rotation',
        'radius',
      ])
        if (o[k] != null) r[k] = num(o[k]);
      if (o.radii) r.radii = list(o.radii, 4).map((v) => num(v));
      if (o.arcMode)
        r.arcMode = oneOf(o.arcMode, ['arc', 'sector', 'ring'], 'arc');
      if (t === 'text') {
        r.text = projectText(o.text);
        r.fontFamily = font(o.fontFamily);
        if (o.fontWeight) r.fontWeight = weight(o.fontWeight);
        if (o.fontStyle)
          r.fontStyle = oneOf(
            o.fontStyle,
            ['normal', 'italic', 'oblique'],
            'normal'
          );
        if (o.textAnchor)
          r.textAnchor = oneOf(
            o.textAnchor,
            ['start', 'middle', 'end'],
            'start'
          );
      }
    } else fail('Unknown project object type');
    return r;
  }
  const w = num(d.width),
    h = num(d.height);
  if (w <= 0 || h <= 0) fail('Invalid artboard size');
  return {
    version: 1,
    name: projectText(d.name),
    width: w,
    height: h,
    layers: list(d.layers, 4096).map((l) => ({
      id: id(l.id),
      name: projectText(l.name),
      visible: l.visible !== false,
      locked: l.locked === true,
      objects: list(l.objects).map((o) => obj(o)),
    })),
  };
}
const font = (f) =>
  typeof f === 'string' && /^[\p{L}\p{N} ,_-]{1,160}$/u.test(f)
    ? f
    : 'sans-serif';
const weight = (f) =>
  /^(?:bold|normal|[1-9]00)$/.test(String(f)) ? String(f) : 'normal';
const lengths = {
  px: 1,
  pt: 96 / 72,
  pc: 16,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
  q: 96 / 101.6,
};
function length(s, def = 0, basis = 0) {
  if (s == null || s === '') return def;
  const m =
    /^\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|pt|pc|in|cm|mm|q|%)?\s*$/i.exec(
      s
    );
  if (!m) fail('Unsupported SVG length');
  return num(
    +m[1] * (m[2] === '%' ? basis / 100 : (lengths[m[2]?.toLowerCase()] ?? 1))
  );
}
function attrs(el) {
  const a = Object.create(null);
  for (const v of el.attributes) if (!v.namespaceURI) a[v.localName] = v.value;
  for (const part of (a.style || '').split(';')) {
    const i = part.indexOf(':');
    if (i > 0)
      a[part.slice(0, i).trim().toLowerCase()] = part.slice(i + 1).trim();
  }
  return a;
}
function viewport(v, w, h, aspect = '') {
  const [x, y, vw, vh] = v;
  if (v.length !== 4 || vw <= 0 || vh <= 0) fail('Invalid viewBox');
  const [align = 'xMidYMid', mode = 'meet'] = aspect
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  let sx = w / vw,
    sy = h / vh,
    tx = 0,
    ty = 0;
  if (align !== 'none') {
    sx = sy = mode === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
    tx =
      (w - vw * sx) *
      (align.includes('xMax') ? 1 : align.includes('xMid') ? 0.5 : 0);
    ty =
      (h - vh * sy) *
      (align.includes('YMax') ? 1 : align.includes('YMid') ? 0.5 : 0);
  }
  return [sx, 0, 0, sy, tx - x * sx, ty - y * sy];
}
function primitive(el, a, w, h) {
  const X = (k, d = 0) => length(a[k], d, w),
    Y = (k, d = 0) => length(a[k], d, h),
    tag = el.localName;
  if (tag === 'path') return parsePath(a.d || '');
  if (tag === 'line')
    return [
      { nodes: [pt(X('x1'), Y('y1')), pt(X('x2'), Y('y2'))], closed: false },
    ];
  if (tag === 'polyline' || tag === 'polygon') {
    const v = numbers(a.points);
    if (v.length % 2) fail('Invalid polygon points');
    const nodes = [];
    for (let i = 0; i < v.length; i += 2) nodes.push(pt(v[i], v[i + 1]));
    return [{ nodes, closed: tag === 'polygon' }];
  }
  if (tag === 'rect') {
    const x = X('x'),
      y = Y('y'),
      width = X('width'),
      height = Y('height');
    if (width <= 0 || height <= 0) return [];
    const rx = Math.min(width / 2, Math.max(0, X('rx', Y('ry')))),
      ry = Math.min(height / 2, Math.max(0, Y('ry', X('rx'))));
    if (!rx || !ry)
      return [
        {
          nodes: [
            pt(x, y),
            pt(x + width, y),
            pt(x + width, y + height),
            pt(x, y + height),
          ],
          closed: true,
        },
      ];
    return parsePath(
      `M${x + rx} ${y}H${x + width - rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${height - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - width}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - height}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`
    );
  }
  const x = X('cx'),
    y = Y('cy'),
    rx =
      tag === 'circle'
        ? length(a.r, 0, Math.hypot(w, h) / Math.SQRT2)
        : X('rx'),
    ry = tag === 'circle' ? rx : Y('ry');
  return rx <= 0 || ry <= 0
    ? []
    : parsePath(
        `M${x + rx} ${y}a${rx} ${ry} 0 1 1 ${-2 * rx} 0a${rx} ${ry} 0 1 1 ${2 * rx} 0Z`
      );
}
function bounds(cs) {
  const low = [Infinity, Infinity],
    high = [-Infinity, -Infinity];
  for (const { nodes, closed } of cs)
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i],
        q = nodes[(i + 1) % nodes.length];
      for (const [j, key] of ['x', 'y'].entries()) {
        const a = p[key];
        low[j] = Math.min(low[j], a);
        high[j] = Math.max(high[j], a);
        if ((!closed && i === nodes.length - 1) || (!p.out && !q.in)) continue;
        const b = (p.out ?? p)[key],
          c = (q.in ?? q)[key],
          d = q[key],
          A = -a + 3 * b - 3 * c + d,
          B = 2 * (a - 2 * b + c),
          C = b - a,
          D = B * B - 4 * A * C;
        const roots =
          Math.abs(A) < 1e-14
            ? B
              ? [-C / B]
              : []
            : D >= 0
              ? [(-B + Math.sqrt(D)) / (2 * A), (-B - Math.sqrt(D)) / (2 * A)]
              : [];
        for (const t of roots)
          if (t > 0 && t < 1) {
            const u = 1 - t,
              v =
                u * u * u * a +
                3 * u * u * t * b +
                3 * u * t * t * c +
                t * t * t * d;
            low[j] = Math.min(low[j], v);
            high[j] = Math.max(high[j], v);
          }
      }
    }
  return [low[0], low[1], high[0] - low[0], high[1] - low[1]];
}
// Linear gradients transform as covectors: simply moving both endpoints skews colors under shear.
function gradientMatrix(g, m) {
  if (!g || typeof g !== 'object') return g;
  if (g.type === 'radial') {
    const t = mul(m, g.matrix ?? I),
      a = Math.hypot(t[0], t[1]),
      b = Math.hypot(t[2], t[3]);
    if (
      Math.abs(a - b) > 1e-8 * Math.max(a, b, 1) ||
      Math.abs(t[0] * t[2] + t[1] * t[3]) > 1e-8 * Math.max(a * b, 1)
    )
      return { ...g, matrix: t };
    const c = apply(t, pt(g.cx, g.cy)),
      f = apply(t, pt(g.fx ?? g.cx, g.fy ?? g.cy)),
      r = { ...g, cx: c.x, cy: c.y, r: num(g.r * a) };
    delete r.matrix;
    if (g.fx != null || g.fy != null) {
      r.fx = f.x;
      r.fy = f.y;
    }
    return r;
  }
  const p = apply(m, pt(g.x1, g.y1)),
    dx = g.x2 - g.x1,
    dy = g.y2 - g.y1,
    det = m[0] * m[3] - m[1] * m[2];
  let q = apply(m, pt(g.x2, g.y2));
  if (det !== 0 && (dx || dy)) {
    const x = (m[3] * dx - m[1] * dy) / det,
      y = (m[0] * dy - m[2] * dx) / det,
      k = (dx * dx + dy * dy) / (x * x + y * y);
    q = pt(p.x + x * k, p.y + y * k);
  }
  return { ...g, x1: p.x, y1: p.y, x2: q.x, y2: q.y };
}
const styleKeys = [
  'fill',
  'stroke',
  'stroke-width',
  'fill-opacity',
  'stroke-opacity',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'fill-rule',
  'color',
  'visibility',
  'font-size',
  'font-family',
  'font-style',
  'font-weight',
  'text-anchor',
];
export function importSVG(source) {
  if (typeof source !== 'string' || exceedsFileLimit(source))
    fail('SVG file exceeds import limit');
  if (/<!\s*(?:doctype|entity)\b/i.test(source) || /<\?(?!xml\s)/i.test(source))
    fail('External XML declarations are not supported');
  const xml = new DOMParser().parseFromString(source, 'image/svg+xml'),
    root = xml.documentElement;
  if (
    root.localName !== 'svg' ||
    (root.namespaceURI && root.namespaceURI !== NS) ||
    xml.getElementsByTagName('parsererror').length
  )
    fail('Invalid SVG document');
  const meta = Array.from(root.children).find(
    (el) =>
      el.localName === 'metadata' &&
      el.getAttribute('id') === 'kannmu-vector-project'
  );
  if (meta) {
    if (meta.children.length) fail('Invalid project metadata');
    return {
      document: validDoc(JSON.parse(meta.textContent)),
      isProject: true,
      warnings: [],
    };
  }
  const warnings = new Set(),
    warn = (s) => warnings.add(s),
    a = attrs(root),
    v = a.viewBox ? numbers(a.viewBox, 4) : null;
  const w = length(a.width, v?.[2] ?? 300, v?.[2] ?? 300),
    h = length(a.height, v?.[3] ?? 150, v?.[3] ?? 150);
  if (w <= 0 || h <= 0) fail('Invalid artboard size');
  const vw = v?.[2] ?? w,
    vh = v?.[3] ?? h,
    gradients = new Map(),
    refs = new Map(),
    visiting = new Set(),
    objs = [];
  let budget = MAX_ITEMS,
    visits = 0;
  const all = xml.getElementsByTagName('*');
  if (all.length > 25000) fail('Too many SVG elements');
  for (const el of all) {
    if (
      !el.id ||
      (el.namespaceURI && el.namespaceURI !== NS) ||
      refs.has(el.id)
    )
      continue;
    refs.set(el.id, el);
    if (['linearGradient', 'radialGradient'].includes(el.localName))
      gradients.set(el.id, el);
  }
  const getPaint = (s, cs, fg, def) => {
    if (!s) return def;
    if (s === 'currentColor') return color(fg, def);
    const ref = /^url\(\s*['"]?#([\w:.-]+)['"]?\s*\)$/.exec(s);
    if (!ref) {
      const c = color(s, null);
      if (c == null) warn('Unsupported paint');
      return c ?? 'none';
    }
    const e = gradients.get(ref[1]);
    if (!e) {
      warn('Unsupported paint server');
      return 'none';
    }
    const t = attrs(e),
      box = t.gradientUnits !== 'userSpaceOnUse';
    if (
      e.hasAttribute('href') ||
      e.hasAttributeNS('http://www.w3.org/1999/xlink', 'href') ||
      (t.spreadMethod && t.spreadMethod !== 'pad')
    )
      warn('Gradient inheritance or repeat ignored');
    const stops = [];
    for (const ch of e.children)
      if (ch.localName === 'stop') {
        if (stops.length >= 256) fail('Too many gradient stops');
        const k = attrs(ch);
        stops.push({
          offset: cap(length(k.offset, 0, 1)),
          color: color(k['stop-color']),
          opacity: cap(length(k['stop-opacity'], 1, 1)),
        });
      }
    if (!stops.length) return 'none';
    const b = box ? bounds(cs) : [0, 0, 1, 1];
    if (!Number.isFinite(b[0])) {
      warn('Gradient bounds unavailable');
      return stops[0].color;
    }
    const g =
      e.localName === 'radialGradient'
        ? {
            type: 'radial',
            cx: length(t.cx, box ? 0.5 : vw / 2, box ? 1 : vw),
            cy: length(t.cy, box ? 0.5 : vh / 2, box ? 1 : vh),
            r: Math.max(
              0,
              length(
                t.r,
                box ? 0.5 : Math.hypot(vw, vh) / (2 * Math.SQRT2),
                box ? 1 : Math.hypot(vw, vh) / Math.SQRT2
              )
            ),
            ...(t.fx != null ? { fx: length(t.fx, 0, box ? 1 : vw) } : {}),
            ...(t.fy != null ? { fy: length(t.fy, 0, box ? 1 : vh) } : {}),
            stops,
          }
        : {
            type: 'linear',
            x1: length(t.x1, 0, box ? 1 : vw),
            y1: length(t.y1, 0, box ? 1 : vh),
            x2: length(t.x2, box ? 1 : vw, box ? 1 : vw),
            y2: length(t.y2, 0, box ? 1 : vh),
            stops,
          };
    if (g.type === 'radial' && t.fr && t.fr !== '0')
      warn('Radial start radius ignored');
    return gradientMatrix(
      g,
      mul([b[2], 0, 0, b[3], b[0], b[1]], parseTransform(t.gradientTransform))
    );
  };
  function walk(el, parent, inh, depth, out, top = false, asSymbol = false) {
    if (depth > MAX_DEPTH || ++visits > 50000)
      fail('SVG reference or nesting limit exceeded');
    const t = el.localName;
    if (el.namespaceURI && el.namespaceURI !== NS) {
      warn('Foreign content omitted');
      return;
    }
    if (
      ['defs', 'title', 'desc', 'metadata', 'linearGradient'].includes(t) ||
      (t === 'symbol' && !asSymbol)
    )
      return;
    if (
      ![
        'g',
        'svg',
        'rect',
        'circle',
        'ellipse',
        'line',
        'polygon',
        'polyline',
        'path',
        'text',
        'a',
        'use',
        'symbol',
      ].includes(t)
    ) {
      warn('Omitted: ' + safeText(t, 64));
      return;
    }
    const a = attrs(el);
    if (a.display === 'none') return;
    if (
      a['clip-path'] ||
      a.mask ||
      a.filter ||
      a.class ||
      a.marker ||
      a['marker-end'] ||
      a['marker-start'] ||
      a['marker-mid']
    )
      warn('CSS classes, clipping, filters or markers omitted');
    if (Object.keys(a).some((k) => k.toLowerCase().startsWith('on')))
      warn('Event attributes removed');
    const st = { ...inh };
    for (const k of styleKeys)
      if (a[k] != null && a[k] !== 'inherit') st[k] = a[k];
    const m = top
        ? mul(parseTransform(a.transform), parent)
        : mul(parent, parseTransform(a.transform)),
      opacity = cap(length(a.opacity, 1, 1)),
      blendMode = oneOf(a['mix-blend-mode'], blends, 'normal');
    if (t === 'use') {
      const href =
          el.getAttribute('href') ??
          el.getAttributeNS('http://www.w3.org/1999/xlink', 'href'),
        ref = href?.startsWith('#') ? refs.get(href.slice(1)) : null;
      if (!ref || visiting.has(ref)) {
        warn('Unresolved or recursive reference omitted');
        return;
      }
      let tr = mul(m, [1, 0, 0, 1, length(a.x, 0, vw), length(a.y, 0, vh)]);
      if (ref.localName === 'symbol' && ref.hasAttribute('viewBox')) {
        const box = numbers(ref.getAttribute('viewBox'), 4);
        tr = mul(
          tr,
          viewport(
            box,
            length(a.width, vw, vw),
            length(a.height, vh, vh),
            ref.getAttribute('preserveAspectRatio') || ''
          )
        );
      }
      const target = opacity !== 1 || blendMode !== 'normal' ? [] : out;
      visiting.add(ref);
      walk(ref, tr, st, depth + 1, target, false, ref.localName === 'symbol');
      visiting.delete(ref);
      if (target !== out && target.length)
        out.push({
          type: 'group',
          id: uid(),
          name: 'Group',
          children: target,
          matrix: [...I],
          style: { ...style(), opacity, blendMode },
        });
      return;
    }
    if (['svg', 'g', 'a', 'symbol'].includes(t)) {
      if (t === 'svg' && !top) {
        warn('Nested SVG viewport omitted');
        return;
      }
      const target = opacity !== 1 || blendMode !== 'normal' ? [] : out;
      for (const c of el.children) walk(c, m, st, depth + 1, target);
      if (target !== out && target.length)
        out.push({
          type: 'group',
          id: uid(),
          name: 'Group',
          children: target,
          matrix: [...I],
          style: { ...style(), opacity, blendMode },
        });
      return;
    }
    if (st.visibility === 'hidden' || st.visibility === 'collapse') return;
    const cs = t === 'text' ? [] : primitive(el, a, vw, vh);
    for (const c of cs) budget -= c.nodes.length;
    if (budget < 0) fail('Too many SVG nodes');
    if (!cs.length && t !== 'text') return;
    const sty = style({
      blendMode,
      miterLimit: num(st['stroke-miterlimit'], 4),
      fill: getPaint(st.fill, cs, st.color, '#000000'),
      stroke: getPaint(st.stroke, cs, st.color, 'none'),
      strokeWidth: length(
        st['stroke-width'],
        1,
        Math.hypot(vw, vh) / Math.SQRT2
      ),
      lineCap: st['stroke-linecap'],
      lineJoin: st['stroke-linejoin'],
      dash: st['stroke-dasharray'],
      dashOffset: length(st['stroke-dashoffset']),
      fillRule: st['fill-rule'] || 'nonzero',
      opacity,
      fillOpacity: length(st['fill-opacity'], 1, 1),
      strokeOpacity: length(st['stroke-opacity'], 1, 1),
    });
    const o = {
      id: uid(),
      name: safeText(el.id || t),
      type: 'path',
      matrix: [...I],
      style: sty,
    };
    if (t === 'text') {
      if (el.children.length) warn('Text positioning spans flattened');
      const text = Array.from(el.childNodes)
        .filter(
          (n) =>
            n.nodeType === 3 ||
            n.nodeType === 4 ||
            (n.nodeType === 1 && n.localName === 'tspan')
        )
        .map((n) => n.textContent)
        .join('');
      Object.assign(o, {
        type: 'text',
        x: length(a.x, 0, vw),
        y: length(a.y, 0, vh),
        text: safeText(text, 65536),
        fontSize: length(st['font-size'], 16),
        fontFamily: font(st['font-family']),
        fontWeight: weight(st['font-weight']),
        fontStyle: oneOf(
          st['font-style'],
          ['normal', 'italic', 'oblique'],
          'normal'
        ),
        textAnchor: oneOf(
          st['text-anchor'],
          ['start', 'middle', 'end'],
          'start'
        ),
        matrix: m,
      });
    } else {
      const sx = Math.hypot(m[0], m[1]),
        sy = Math.hypot(m[2], m[3]),
        similar =
          Math.abs(sx - sy) < 1e-8 * Math.max(sx, sy, 1) &&
          Math.abs(m[0] * m[2] + m[1] * m[3]) < 1e-8 * Math.max(sx * sy, 1);
      if (
        sty.stroke !== 'none' &&
        !similar &&
        a['vector-effect'] !== 'non-scaling-stroke'
      )
        o.matrix = m; // preserving the residual matrix preserves the pen cross-section exactly
      else {
        for (const c of cs)
          c.nodes = c.nodes.map((n) => ({
            ...apply(m, n),
            ...(n.in ? { in: apply(m, n.in) } : {}),
            ...(n.out ? { out: apply(m, n.out) } : {}),
          }));
        if (a['vector-effect'] !== 'non-scaling-stroke') {
          sty.strokeWidth *= sx;
          if (sty.dash) sty.dash = sty.dash.map((v) => v * sx);
          sty.dashOffset *= sx;
        }
        sty.fill = gradientMatrix(sty.fill, m);
        sty.stroke = gradientMatrix(sty.stroke, m);
      }
      if (cs.length === 1) Object.assign(o, cs[0]);
      else o.contours = cs;
    }
    out.push(o);
  }
  walk(
    root,
    v ? viewport(v, w, h, a.preserveAspectRatio) : I,
    {},
    0,
    objs,
    true
  );
  return {
    document: {
      version: 1,
      width: w,
      height: h,
      name:
        safeText(
          Array.from(root.children).find((c) => c.localName === 'title')
            ?.textContent
        ) || 'Imported SVG',
      layers: [
        { id: uid(), name: 'SVG', visible: true, locked: false, objects: objs },
      ],
    },
    warnings: [...warnings],
    isProject: false,
  };
}
// Build a small trusted display list. SVG and PDF consume the same geometry and paint order.
function scene(o) {
  if (o.visible === false) return null;
  const m = o.matrix,
    s = o.style;
  if (o.type === 'group')
    return {
      kind: 'group',
      m,
      opacity: s.opacity,
      blend: s.blendMode,
      items: o.children.map(scene).filter(Boolean),
    };
  if (
    s.fills ||
    s.strokes ||
    s.lineCap === 'arrow' ||
    (s.strokeAlign && s.strokeAlign !== 'center') ||
    o.type === 'network'
  )
    return stackedScene(o);
  if (o.type === 'text') {
    const lines = o.text.split(/\r?\n/);
    if (lines.length === 1) return { kind: 'text', m, s, o };
    return {
      kind: 'group',
      m,
      opacity: s.opacity,
      blend: s.blendMode,
      items: lines.map((text, i) => ({
        kind: 'text',
        m: I,
        s: { ...s, opacity: 1, blendMode: 'normal' },
        o: { ...o, text, y: o.y + i * (o.fontSize || 32) * 1.2 },
      })),
    };
  }
  return {
    kind: 'path',
    m,
    blend: s.blendMode,
    d: pathData(o),
    s: { ...s, fillRule: s.fillRule ?? 'evenodd' },
  };
}
function stackedScene(o) {
  const a = appearance(o.style),
    isNet = o.type === 'network',
    isText = o.type === 'text',
    cs = isText ? [] : shapeContours(o),
    d = contoursData(cs),
    items = [];
  const s = {
    fill: 'none',
    stroke: 'none',
    fillRule: a.fillRule || 'evenodd',
    opacity: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    strokeWidth: 1,
  };
  const add = (sty, path = d, clip = null) => {
    if (isText) {
      o.text.split(/\r?\n/).forEach((text, i) =>
        items.push({
          kind: 'text',
          m: I,
          s: sty,
          o: { ...o, text, y: o.y + i * (o.fontSize || 32) * 1.2 },
        })
      );
    } else if (path) items.push({ kind: 'path', m: I, d: path, s: sty, clip });
  };
  const faces =
      isNet && (o.style.fills?.length || o.faces?.length)
        ? networkFaces(o)
        : [],
    fillPath = isNet
      ? networkFillFaces(o, faces)
          .map((f) => f.d)
          .join(' ')
      : d;
  if (!isNet || o.style.fills)
    for (const f of a.fills)
      if (f.enabled !== false && f.paint !== 'none' && f.opacity > 0)
        add({ ...s, fill: f.paint, fillOpacity: f.opacity }, fillPath);
  if (isNet && faces.length) {
    const paints = new Map(o.faces.map((f) => [f.key, f.fill]));
    for (const f of faces)
      if (paints.has(f.key) && paints.get(f.key) !== 'none')
        add({ ...s, fill: paints.get(f.key), fillRule: 'evenodd' }, f.d);
  }
  for (const z of a.strokes) {
    if (
      z.enabled === false ||
      z.paint === 'none' ||
      !(z.width > 0) ||
      !(z.opacity > 0)
    )
      continue;
    const align =
        z.align !== 'center' && strokeAlign(o, cs) ? z.align : 'center',
      arrow = z.lineCap === 'arrow' && !isText,
      sty = {
        ...s,
        stroke: z.paint,
        strokeOpacity: z.opacity,
        strokeWidth: z.width * (align === 'center' ? 1 : 2),
        lineCap: arrow ? 'butt' : z.lineCap,
        lineJoin: z.lineJoin,
        miterLimit: z.miterLimit,
        dash: z.dash,
        dashOffset: z.dashOffset,
      };
    let clip = null;
    if (align !== 'center') {
      const [x, y, w, h] = bounds(cs),
        pad = sty.strokeWidth * (Math.max(1, z.miterLimit ?? 4) + 1);
      clip = {
        align,
        rule: s.fillRule,
        d,
        box: [x - pad, y - pad, w + 2 * pad, h + 2 * pad],
      };
    }
    add(sty, d, clip);
    if (arrow) {
      const heads = arrowheadData(cs, z.width);
      if (heads) add({ ...s, fill: z.paint, fillOpacity: z.opacity }, heads);
    }
  }
  return {
    kind: 'group',
    m: o.matrix,
    opacity: a.opacity ?? 1,
    blend: a.blendMode,
    items,
  };
}
function displayList(doc) {
  return doc.layers
    .filter((l) => l.visible)
    .flatMap((l) => l.objects.map(scene).filter(Boolean));
}
const att = (k, v) => ` ${k}="${escapeXML(v)}"`;
const transform = (m) =>
  m.some((n, i) => n !== I[i])
    ? att('transform', `matrix(${m.map(fmt).join(' ')})`)
    : '';
// Some XML parsers reject an individual text node at around 10 MiB even when the file is in budget.
// Comments delimit XML text nodes, but are excluded from metadata.textContent during restore.
function metadataText(doc) {
  const json = JSON.stringify(doc),
    parts = [];
  for (let i = 0; i < json.length; ) {
    let end = Math.min(i + 262144, json.length);
    if (
      end < json.length &&
      json.charCodeAt(end - 1) >= 0xd800 &&
      json.charCodeAt(end - 1) <= 0xdbff
    )
      end--;
    parts.push(
      json
        .slice(i, end)
        .replace(
          /[&<>]/g,
          (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]
        )
    );
    i = end;
  }
  return parts.join('<!--kv-->');
}
function makeSVG(doc, project = false, raster = null) {
  const defs = [];
  function value(p) {
    if (typeof p === 'string') return p;
    const linear = p.type === 'linear',
      tag = linear ? 'linearGradient' : 'radialGradient',
      id = 'g' + (defs.length + 1),
      keys = linear ? ['x1', 'y1', 'x2', 'y2'] : ['cx', 'cy', 'r', 'fx', 'fy'];
    defs.push(
      `<${tag} id="${id}" gradientUnits="userSpaceOnUse"${p.matrix ? att('gradientTransform', `matrix(${p.matrix.map(fmt).join(' ')})`) : ''}${keys
        .filter((k) => p[k] != null)
        .map((k) => att(k, fmt(p[k])))
        .join(
          ''
        )}>${p.stops.map((s) => `<stop offset="${fmt(s.offset)}" stop-color="${escapeXML(s.color)}"${s.opacity != null && s.opacity !== 1 ? att('stop-opacity', fmt(s.opacity)) : ''}/>`).join('')}</${tag}>`
    );
    return `url(#${id})`;
  }
  function styles(s) {
    let v = att('fill', value(s.fill));
    if (s.fillRule === 'evenodd') v += att('fill-rule', 'evenodd');
    if (s.stroke !== 'none' && s.strokeWidth > 0) {
      v +=
        att('stroke', value(s.stroke)) +
        att('stroke-width', fmt(s.strokeWidth));
      if (s.lineCap !== 'butt') v += att('stroke-linecap', s.lineCap);
      if (s.lineJoin !== 'miter') v += att('stroke-linejoin', s.lineJoin);
      if (s.miterLimit != null && s.miterLimit !== 4)
        v += att('stroke-miterlimit', fmt(s.miterLimit));
      if (s.dash?.length)
        v += att('stroke-dasharray', s.dash.map(fmt).join(' '));
      if (s.dashOffset) v += att('stroke-dashoffset', fmt(s.dashOffset));
    }
    for (const [k, a] of [
      ['opacity', 'opacity'],
      ['fillOpacity', 'fill-opacity'],
      ['strokeOpacity', 'stroke-opacity'],
    ])
      if (s[k] != null && s[k] !== 1) v += att(a, fmt(s[k]));
    return v;
  }
  function write(n) {
    let tr = transform(n.m);
    const blend = n.blend ?? n.s?.blendMode;
    if (blend && blend !== 'normal')
      tr += att('style', `mix-blend-mode:${blend}`);
    if (n.clip) {
      const {
          align,
          rule,
          d,
          box: [x, y, w, h],
        } = n.clip,
        id = 'c' + (defs.length + 1),
        path = `<path${att('d', d)}${att('fill-rule', rule)}${att('clip-rule', rule)}/>`;
      if (align === 'inside') {
        defs.push(`<clipPath id="${id}">${path}</clipPath>`);
        tr += att('clip-path', `url(#${id})`);
      } else {
        const size =
          att('x', fmt(x)) +
          att('y', fmt(y)) +
          att('width', fmt(w)) +
          att('height', fmt(h));
        defs.push(
          `<mask id="${id}" maskUnits="userSpaceOnUse"${size}><rect${size} fill="white"/>${path}</mask>`
        );
        tr += att('mask', `url(#${id})`);
      }
    }
    if (n.kind === 'group')
      return `<g${tr}${n.opacity !== 1 ? att('opacity', fmt(n.opacity)) : ''}>${n.items.map(write).join('\n')}</g>`;
    if (n.kind === 'text') {
      const o = n.o;
      return `<text${tr}${att('x', fmt(o.x))}${att('y', fmt(o.y))}${att('font-family', o.fontFamily)}${att('font-size', fmt(o.fontSize ?? 16))}${o.fontWeight ? att('font-weight', o.fontWeight) : ''}${o.fontStyle ? att('font-style', o.fontStyle) : ''}${o.textAnchor ? att('text-anchor', o.textAnchor) : ''}${styles(n.s)} xml:space="preserve">${escapeXML(o.text)}</text>`;
    }
    return n.d ? `<path${tr}${att('d', n.d)}${styles(n.s)}/>` : '';
  }
  const body = displayList(doc).map(write).join('\n');
  const result = `<svg xmlns="${NS}" width="${fmt(raster?.w ?? doc.width)}" height="${fmt(raster?.h ?? doc.height)}" viewBox="0 0 ${fmt(doc.width)} ${fmt(doc.height)}">\n${project ? `<metadata id="kannmu-vector-project">${metadataText(doc)}</metadata>\n` : ''}${defs.length ? `<defs>${defs.join('\n')}</defs>\n` : ''}${body}\n</svg>`;
  if (project && exceedsFileLimit(result))
    fail('Project exceeds the 12 MiB import limit');
  return result;
}
export const exportSVG = (d) => makeSVG(validDoc(d));
export const exportProject = (d) => makeSVG(validDoc(d), true);
export async function exportPNG(d, scale = 1) {
  const doc = validDoc(d);
  scale = num(scale);
  if (scale <= 0) fail('PNG scale must be positive');
  const w = Math.round(doc.width * scale),
    h = Math.round(doc.height * scale);
  if (!w || !h || w > 16384 || h > 16384 || w * h > 32 * 1024 * 1024)
    fail('PNG exceeds 32 megapixels or 16384 pixels per side');
  // Rasterize the SVG at the target resolution; scaling an already decoded 1x bitmap blurs edges.
  const svg = makeSVG(doc, false, { w, h });
  const url = URL.createObjectURL(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    ),
    canvas = document.createElement('canvas');
  try {
    const img = new Image();
    await new Promise((ok, no) => {
      img.onload = ok;
      img.onerror = () => no(Error('Cannot rasterize this SVG'));
      img.src = url;
    });
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) fail('Canvas unavailable');
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise((ok, no) =>
      canvas.toBlob(
        (b) => (b ? ok(b) : no(Error('PNG encoding failed'))),
        'image/png'
      )
    );
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
// picker:true must be called during a user gesture. Cancellation never triggers a download.
export async function saveFile(
  blob,
  name,
  { handle = null, picker = true, downloadFile } = {}
) {
  if (!(blob instanceof Blob)) fail('Expected file Blob');
  name =
    safeText(name, 180).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-') ||
    'Untitled';
  if (
    !handle &&
    picker &&
    typeof globalThis.showSaveFilePicker === 'function'
  ) {
    const ext = name.split('.').at(-1)?.toLowerCase(),
      mime = { svg: 'image/svg+xml', pdf: 'application/pdf', png: 'image/png' }[
        ext
      ];
    try {
      handle = await globalThis.showSaveFilePicker({
        suggestedName: name,
        ...(mime
          ? {
              types: [
                {
                  description: ext.toUpperCase(),
                  accept: { [mime]: ['.' + ext] },
                },
              ],
            }
          : {}),
      });
    } catch (e) {
      if (e.name !== 'SecurityError') throw e;
    }
  }
  if (handle) {
    const writer = await handle.createWritable();
    try {
      await writer.write(blob);
      await writer.close();
    } catch (e) {
      try {
        await writer.abort();
      } catch {}
      throw e;
    }
    return handle;
  }
  if (downloadFile) {
    downloadFile(blob, name, blob.type);
    return null;
  }
  const url = URL.createObjectURL(blob),
    a = Object.assign(document.createElement('a'), {
      href: url,
      download: name,
    });
  try {
    document.body.append(a);
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return null;
}
// A single-page vector PDF writer, in PDF points (1 CSS px = .75 pt).
// Paths, transparency groups and axial/radial shading are native PDF objects, never rasterized.
function rgb(s) {
  s = color(s);
  if (s === 'transparent' || s === 'none') return [0, 0, 0, 0];
  if (s[0] === '#') {
    let h = s.slice(1);
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    return [0, 2, 4, 6].map((i) =>
      i < h.length ? parseInt(h.slice(i, i + 2), 16) / 255 : 1
    );
  }
  if (typeof document !== 'undefined') {
    const canvas = (rgb.canvas ??= document.createElement('canvas'));
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = s;
    ctx.fillRect(0, 0, 1, 1);
    return Array.from(ctx.getImageData(0, 0, 1, 1).data, (x) => x / 255);
  }
  const basic = {
    red: '#f00',
    green: '#008000',
    blue: '#00f',
    black: '#000',
    white: '#fff',
    yellow: '#ff0',
    gray: '#808080',
    grey: '#808080',
    orange: '#ffa500',
    purple: '#800080',
    pink: '#ffc0cb',
  };
  if (basic[s]) return rgb(basic[s]);
  fail('PDF color not supported');
}
function pdfPath(d) {
  let out = '';
  const xy = (n) => fmt(n.x) + ' ' + fmt(n.y);
  for (const { nodes, closed } of parsePath(d)) {
    if (!nodes.length) continue;
    out += xy(nodes[0]) + ' m\n';
    for (let i = 1; i < nodes.length + (closed ? 1 : 0); i++) {
      const p = nodes[i - 1],
        q = nodes[i % nodes.length];
      if (p.out || q.in)
        out += `${xy(p.out || p)} ${xy(q.in || q)} ${xy(q)} c\n`;
      else if (i < nodes.length) out += xy(q) + ' l\n';
    }
    if (closed) out += 'h\n';
  }
  return out;
}
export function exportPDF(d) {
  const doc = validDoc(d),
    pageW = 0.75 * doc.width,
    pageH = 0.75 * doc.height;
  if (Math.max(pageW, pageH) > 14400) fail('PDF page exceeds 200 inches');
  const objs = ['', '', '', ''],
    add = (s) => (objs.push(s), objs.length),
    ref = (id) => id + ' 0 R',
    gs = new Map(),
    fonts = new Map(),
    encoder = new TextEncoder();
  const resources = () => ({
    ExtGState: new Map(),
    Font: new Map(),
    Pattern: new Map(),
    XObject: new Map(),
  });
  const use = (res, type, id) => {
    const label =
      { ExtGState: 'A', Font: 'F', Pattern: 'P', XObject: 'X' }[type] + id;
    res[type].set(label, id);
    return '/' + label;
  };
  const dict = (res) =>
    '<< ' +
    Object.entries(res)
      .filter(([, m]) => m.size)
      .map(
        ([k, m]) =>
          `/${k} << ${[...m].map(([n, id]) => `/${n} ${ref(id)}`).join(' ')} >>`
      )
      .join(' ') +
    ' >>';
  const stream = (s, extra = '') =>
    `<< ${extra} /Length ${encoder.encode(s).length} >>\nstream\n${s}\nendstream`;
  const alpha = (res, a, b = a, blend = 'normal') => {
    const k = `${fmt(a)} ${fmt(b)} ${blend}`,
      bm = blend
        .split('-')
        .map((t) => t[0].toUpperCase() + t.slice(1))
        .join('');
    if (!gs.has(k))
      gs.set(
        k,
        add(`<< /Type /ExtGState /ca ${fmt(a)} /CA ${fmt(b)} /BM /${bm} >>`)
      );
    return use(res, 'ExtGState', gs.get(k)) + ' gs\n';
  };
  const array = (v) => `[${v.map(fmt).join(' ')}]`;
  const varyingCache = new WeakMap();
  function varies(p) {
    if (!p || typeof p !== 'object') return false;
    if (!varyingCache.has(p)) {
      const a = p.stops.map((s) => rgb(s.color)[3] * (s.opacity ?? 1));
      varyingCache.set(
        p,
        a.some((v) => Math.abs(v - a[0]) > 1e-7)
      );
    }
    return varyingCache.get(p);
  }
  function pigment(p, stroke, res, m) {
    const op = stroke ? 'RG' : 'rg';
    if (typeof p === 'string') {
      const [r, g, b, a] = rgb(p);
      return [fmt(r) + ' ' + fmt(g) + ' ' + fmt(b) + ' ' + op + '\n', a];
    }
    let stops = [],
      last = 0;
    for (const s of p.stops) {
      const offset = Math.max(last, cap(s.offset)),
        c = rgb(s.color);
      c[3] *= s.opacity ?? 1;
      stops.push({ x: offset, c });
      last = offset;
    }
    const solid = (s) => [
      s.c.slice(0, 3).map(fmt).join(' ') + ' ' + op + '\n',
      s.c[3],
    ];
    if (stops.length === 1) return solid(stops[0]);
    if (stops[0].x > 0) stops.unshift({ ...stops[0], x: 0 });
    if (stops.at(-1).x < 1) stops.push({ ...stops.at(-1), x: 1 });
    const linear = p.type === 'linear',
      coords = linear
        ? [p.x1, p.y1, p.x2, p.y2]
        : [p.fx ?? p.cx, p.fy ?? p.cy, 0, p.cx, p.cy, p.r];
    if (
      (linear && coords[0] === coords[2] && coords[1] === coords[3]) ||
      (!linear && !(p.r > 0))
    )
      return solid(stops.at(-1));
    function shading(gray) {
      let funcs = [],
        bounds = [],
        prev = stops[0];
      const channels = (s) => (gray ? [s.c[3]] : s.c.slice(0, 3));
      for (let i = 1; i < stops.length; i++) {
        const s = stops[i];
        if (s.x > prev.x) {
          if (funcs.length) bounds.push(prev.x);
          funcs.push(
            add(
              `<< /FunctionType 2 /Domain [0 1] /C0 ${array(channels(prev))} /C1 ${array(channels(s))} /N 1 >>`
            )
          );
        }
        prev = s;
      }
      const fn =
        funcs.length === 1
          ? funcs[0]
          : add(
              `<< /FunctionType 3 /Domain [0 1] /Functions [${funcs.map(ref).join(' ')}] /Bounds ${array(bounds)} /Encode [${funcs.map(() => '0 1').join(' ')}] >>`
            );
      return add(
        `<< /ShadingType ${linear ? 2 : 3} /ColorSpace /${gray ? 'DeviceGray' : 'DeviceRGB'} /Coords ${array(coords)} /Function ${ref(fn)} /Extend [true true] >>`
      );
    }
    let soft = '';
    if (varies(p)) {
      const as = shading(true),
        form = add(
          stream(
            (p.matrix ? p.matrix.map(fmt).join(' ') + ' cm\n' : '') + '/AS sh',
            `/Type /XObject /Subtype /Form /BBox [-1000000000 -1000000000 1000000000 1000000000] /Group << /S /Transparency /I true /CS /DeviceGray >> /Resources << /Shading << /AS ${ref(as)} >> >>`
          )
        ),
        mask = add(
          `<< /Type /ExtGState /SMask << /S /Luminosity /G ${ref(form)} /BC [0] >> >>`
        );
      soft = use(res, 'ExtGState', mask) + ' gs\n';
    }
    const id = add(
      `<< /Type /Pattern /PatternType 2 /Shading ${ref(shading(false))} /Matrix ${array(p.matrix ? mul(m, p.matrix) : m)} >>`
    );
    return [
      soft +
        `/Pattern ${stroke ? 'CS' : 'cs'} ${use(res, 'Pattern', id)} ${stroke ? 'SCN' : 'scn'}\n`,
      soft ? 1 : stops[0].c[3],
    ];
  }
  function paintOps(n, res, m) {
    const s = n.s,
      f = s.fill !== 'none',
      st = s.stroke !== 'none' && s.strokeWidth > 0;
    let a = 1,
      b = 1,
      out = '';
    if (f) {
      const [op, v] = pigment(s.fill, false, res, m);
      out += op;
      a = v;
    }
    if (st) {
      const [op, v] = pigment(s.stroke, true, res, m);
      out += op;
      b = v;
      out += `${fmt(s.strokeWidth)} w ${['butt', 'round', 'square'].indexOf(s.lineCap)} J ${['miter', 'round', 'bevel'].indexOf(s.lineJoin)} j ${fmt(s.miterLimit ?? 4)} M\n${array(s.dash ?? [])} ${fmt(s.dashOffset ?? 0)} d\n`;
    }
    out += alpha(res, a * (s.fillOpacity ?? 1), b * (s.strokeOpacity ?? 1));
    return { out, f, st };
  }
  function textOps(o, f, st, res) {
    if (!/^[\x20-\x7e]*$/.test(o.text))
      fail('PDF: convert non-ASCII text to outlines first');
    const fam = o.fontFamily.toLowerCase(),
      bold = o.fontWeight === 'bold' || +o.fontWeight >= 600,
      it = ['italic', 'oblique'].includes(o.fontStyle),
      base =
        fam.includes('mono') || fam.includes('courier')
          ? 'Courier'
          : !fam.includes('sans') && /serif|times|georgia/.test(fam)
            ? 'Times'
            : 'Helvetica';
    const fontName =
      base === 'Times'
        ? 'Times-' +
          (bold ? (it ? 'BoldItalic' : 'Bold') : it ? 'Italic' : 'Roman')
        : base +
          (bold ? (it ? '-BoldOblique' : '-Bold') : it ? '-Oblique' : '');
    if (!fonts.has(fontName))
      fonts.set(
        fontName,
        add(
          `<< /Type /Font /Subtype /Type1 /BaseFont /${fontName} /Encoding /WinAnsiEncoding >>`
        )
      );
    const size = o.fontSize ?? 16;
    let x = o.x ?? 0;
    if (o.textAnchor === 'middle' || o.textAnchor === 'end') {
      if (typeof document === 'undefined')
        fail('PDF: text anchoring needs a browser');
      const ctx = (textOps.ctx ??= document
        .createElement('canvas')
        .getContext('2d'));
      ctx.font = `${it ? 'italic' : 'normal'} ${bold ? 'bold' : 'normal'} ${size}px ${base === 'Times' ? 'Times New Roman' : base === 'Courier' ? 'Courier New' : 'Arial'}`;
      x -=
        ctx.measureText(o.text).width * (o.textAnchor === 'middle' ? 0.5 : 1);
    }
    return `BT ${use(res, 'Font', fonts.get(fontName))} ${fmt(size)} Tf ${f && st ? 2 : st ? 1 : 0} Tr 1 0 0 -1 ${fmt(x)} ${fmt(o.y)} Tm (${o.text.replace(/[\\()]/g, '\\$&')}) Tj ET\n`;
  }
  function draw(n, res, parent, ignoreOpacity = false) {
    const m = mul(parent, n.m),
      opacity = n.opacity ?? n.s?.opacity ?? 1,
      blend = n.blend ?? n.s?.blendMode ?? 'normal';
    if (!opacity) return '';
    if (!ignoreOpacity && (opacity !== 1 || blend !== 'normal')) {
      const sub = resources(),
        body = draw(n, sub, I, true),
        id = add(
          stream(
            body,
            `/Type /XObject /Subtype /Form /BBox [-1000000000 -1000000000 1000000000 1000000000] /Group << /S /Transparency /I true /CS /DeviceRGB >> /Resources ${dict(sub)}`
          )
        );
      return `q\n${alpha(res, opacity, opacity, blend)}${use(res, 'XObject', id)} Do\nQ\n`;
    }
    const gradientAlpha = n.s && (varies(n.s.fill) || varies(n.s.stroke));
    if (
      gradientAlpha &&
      n.s.fill !== 'none' &&
      n.s.stroke !== 'none' &&
      n.s.strokeWidth > 0
    ) {
      const s = { ...n.s, opacity: 1, blendMode: 'normal' };
      return (
        draw(
          { ...n, blend: 'normal', opacity: 1, s: { ...s, stroke: 'none' } },
          res,
          parent,
          true
        ) +
        draw(
          { ...n, blend: 'normal', opacity: 1, s: { ...s, fill: 'none' } },
          res,
          parent,
          true
        )
      );
    }
    let body = n.m.some((v, i) => v !== I[i])
      ? n.m.map(fmt).join(' ') + ' cm\n'
      : '';
    if (n.clip) {
      const {
          align,
          rule,
          d,
          box: [x, y, w, h],
        } = n.clip,
        path = pdfPath(d),
        even = rule === 'evenodd' ? '*' : '';
      if (align === 'inside') body += path + 'W' + even + ' n\n';
      else {
        const bounds = array([x, y, x + w, y + h]),
          back = [x, y, w, h].map(fmt).join(' '),
          mask = add(
            stream(
              `1 g ${back} re f\n0 g\n${path}f${even}`,
              `/Type /XObject /Subtype /Form /BBox ${bounds} /Group << /S /Transparency /I true /CS /DeviceGray >> /Resources << >>`
            )
          ),
          state = add(
            `<< /Type /ExtGState /SMask << /S /Luminosity /G ${ref(mask)} /BC [0] >> >>`
          );
        body += use(res, 'ExtGState', state) + ' gs\n';
      }
    }
    if (gradientAlpha && n.clip?.align === 'outside') {
      const inner = resources(),
        ink = draw({ ...n, m: I, clip: null }, inner, I, true),
        form = add(
          stream(
            ink,
            `/Type /XObject /Subtype /Form /BBox ${array([n.clip.box[0], n.clip.box[1], n.clip.box[0] + n.clip.box[2], n.clip.box[1] + n.clip.box[3]])} /Group << /S /Transparency /I true /CS /DeviceRGB >> /Resources ${dict(inner)}`
          )
        );
      return `q\n${body}${use(res, 'XObject', form)} Do\nQ\n`;
    }
    if (n.kind === 'group')
      body += n.items.map((c) => draw(c, res, m)).join('');
    else {
      if (n.kind === 'path' && !n.d) return '';
      const { out, f, st } = paintOps(n, res, m);
      if (!f && !st) return '';
      body += out;
      if (n.kind === 'text') body += textOps(n.o, f, st, res);
      else
        body +=
          pdfPath(n.d) +
          (f && st ? 'B' : f ? 'f' : 'S') +
          (f && n.s.fillRule === 'evenodd' ? '*' : '') +
          '\n';
    }
    return 'q\n' + body + 'Q\n';
  }
  const res = resources(),
    base = [0.75, 0, 0, -0.75, 0, pageH],
    body =
      'q\n' +
      base.map(fmt).join(' ') +
      ' cm\n' +
      displayList(doc)
        .map((n) => draw(n, res, base))
        .join('') +
      'Q\n';
  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[1] = '<< /Type /Pages /Count 1 /Kids [3 0 R] >>';
  objs[2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(pageW)} ${fmt(pageH)}] /Resources ${dict(res)} /Contents 4 0 R >>`;
  objs[3] = stream(body);
  const chunks = ['%PDF-1.4\n'],
    offsets = [0];
  let offset = chunks[0].length;
  objs.forEach((s, i) => {
    const str = `${i + 1} 0 obj\n${s}\nendobj\n`;
    offsets.push(offset);
    chunks.push(str);
    offset += str.length;
  });
  chunks.push(
    `xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets
      .slice(1)
      .map((v) => String(v).padStart(10, '0') + ' 00000 n \n')
      .join(
        ''
      )}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`
  );
  return new Blob(chunks, { type: 'application/pdf' });
}
