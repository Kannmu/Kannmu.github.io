import {
  tau,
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
import { renderer, hardware } from './volume.mjs';
import { heat, pressure, volume } from './pressure.mjs';
export { pressure };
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
export function axes(s, pan = [0, 0]) {
  const a = s.cutAngle * rad,
    co = Math.cos(a),
    si = Math.sin(a);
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
  if (s.slice === 'tilt')
    return [
      [1, 0, 0],
      [0, si, co],
      [
        pan[0],
        s.center[1] + s.offset + si * (pan[1] - s.center[2]),
        s.center[2] + co * (pan[1] - s.center[2]),
      ],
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
      k = tau / wavelength(b.speed);
    frame.forEach(([ph, l], i) => {
      if ((!l && !includeSilent) || !b.enabled) return;
      const q = [...tx[i], ...normal, k, (ph * tau) / 256, Math.sin((l * Math.PI) / 256)];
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
function drawHeat(c, s, h, t, canvas, width, height) {
  const { W, H, max, low, minIndex, data, energy } = h;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d'),
    img = ctx.createImageData(W, H);
  data.forEach(([m, a], i) => {
    const relative = max ? m / max : 0,
      angle = a - (s.travel ? tau * t : 0);
    const val = energy
      ? (m - low) / (max - low || 1)
      : s.field === 'db'
        ? 1 + Math.log10(relative || 1e-9) / 1.6
        : relative;
    let rgb =
      s.field === 'phase'
        ? [0, 2, 4].map((k) => (140 + 105 * Math.cos(angle + k)) * Math.min(1, relative * 6))
        : color(s.travel && !energy ? val * (0.65 + 0.35 * Math.cos(angle)) : val);
    if (
      s.iso &&
      !energy &&
      s.field !== 'phase' &&
      max &&
      i > W &&
      [0.708, 0.251].some((a) => m >= a * max && (data[i - 1][0] < a * max || data[i - W][0] < a * max))
    )
      rgb = [215, 243, 238];
    img.data.set([...rgb, 255], 4 * i);
  });
  ctx.putImageData(img, 0, 0);
  c.save();
  c.scale(width / (5 * W), height / (5 * H));
  c.drawImage(canvas, 0, 0, 5 * W, 5 * H);
  if (energy && low < 0) dot(c, [(minIndex % W) * 5, Math.floor(minIndex / W) * 5], 7, white, 2);
  if (s.field === 'force')
    for (let j = 4; j < H - 1; j += 6)
      for (let i = 4; i < W - 1; i += 6) {
        const k = j * W + i,
          x = i * 5,
          y = j * 5,
          dx = data[k - 1][0] - data[k + 1][0],
          dy = data[k - W][0] - data[k + W][0];
        const d = Math.hypot(dx, dy);
        if (d < (max - low) * 0.001 || !d) continue;
        const end = [x + (dx * 11) / d, y + (dy * 11) / d];
        stroke(c, [[x, y], end], white);
        dot(c, end, 1.8, white);
      }
  c.restore();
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
  const min = [-72, -72, side ? -72 : 0],
    max = [72, 72, side ? 72 : 144];
  if (side) {
    min[0] = 0;
    max[0] = s.gap;
  }
  if (mirror || s.layout === 'dual') max[2] = mirror ? s.height : s.gap;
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
  if (mirror) {
    min[2] = 0;
    max[2] = s.height;
  }
  return { min, size: sub(max, min) };
}
const colors = ['#ff8576', '#89d9a1', '#78bbff'];
const spacing = (scale) => {
  const base = 10 ** Math.floor(Math.log10(85 / scale));
  return +(base * (scale * base < 15 ? 5 : scale * base < 36 ? 2 : 1)).toPrecision(3);
};

// Without WebGL, project the same worker's voxels as a depth-sorted point cloud.
function cloud(c, s, entries, loc, data, map, scale, step, t) {
  if (s.gridVisible)
    for (let j = -12; j <= 12; j++) {
      const v = j * step;
      stroke(c, [map([-12 * step, v, 0]), map([12 * step, v, 0])], '#91c2d125');
      stroke(c, [map([v, -12 * step, 0]), map([v, 12 * step, 0])], '#91c2d125');
    }
  const points = [];
  if (s.arrayVisible) {
    const objects = hardware(s, entries, loc);
    for (let i = 0; i < objects.length; i += 15) {
      const p = map(objects.slice(i, i + 3)),
        r = objects[i + 9] * scale;
      if (objects[i + 11] === 2)
        points.push([p, r, `rgb(${objects.slice(i + 12, i + 15).map((v) => v * 255)})`]);
    }
  }
  if (data && s.fieldVisible) {
    const { n, box, voxels } = data,
      cut = 10 ** (s.cutoff / 20);
    for (let k = 0; k < n ** 3; k++) {
      const m = voxels[4 * k] / 255;
      if (m <= cut) continue;
      const f = Math.log(m / cut) / Math.log(1 / cut);
      const p = map(box.min.map((v, i) => v + box.size[i] * (((Math.floor(k / n ** i) % n) + 0.5) / n)));
      const a = Math.atan2(voxels[4 * k + 2] - 128, voxels[4 * k + 1] - 128) - (s.travel ? tau * t : 0);
      const rgb =
        s.field === 'phase'
          ? [0, 2, 4].map((v) => 140 + 105 * Math.cos(v + a))
          : color(s.field === 'linear' ? m : f);
      points.push([
        p,
        ((scale * box.size[0]) / n) * 0.66,
        `rgba(${rgb},${((f * f * s.opacity) / 100) * (s.travel ? 0.65 + 0.35 * Math.cos(a) : 1)})`,
      ]);
    }
  }
  for (const [p, r, fill] of points.sort(([a], [b]) => a[2] - b[2])) dot(c, p, r, fill);
}

export class View {
  constructor(canvas, aperture, glCanvas) {
    this.c = canvas.getContext('2d');
    this.a = aperture.getContext('2d');
    this.tmp = document.createElement('canvas');
    this.glCanvas = glCanvas;
    this.camera = new OrbitCamera();
    this.tool = 'orbit';
    this.id = 0;
    this.pan = [0, 0];
    const init = () => {
      try {
        this.gl = renderer(glCanvas);
      } catch (error) {
        console.warn(error);
        this.gl = null;
      }
      this.updated = true;
    };
    init();
    glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.gl = null;
      this.updated = true;
    });
    glCanvas.addEventListener('webglcontextrestored', init);
    new ResizeObserver(() => {
      // Keep relative zoom when a mobile bottom sheet or a side panel opens.
      if (this.fit) {
        const span = this.fit.measure(Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
        this.camera.span *= span / this.fit.span;
        this.fit.span = span;
      }
      this.updated = true;
    }).observe(canvas);
    try {
      this.worker = new Worker(import.meta.resolve('./pressure.mjs'), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.id !== this.id) return;
        this.pending = false;
        this.result = data;
        this.updated = true;
      };
      this.worker.onerror = () => {
        this.worker.terminate();
        this.worker = null;
        this.pending = false;
        this.key = null;
        this.updated = true;
      };
    } catch {
      this.worker = null;
    }
  }
  reset(s, focus = false, boards = []) {
    const w = this.c.canvas.clientWidth || 1,
      h = this.c.canvas.clientHeight || 1;
    const extent = s.layout === 'dual' || s.layout === 'side' ? s.gap : s.layout === 'down' ? s.height : 90;
    const side = s.layout === 'side';
    let center = side ? [extent / 2, 0, 0] : [0, 0, extent * (s.layout === 'up' ? 0.605 : 0.5)];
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
      const p = focus ? s.center : center;
      this.pan = [
        s.slice === 'YZ' ? p[1] : p[0],
        s.slice === 'XY' ? p[1] : s.slice === 'tilt' ? s.center[2] : p[2],
      ];
      if (!focus) s.span = Math.max(148, ((extent + 64) * w) / h);
      s.offset = 0;
    }
    this.updated = true;
  }
  zoom(s, factor, x, y) {
    const { clientWidth: w, clientHeight: h } = this.c.canvas;
    if (s.slice === '3D') {
      const cam = this.camera;
      cam.zoom(clamp(cam.span * factor, 8, 4000) / cam.span, w, h, x, y);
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
    if (this.pending || (orbit && !s.fieldVisible)) return;
    const sources = emitters(s, entries, orbit);
    // Relative plots are invariant to a common nonzero gain (e.g. AM).
    const peak = sources.reduce((v, a) => Math.max(v, a[8]), 0);
    if (peak) for (const a of sources) a[8] /= peak;
    const [u, v, o] = axes(s, this.pan);
    const W = Math.max(1, Math.round(Math.min(256, (w / h) * 240)));
    const input = orbit
      ? { sources, box: fieldBox(s, entries, loc, t), refine: !!this.gl }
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
    const key = JSON.stringify(input);
    if (key === this.key) return;
    this.key = key;
    if (this.worker) {
      this.pending = true;
      this.worker.postMessage({ ...input, id: ++this.id });
    } else
      this.result = orbit
        ? volume({ ...input, n: 21, reuse: true })
        : heat(input, 120, Math.round((120 * h) / w));
  }
  draw(s, entries, path, loc, t, playing) {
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
    this.glCanvas.hidden = !orbit || !this.gl;
    if (orbit) {
      const data = this.result?.voxels ? this.result : null;
      if (this.gl) this.gl(cam, s, entries, loc, t, data, step, w, h, playing || this.fast);
      else cloud(c, s, entries, loc, data, map, scale, step, t);
    } else {
      if (this.result?.data) drawHeat(c, s, this.result, t, this.tmp, w, h);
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
        const interval = wavelength(entries[0].b.speed) / 2;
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
      if (s.arrayVisible && (s.slice !== 'XY' || s.layout === 'side'))
        for (const { b, frame } of entries)
          pose(b).tx.forEach((p, i) => dot(c, map(p), Math.max(2, 3.7 * scale), channel(...frame[i])));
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
        const age = (wrap(((t * 1e6) / s.stepUs - q.at) / period) * period * s.stepUs) / 1e6;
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
    const y = h - 22;
    if (w > 480) {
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
        tr = b.draft.channels[i];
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
