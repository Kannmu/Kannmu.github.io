import {
  tau,
  phase,
  rad,
  add,
  sub,
  mul,
  rotate,
  rotation,
  pose,
  participants,
  wavelength,
  clamp,
  activeSources,
  sourcePoint,
  microphones,
  wrap,
} from './field.mjs';
import { sample } from './path.mjs';
import { OrbitCamera } from '../shared/orbit-camera.mjs';
import { renderer } from './webgpu.mjs';
import { camera } from './depth.mjs';
const warm = '#ff914c',
  ice = '#7cddd7',
  white = '#f5f7ef';
const ink = '#101a20';
function stroke(c, points, color, w = 1) {
  c.strokeStyle = color;
  c.lineWidth = w;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function dot(c, [x, y], r, color, line = 0) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = color;
    c.stroke();
  } else {
    c.fillStyle = color;
    c.fill();
  }
}
function text(c, msg, x, y, color = white) {
  c.fillStyle = color;
  c.font = '12px ui-monospace, monospace';
  c.fillText(msg, x, y);
}
function ruler(c, s, map, scale, step, w, h, u, v, o) {
  if (!s.gridVisible) return;
  const d = step * scale;
  c.save();
  c.font = '10px ui-monospace, monospace';
  c.fillStyle = '#dce7eab8';
  c.textAlign = 'center';
  for (let x = ((w / 2) % d) + d; x < w - 12; x += d) {
    const value = ((x - w / 2) / scale).toFixed(step < 1 ? 1 : 0);
    c.fillText(`${value} mm`, x, 15);
    c.fillStyle = '#ffffff34';
    c.fillRect(x, 20, 1, 5);
    c.fillStyle = '#dce7eab8';
  }
  c.textAlign = 'right';
  for (let y = ((h / 2) % d) + d; y < h - 14; y += d) {
    const value = ((h / 2 - y) / scale).toFixed(step < 1 ? 1 : 0);
    c.fillText(`${value} mm`, w - 8, y - 3);
    c.fillStyle = '#ffffff34';
    c.fillRect(w - 25, y, 5, 1);
    c.fillStyle = '#dce7eab8';
  }
  c.restore();
  if (s.mode === 'tweezers') return; // keep the axial well unobstructed
  const boardOrigin = o;
  const end = add(boardOrigin, [0, 0, Math.max(step * 5, 10)]);
  const a = map(boardOrigin), b = map(end);
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 8) {
    stroke(c, [a, b], '#78bbffdd', 2);
    const length = Math.max(step * 5, 10);
    for (let z = step; z <= length; z += step) {
      const q = map(add(boardOrigin, [0, 0, z]));
      dot(c, q, 2.5, '#78bbff');
      text(c, `${z} mm`, q[0] + 6, q[1] - 4, '#cfe6ff');
    }
    text(c, 'Z+', b[0] + 7, b[1] - 8, '#78bbff');
  }
}
export function axes(s, pan = [0, 0]) {
  if (s.slice === 'XY')
    return [
      [1, 0, 0],
      [0, 1, 0],
      [pan[0], pan[1], s.center[2] + s.offset],
    ];
  if (s.slice === 'YZ')
    return [
      [0, 1, 0],
      [0, 0, 1],
      [s.center[0] + s.offset, pan[0], pan[1]],
    ];
  return [
    [1, 0, 0],
    [0, 0, 1],
    [pan[0], s.center[1] + s.offset, pan[1]],
  ];
}
export function slicePoint(s, x, y, pan) {
  const [u, v, o] = axes(s, pan);
  return add(o, add(mul(u, s.span * x), mul(v, s.span * y)));
}
// Monochromatic point-source approximation. Include the rigid plane by imaging the aperture.
export function emitters(s, entries, includeSilent = false) {
  const sources = [];
  for (const { b, frame } of entries) {
    const { tx, normal } = pose(b),
      k = tau / wavelength(b.speed, b.profile.carrier);
    frame.forEach(([ph, l], i) => {
      if ((!l && !includeSilent) || !b.enabled) return;
      // Drive includes the requested correction. The stored correction estimates
      // the inverse transmitter lag, even when bypassed or previewing a draft.
      const acoustic = phase(ph - b.trims.channels[i].phase);
      const q = [...tx[i], ...normal, k, (acoustic * tau) / 256, Math.sin((l * Math.PI) / 256)];
      if (s.mode === 'tweezers') q.push(1); // piston directivity in the CPU reference
      sources.push(q);
      if (s.layout === 'down') sources.push(q.map((v, j) => (j === 2 || j === 5 ? -v : v)));
    });
  }
  return sources;
}
const palette = [
  [12, 22, 31],
  [21, 48, 70],
  [32, 103, 127],
  [82, 172, 167],
  [238, 206, 124],
  [252, 123, 54],
  [255, 247, 216],
];
function color(v) {
  const t = clamp(v, 0, 0.99999) * (palette.length - 1),
    i = Math.floor(t);
  return palette[i].map((x, j) => x + (palette[i + 1][j] - x) * (t - i));
}
// Backward Euler for a unit-mass, damped spring. Stable for irregular display dt.
export function trackParticle(prev, target, dt, frequency, damping) {
  if (!prev || dt < 0 || dt > 0.25) return { p: target.slice(), v: [0, 0, 0] };
  const w = tau * frequency;
  const v = prev.v.map(
    (value, i) => (value + dt * w * w * (target[i] - prev.p[i])) / (1 + 2 * damping * w * dt + (w * dt) ** 2),
  );
  return { p: add(prev.p, mul(v, dt)), v };
}

// World-space bounds, independent of the camera. Grow in steps so ordinary
// dragging or motion does not invalidate the acoustic transfer matrix.
export function fieldBox(s, entries, loc, t) {
  const side = s.layout === 'side',
    mirror = s.layout === 'down';
  const elevation = s.elevation ?? 0;
  const min = [-72, -72, side ? elevation - 72 : s.layout === 'dual' ? elevation : 0],
    max = [72, 72, side ? elevation + 72 : s.layout === 'dual' ? elevation + s.gap : 144];
  if (side) {
    min[0] = 0;
    max[0] = s.gap;
  }
  if (mirror) {
    min[2] = 0;
    max[2] = s.height;
  }
  const include = (p, pad) =>
    p.forEach((v, i) => {
      if (v - pad < min[i] - 1e-6) min[i] = 32 * Math.floor((v - pad) / 32);
      if (v + pad > max[i] + 1e-6) max[i] = 32 * Math.ceil((v + pad) / 32);
    });
  if (s.layout === 'free')
    for (const { b } of entries) {
      const { tx, normal } = pose(b);
      for (const p of tx) include(p, 8);
      include(add(b.origin, mul(normal, 100)), 24);
    }
  if (side || s.layout === 'dual') for (const { b } of entries) for (const p of pose(b).tx) include(p, 0);
  const r = rotation(s.angles);
  for (const src of activeSources(s, t)) include(add(loc.p, rotate(r, sourcePoint(src, t))), 20);
  return { min, size: sub(max, min) };
}
const colors = ['#ff8576', '#89d9a1', '#78bbff'];
const rangeColor = (r, plan) => `hsl(${25 + 175 * (r - plan.near) / (plan.far - plan.near)} 86% 68%)`;
const spacing = (scale) => {
  const base = 10 ** Math.floor(Math.log10(85 / scale));
  return +(base * (scale * base < 15 ? 5 : scale * base < 36 ? 2 : 1)).toPrecision(3);
};

export class View {
  constructor(canvas, aperture, glCanvas, onGpuError = () => {}) {
    this.c = canvas.getContext('2d');
    this.a = aperture.getContext('2d');
    this.camera = new OrbitCamera();
    this.tool = 'orbit';
    this.pan = [0, 0];
    this.glCanvas = glCanvas;
    this.gl = renderer(glCanvas, onGpuError);
    glCanvas.addEventListener('caupa-webgpu-ready', () => {
      this.updated = true;
    });
    new ResizeObserver(() => {
      // Keep relative zoom when a mobile bottom sheet or a side panel opens.
      if (this.fit) {
        const span = this.fit.measure(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
        this.camera.span *= span / this.fit.span;
        this.fit.span = span;
      }
      this.updated = true;
    }).observe(canvas);
  }
  reset(s, focus = false, boards = []) {
    const w = this.c.canvas.clientWidth || 1,
      h = this.c.canvas.clientHeight || 1;
    if (s.mode === 'depth') {
      this.handles = this.arrows = [];
      this.focusScreen = null;
      if (focus && this.returns?.length) {
        const points = this.returns.map((p) => p.mm);
        this.camera.center = mul(points.reduce(add, [0, 0, 0]), 1 / points.length);
        this.camera.span = Math.max(40, this.camera.framing(points, 1.35)(w, h));
        this.autoRange = false;
      } else {
        this.camera.perspective = false;
        this.frameDepth(Math.max(camera.split, this.maxRange || 0), w, h);
        this.autoRange = true;
      }
      this.updated = true;
      return;
    }
    const extent = s.layout === 'dual' || s.layout === 'side' ? s.gap : s.layout === 'down' ? s.height : 90;
    const side = s.layout === 'side';
    let center = side
      ? [extent / 2, 0, s.elevation ?? 0]
      : [0, 0, (s.elevation ?? 0) + extent * (s.layout === 'up' ? 0.605 : 0.5)];
    const height = extent + (side ? 128 : 108),
      width = side ? extent + 80 : 145;
    const points = [
      ...participants(boards, s)
        .filter(Boolean)
        .flatMap((b) => pose(b).tx),
      s.center,
    ];
    if (s.layout === 'free' || ((side || s.layout === 'dual') && (s.dx || s.dy))) {
      const bounds = (fn) => [0, 1, 2].map((i) => fn(...points.map((p) => p[i])));
      const low = bounds(Math.min),
        high = bounds(Math.max);
      center = mul(add(low, high), 0.5);
    }
    if (s.slice === '3D') {
      if (focus) this.camera.center = [...(this.handles?.[0]?.point ?? s.center)];
      else {
        this.camera.reset(center, height);
        this.camera.perspective = true;
        const frame = this.camera.framing(points, 1.28);
        const measure = (w, h) => Math.max(height, (width * h) / w, frame(w, h));
        this.camera.span = measure(w, h);
        this.fit = { measure, span: this.camera.span };
      }
    } else {
      const p = focus || s.mode === 'tweezers' ? s.center : center;
      this.pan = [
        s.slice === 'YZ' ? p[1] : p[0],
        s.slice === 'XY' ? p[1] : p[2],
      ];
      if (!focus) s.span = s.mode === 'tweezers' ? Math.max(56, 44 * w / h) : Math.max(148, ((extent + 64) * w) / h);
      s.offset = 0;
    }
    this.updated = true;
  }
  zoom(s, factor, x, y) {
    const { clientWidth: w, clientHeight: h } = this.c.canvas;
    if (s.slice === '3D') {
      const cam = this.camera;
      const span = cam.span * factor;
      cam.zoom((s.mode === 'depth' ? clamp(span, 8, 60000) : clamp(span, 8, 4000)) / cam.span, w, h, x, y);
    } else {
      const next = clamp(s.span * factor, 1, 4000);
      this.pan[0] += (((x ?? w / 2) - w / 2) * (s.span - next)) / w;
      this.pan[1] -= (((y ?? h / 2) - h / 2) * (s.span - next)) / w;
      s.span = next;
    }
  }
  shift(s, dx, dy) {
    const { clientWidth: w, clientHeight: h } = this.c.canvas;
    if (s.slice === '3D') this.camera.pan(dx, dy, h);
    else this.pan = add(this.pan, mul([-dx, dy], s.span / w));
  }
  solve(s, entries, loc, t, w, h) {
    const orbit = s.slice === '3D';
    const hidden = orbit && !s.fieldVisible;
    const cycle = !hidden && entries[0]?.slots;
    const average = orbit ? s.envelope && s.field !== 'phase' : s.average && ['potential', 'force'].includes(s.field);
    const frames = cycle && (average ? cycle : [cycle[s.slot % cycle.length]]);
    const sources = hidden ? [] : frames
      ? frames.flatMap((frame) => emitters(s, [{ b: entries[0].b, frame }]))
      : emitters(s, entries);
    // Relative plots are invariant to a common nonzero gain (e.g. AM).
    const peak = sources.reduce((v, a) => Math.max(v, a[8]), 0);
    if (peak) for (const a of sources) a[8] /= peak;
    const [u, v, o] = axes(cycle ? { ...s, center: loc.p } : s, this.pan);
    const W = Math.max(1, Math.round(Math.min(256, (w / h) * 240)));
    const input = orbit
      ? { sources, box: fieldBox(s, entries, loc, t), n: hidden ? 1 : 49 }
      : {
          sources,
          energy: ['potential', 'force'].includes(s.field),
          span: s.span,
          u,
          v,
          o,
          W,
          H: Math.max(1, Math.round((W * h) / w)),
        };
    input.slots = frames ? frames.length : 1;
    input.piston = !!cycle;
    // Rotating the camera and changing display layers reuse the pressure texture.
    const prev = this.computeInput;
    const same = (a, b) => a.every((v, i) => v === b[i]);
    if (
      prev && input.n === prev.n && input.slots === prev.slots && input.piston === prev.piston &&
      (orbit
        ? same(input.box.min, prev.box.min) && same(input.box.size, prev.box.size)
        : input.energy === prev.energy && input.span === prev.span && input.W === prev.W && input.H === prev.H &&
          same(u, prev.u) && same(v, prev.v) && same(o, prev.o)) &&
      sources.length === prev.sources.length && sources.every((a, i) => same(a, prev.sources[i]))
    ) return;
    this.computeInput = input;
    this.updated = true;
  }
  clear() {
    this.updated = false;
    const c = this.c,
      canvas = c.canvas,
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(2, devicePixelRatio);
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, w, h);
    return { c, w, h };
  }
  frameDepth(range, w, h) {
    // All geometry, camera movement and rulers are in mm, just as in
    // simulation. Never exaggerate the device or scale Z independently.
    this.extent = Math.ceil(range * 5) * 200;
    this.expanded = performance.now();
    this.camera.reset([0, 0, this.extent * 0.52], this.extent);
    this.camera.angles(24, 35);
    const measure = this.camera.framing([[0, 0, -75], ...rangeRing(this.extent, camera.radius)], 1.18);
    this.camera.span = measure(w, h);
    this.fit = { measure, span: this.camera.span };
  }
  drawDepth(s, plan, points, board) {
    const canvas = this.clear();
    if (!canvas) return;
    const { c, w, h } = canvas, cam = this.camera;
    this.maxRange = points.reduce((r, p) => Math.max(r, p.range), 0);
    if (this.autoRange) {
      // Expand immediately; shrink after a far return has actually gone.
      // A single outlier must not leave the board at thumbnail scale.
      const target = Math.max(plan.split, this.maxRange);
      if (target * 1000 > this.extent || (target * 1250 < this.extent && performance.now() - this.expanded > 1800)) {
        this.frameDepth(target, w, h);
      }
    }
    const map = (p) => cam.project(p, w, h), scale = h / cam.span, step = spacing(scale);
    const { bands, radius, pitch } = plan;
    const frame = bands[0].frames.at((bands[0].shots % bands[0].frames.length) - 1);
    // Reuse the hardware pass and floor grid. No pressure volume or
    // synthetic focal target is mixed into the measured image.
    this.blank ??= { sources: [], box: { min: [0, 0, 0], size: [1, 1, 1] }, n: 1 };
    this.gl(cam, s, [{ b: board, frame }], { rgb: [0, 0, 0] }, 0, step, w, h, this.fast, this.blank);
    const fallback = this.glCanvas.dataset.webgpu !== 'ready';
    if (fallback && s.arrayVisible) {
      const { tx, world } = pose(board);
      for (const p of tx) dot(c, map(p), Math.max(0.6, 4.5 * scale), '#a3bac1');
      for (const [x, y] of microphones) dot(c, map(world([x, y, 0])), 1.8 * scale, ice);
    }
    if (s.gridVisible) {
      const top = this.extent, width = Math.ceil(radius * top / step) * step;
      const line = (a, b, color = '#a6c8d329') => stroke(c, [map(a), map(b)], color);
      // In plan view XY is the measuring plane. Edge-on, substitute the
      // corresponding vertical plane so lateral size is still readable.
      const side = Math.abs(cam.back[2]) < 0.2;
      const axis = Math.abs(cam.back[0]) < Math.abs(cam.back[1]) ? 0 : 1;
      const at = (u, v) => side ? (axis ? [0, u, v] : [u, 0, v]) : [u, v, 0];
      const low = side ? 0 : -width, high = side ? top : width;
      const stride = Math.max(step, spacing(scale * Math.max(0.5, Math.abs(cam.back[2]))));
      if (side || fallback) {
        for (let u = -width; u <= width; u += step) line(at(u, low), at(u, high));
        for (let v = low; v <= high; v += step) line(at(-width, v), at(width, v));
      }
      for (let i = 0; i < 3; i++) {
        const end = i === 2 ? top : width;
        const p = (v) => [0, 0, 0].map((_, k) => i === k ? v : 0);
        const [x, y] = map(p(end)), [ox, oy] = map(p(0));
        if (Math.hypot(x - ox, y - oy) < end * scale * 0.35) continue;
        const gap = s.arrayVisible ? 54 : 0;
        if (i !== 2) line(p(-end), p(-gap), colors[i] + 'aa');
        line(p(i === 2 ? 0 : gap), p(end), colors[i] + 'aa');
        text(c, 'XYZ'[i] + '+', x + 5, y - 6, colors[i]);
        for (let d = i === 2 ? stride : -Math.floor(end / stride) * stride; d < end; d += stride) {
          if (!d) continue;
          const q = map(p(d));
          dot(c, q, 1.8, colors[i]);
          if (q[0] < w - 46 && q[1] < h - 44) text(c, `${d}`, q[0] + 5, q[1] + 13, '#c6dae1');
        }
      }
      const rim = rangeRing(top, radius);
      stroke(c, rim.map(map), '#91bec445');
      for (let i = 0; i < 72; i += 12) line(mul(rim[i], 60 / top), rim[i]);
      this.scaleBar(c, w, h, scale, step, true);
    }
    this.returns = points.map((p) => {
      const mm = mul(p.xyz, 1000);
      return { ...p, mm, screen: map(mm) };
    }).sort((a, b) => a.screen[2] - b.screen[2]);
    for (const { range, db, screen } of this.returns) {
      if (!(screen[0] >= -10 && screen[0] <= w + 10 && screen[1] >= -10 && screen[1] <= h + 10)) continue;
      const size = clamp(570 * pitch * range * scale / (1 - cam.convergence * screen[2]), 1.1, 9);
      c.globalAlpha = clamp(0.3 + (db - 8) * 0.06, 0.3, 1);
      dot(c, screen, size, rangeColor(range, plan));
    }
    c.globalAlpha = 1;
    if (w >= 860 && h >= 500 && s.gridVisible && Math.abs(cam.back[2]) < 0.98)
      this.footprint(c, w, h, plan, s.arrayVisible);
  }
  // Orthographic XY reference. Same mm per pixel on both axes, with the
  // physical board outline as a ruler even when the 3D camera is distant.
  footprint(c, w, h, plan, arrayVisible) {
    const size = Math.min(260, Math.round(w * 0.2), Math.round(h * 0.38));
    const x = w - size / 2 - 24, y = h - size / 2 - 110;
    const extent = this.returns.reduce((r, { mm }) => Math.max(r, Math.abs(mm[0]), Math.abs(mm[1])), 125);
    const step = spacing(1.8 * size / extent);
    const limit = Math.ceil((extent + step * 0.25) / step) * step;
    const scale = size / (2 * limit);
    c.save();
    c.translate(x, y);
    c.fillStyle = '#0a141bd9';
    c.fillRect(-size / 2, -size / 2, size, size);
    const p = (x, y) => [x * scale, -y * scale];
    for (let v = -limit; v <= limit; v += step) {
      stroke(c, [p(v, -limit), p(v, limit)], v ? '#c0ddea26' : colors[1] + '99');
      stroke(c, [p(-limit, v), p(limit, v)], v ? '#c0ddea26' : colors[0] + '99');
    }
    if (arrayVisible) {
      dot(c, [0, 0], 54 * scale, '#314148');
      for (const [x, y] of plan.tx) dot(c, p(x * 1000, y * 1000), 4.5 * scale, '#8a9da6');
    }
    for (const { range, mm } of this.returns) {
      dot(c, p(mm[0], mm[1]), Math.max(0.9, 450 * plan.pitch * range * scale), rangeColor(range, plan));
    }
    text(c, `XY   ±${limit} mm`, -size / 2, -size / 2 - 10);
    text(c, 'X+', size / 2 - 17, -5, colors[0]);
    text(c, 'Y+', 5, -size / 2 + 14, colors[1]);
    c.restore();
  }
  draw(s, entries, path, loc, t, playing) {
    const canvas = this.clear();
    if (!canvas) return;
    const { c, w, h } = canvas;
    const orbit = s.slice === '3D',
      cam = this.camera,
      scale = orbit ? h / cam.span : w / s.span;
    const step = spacing(scale),
      [u, v, o] = axes(s, this.pan),
      r = rotation(s.angles);
    const map = orbit
      ? (p) => cam.project(p, w, h)
      : (p) => {
          const [x, y] = rotate([u, v], sub(p, o));
          return [w / 2 + x * scale, h / 2 - y * scale];
        };
    this.solve(s, entries, loc, t, w, h);
    this.gl(cam, s, entries, loc, t, step, w, h, playing || this.fast, this.computeInput);
    if (!orbit) {
      const [ox, oy] = map([0, 0, 0]);
      if (s.gridVisible) {
        const d = step * scale;
        for (let x = ox % d; x < w; x += d)
          stroke(
            c,
            [
              [x, 0],
              [x, h],
            ],
            '#e6f0ef22',
          );
        for (let y = oy % d; y < h; y += d)
          stroke(
            c,
            [
              [0, y],
              [w, y],
            ],
            '#e6f0ef22',
          );
      }
      ruler(c, s, map, scale, step, w, h, u, v, entries[0] ? entries[0].b.origin : [0, 0, 0]);
      if (s.layout === 'down' && s.slice !== 'XY') {
        stroke(
          c,
          [
            [0, oy],
            [w, oy],
          ],
          white,
          3,
        );
        const interval = wavelength(entries[0].b.speed, entries[0].b.profile.carrier) / 2;
        for (let z = interval / 2; z < s.height; z += interval) {
          const [x, y] = map([0, 0, z]);
          stroke(
            c,
            [
              [x - 4, y],
              [x + 4, y],
            ],
            '#ffe2ad99',
          );
        }
      }
      const axis = { XY: 2, XZ: 1, YZ: 0 }[s.slice];
      if (s.arrayVisible)
        for (const { b, frame } of entries)
          pose(b).tx.forEach((p, i) => {
            if (Math.abs(p[axis] - o[axis]) <= 5)
              dot(c, map(p), Math.max(2, 3.7 * scale), channel(...frame[i]));
          });
    }
    if (orbit && s.gridVisible) {
      const origin = entries[0]?.b.origin ?? [0, 0, 0];
      const start = map(origin), end = map(add(origin, [0, 0, Math.max(step * 5, 10)]));
      if (Math.hypot(end[0] - start[0], end[1] - start[1]) > 8) {
        stroke(c, [start, end], '#78bbffdd', 2);
        for (let z = step; z <= Math.max(step * 5, 10); z += step) {
          const q = map(add(origin, [0, 0, z]));
          dot(c, q, 2.5, '#78bbff');
          text(c, `${z} mm`, q[0] + 6, q[1] - 4, '#cfe6ff');
        }
        text(c, 'Z+', end[0] - 22, end[1] - 8, '#78bbff');
      }
    }
    const period = Math.max(1, path.length - Number(s.hold));
    const segments = Math.min(2048, path.length * (s.interpolation === 2 ? 4 : 1));
    const curve = { ...s, loops: 0 };
    const points =
      s.path === 'static' && !s.lm
        ? []
        : Array.from({ length: segments + Number(s.hold) }, (_, i) => {
            const at = (i * period) / segments;
            const n = sample(path, curve, (at * s.stepUs) / 1e6);
            if (i === segments) {
              n.p = add(s.center, rotate(r, path.at(-1).p));
              n.rgb = path.at(-1).rgb;
            }
            return { p: map(n.p), rgb: n.rgb, jump: path[Math.ceil(at) % path.length].jump, at };
          });
    // During playback the bright portion is the last 65 ms of travel, not the whole path.
    if (path.length > 1)
      for (let i = 0; i < points.length; i++) {
        const q = points[i];
        if ((!i && s.hold) || (q.jump && s.blank)) continue;
        const age = s.mode === 'tweezers'
          ? loc.index == null ? Infinity : wrap((loc.index - q.at) / period) / s.frequency
          : (wrap(((t * 1e6) / s.stepUs - q.at) / period) * period * s.stepUs) / 1e6;
        const alpha = !t ? 1 : Math.max(0, 1 - age / (0.065 * s.rate || 1e-12));
        if (s.pov && alpha) {
          c.shadowColor = `rgb(${q.rgb})`;
          c.shadowBlur = 8;
        }
        stroke(
          c,
          [points.at(i - 1).p, q.p],
          s.pov ? `rgba(${q.rgb},${0.17 + 0.83 * alpha})` : '#fff9',
          s.pov ? 3 : 1.4,
        );
        c.shadowBlur = 0;
      }
    if (points.length && !s.pov && path.length < 180)
      for (const n of path) dot(c, map(add(s.center, rotate(r, n.p))), 1.7, white);
    if (!s.particle || !t) this.particles = [];
    this.particles ??= [];
    const dt = t - (this.lastTime ?? t);
    this.lastTime = t;
    this.handles = [];
    if (s.targetVisible)
      for (const [i, src] of activeSources(s, t).entries()) {
        const target = add(loc.p, rotate(r, sourcePoint(src, t))),
          [x, y] = map(target);
        if (!Number.isFinite(x)) continue;
        this.handles.push({ x, y, point: target });
        this.focusScreen = [x, y];
        if (s.particle) {
          const q = (this.particles[i] = trackParticle(
            this.particles[i],
            target,
            dt,
            s.stiffness,
            s.damping,
          ));
          stroke(c, [[x, y], map(q.p)], '#ffd98a77');
          dot(c, map(q.p), 7, warm);
        }
        dot(c, [x, y], 13, '#061216', 4);
        dot(c, [x, y], 13, white, 1.6);
        dot(c, [x, y], 5, `rgb(${loc.rgb})`);
        stroke(
          c,
          [
            [x - 22, y],
            [x - 9, y],
          ],
          white,
          2,
        );
        stroke(
          c,
          [
            [x + 9, y],
            [x + 22, y],
          ],
          white,
          2,
        );
      }

    this.arrows = [];
    if (orbit && this.tool === 'move' && s.targetVisible) {
      const [x, y] = map(s.center);
      for (let i = 0; i < 3; i++) {
        const axis = cam.axis(s.center, i, h);
        if (!axis) continue;
        const arm = Math.min(78, 0.2 * w, 0.25 * h);
        const p = [x + axis.dx * arm, y + axis.dy * arm];
        stroke(c, [[x, y], p], colors[i], 2);
        dot(c, p, 11, colors[i]);
        text(c, 'XYZ'[i], p[0] - 3.6, p[1] + 4, ink);
        this.arrows.push({ x: p[0], y: p[1], ...axis });
      }
    }
    this.scaleBar(c, w, h, scale, step);
  }
  scaleBar(c, w, h, scale, step, depth = false) {
    const y = h - 22;
    if (w > 480 || depth) {
      stroke(
        c,
        [
          [20, y - 5],
          [20, y],
          [20 + step * scale, y],
          [20 + step * scale, y - 5],
        ],
        white,
        1.3,
      );
      text(c, `${step} mm`, 20, y - 11);
    }
  }
  aperture(b, s, frame, selected) {
    const c = this.a;
    c.fillStyle = ink;
    c.fillRect(0, 0, 440, 440);
    dot(c, [220, 220], 202, '#34454a', 2);
    dot(c, [220, 220], 211, '#334750', 1);
    this.hits = b.profile.coordinates.map(([x, y], i) => {
      const p = [220 + x * 0.0039, 220 - y * 0.0039],
        tr = (s.mode === 'cal' ? b.draft : b.trims).channels[i];
      const [ph, l] =
        s.layer === 'trim'
          ? [tr.phase, tr.enabled ? tr.gain / 2 : 0]
          : s.layer === 'echo'
            ? [80, (b.cal?.amplitude[i] ?? 0) / 2]
            : frame[i];
      dot(c, p, 16, channel(ph, l));
      dot(c, p, 16, selected.has(i) ? white : b.cal?.bad[i] ? '#ff4530' : '#77878d', selected.has(i) ? 3 : 1);
      const a = (tau * ph) / 256;
      if (l) stroke(c, [p, [p[0] + 12 * Math.sin(a), p[1] - 12 * Math.cos(a)]], '#101a20', 2.5);
      else stroke(c, [add(p, [-5, 5]), add(p, [5, -5])], '#999', 2);
      return p;
    });
    for (const [x, y] of microphones) {
      const p = [220 + 3.9 * x, 220 - 3.9 * y];
      dot(c, p, 10, ink);
      dot(c, p, 6, white, 2);
    }
  }
}
const channel = (p, l) =>
  l ? `hsl(${((p * 360) / 256 + 155) % 360} 65% ${22 + clamp(l, 0, 128) * 0.34}%)` : '#273338';
function rangeRing(r, radius) {
  const z = r * Math.sqrt(1 - radius * radius);
  return Array.from({ length: 73 }, (_, i) => {
    const angle = (tau * i) / 72;
    return [r * radius * Math.cos(angle), r * radius * Math.sin(angle), z];
  });
}

export function scope(canvas, lines, iq, grid) {
  const c = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height;
  c.fillStyle = ink;
  c.fillRect(0, 0, w, h);
  if (grid) {
    const { values, n } = grid,
      m = values.length / n,
      max = Math.max(...values) || 1;
    values.forEach((v, i) => {
      c.fillStyle = `rgb(${color(v / max)})`;
      c.fillRect(((i % n) * w) / n, (Math.floor(i / n) * h) / m, w / n + 1, h / m + 1);
    });
    return;
  }
  for (let i = 1; i < 8; i++)
    stroke(
      c,
      [
        [(i * w) / 8, 0],
        [(i * w) / 8, h],
      ],
      '#ffffff20',
    );
  if (iq) {
    const m = Math.max(1, ...iq.flat().map(Math.abs));
    iq.forEach(([x, y]) => dot(c, [w / 2 + (x * h * 0.45) / m, h / 2 - (y * h * 0.45) / m], 2, ice));
    return;
  }
  lines.forEach((line, i) => {
    const max = Math.max(...line, 1e-12),
      min = Math.min(...line, 0);
    stroke(
      c,
      line.map((x, j) => [(j * w) / line.length, h - 7 - ((h - 14) * (x - min)) / (max - min)]),
      [ice, warm, '#bfd473', '#c790fc'][i],
      2,
    );
  });
}

export function waterfall(canvas, power) {
  const ctx = canvas.getContext('2d'),
    w = canvas.width,
    h = canvas.height;
  ctx.drawImage(canvas, 0, 0, w, h - 4, 0, 4, w, h - 4);
  const peak = Math.max(...power) || 1;
  for (let x = 0; x < w; x++) {
    const a = Math.floor((x * power.length) / w),
      b = Math.ceil(((x + 1) * power.length) / w);
    const v = Math.max(...power.slice(a, b)) / peak;
    ctx.fillStyle = `rgb(${color(1 + Math.log10(v || 1e-9) / 3)})`;
    ctx.fillRect(x, 0, 1, 4);
  }
}
