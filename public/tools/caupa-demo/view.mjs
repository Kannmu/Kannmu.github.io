import {
  tau,
  rad,
  add,
  sub,
  mul,
  rotate,
  rotation,
  pose,
  wavelength,
  clamp,
  activeSources,
  sourcePoint,
  microphones,
  illumination,
  byte,
  wrap,
} from './field.mjs';
import { sample } from './path.mjs';
import { heat, pressure } from './pressure.mjs';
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
  c.font = '15px ui-monospace, monospace';
  c.fillText(msg, x, y);
}
export function axes(s) {
  const a = s.cutAngle * rad,
    co = Math.cos(a),
    si = Math.sin(a);
  if (s.slice === 'XY')
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, s.center[2] + s.offset],
    ];
  if (s.slice === 'YZ')
    return [
      [0, 1, 0],
      [0, 0, 1],
      [s.center[0] + s.offset, 0, s.span * 0.3],
    ];
  if (s.slice === 'tilt')
    return [
      [1, 0, 0],
      [0, si, co],
      [0, s.center[1] + s.offset, s.center[2]],
    ];
  return [
    [1, 0, 0],
    [0, 0, 1],
    [0, s.center[1] + s.offset, s.span * 0.3],
  ];
}
export function slicePoint(s, x, y) {
  const [u, v, o] = axes(s);
  return add(o, add(mul(u, s.span * x), mul(v, s.span * y)));
}
// Monochromatic point-source approximation. Include the rigid plane by imaging the aperture.
export function emitters(s, entries) {
  const sources = [];
  for (const { b, frame } of entries) {
    const { tx, normal } = pose(b),
      k = tau / wavelength(b.speed);
    frame.forEach(([ph, l], i) => {
      if (!l || !b.enabled) return;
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
function drawHeat(c, s, h, t, canvas) {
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
  c.drawImage(canvas, 0, 0, 720, 500);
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
export class View {
  constructor(canvas, aperture) {
    this.c = canvas.getContext('2d');
    this.a = aperture.getContext('2d');
    this.tmp = document.createElement('canvas');
    this.yaw = -24;
    this.pitch = 24;
    this.last = 0;
    try {
      this.worker = new Worker(import.meta.resolve('./pressure.mjs'), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        this.h = data;
        this.pending = false;
        this.updated = true;
      };
      this.worker.onerror = () => {
        this.worker.terminate();
        this.worker = null;
        this.pending = false;
        this.need = true;
      };
    } catch {
      this.worker = null;
    }
  }
  updateHeat(s, entries, dirty) {
    this.need ||= dirty;
    if (this.pending) return;
    const changed =
      s.alternate ||
      s.sources.some((q) => q.motion !== 'off') ||
      s.path !== 'static' ||
      s.lm ||
      s.rpm ||
      s.scan !== 'off' ||
      s.beam === 'formula' ||
      s.engine.endsWith('Seq');
    if (this.h && !this.need && (!changed || performance.now() - this.last < 150)) return;
    const [u, v, o] = axes(s);
    const input = {
      sources: emitters(s, entries),
      energy: s.field === 'potential' || s.field === 'force',
      span: s.span,
      u,
      v,
      o,
    };
    if (this.worker) {
      this.pending = true;
      this.worker.postMessage(input);
    } else this.h = heat(input);
    this.need = false;
    this.last = performance.now();
  }
  draw(s, entries, path, loc, t, dirty) {
    const c = this.c,
      orbit = s.slice === '3D',
      scale = 720 / s.span;
    c.fillStyle = ink;
    c.fillRect(0, 0, 720, 500);
    const [u, v, o] = axes(s),
      r = rotation(s.angles),
      R = rotation([this.pitch, 0, this.yaw]);
    const pivot =
      s.layout === 'dual' ? [0, 0, s.gap / 2] : s.layout === 'side' ? [s.gap / 2, 0, 0] : [0, 0, s.span * 0.28];
    this.dragPlane = ([dx, dy]) => mul(add(mul(R[0], dx), mul(R[2], -dy)), 1 / scale);
    const map = (p) => {
      let [x, y] = rotate([u, v], sub(p, o));
      if (orbit) {
        const [a, d, z] = rotate(R, sub(p, pivot));
        const k = 1 / (1 + clamp(d / s.span, -0.8, 2) * 0.4);
        x = a * k;
        y = z * k;
      }
      return [360 + x * scale, 250 - y * scale];
    };
    if (!orbit) {
      this.updateHeat(s, entries, dirty);
      if (this.h) drawHeat(c, s, this.h, t, this.tmp);
      this.updated = false;
    }
    const spacing = 10 ** Math.floor(Math.log10(s.span / 6));
    const step = spacing * (s.span / spacing > 24 ? 5 : s.span / spacing > 12 ? 2 : 1);
    for (let i = -10; i <= 10; i++) {
      const j = i * step,
        axis = i ? '#e6f0ef1c' : '#e6f0ef4a';
      if (orbit) {
        stroke(c, [map([j, -80, 0]), map([j, 80, 0])], axis);
        stroke(c, [map([-80, j, 0]), map([80, j, 0])], axis);
      } else {
        stroke(
          c,
          [
            [360 + j * scale, 0],
            [360 + j * scale, 500],
          ],
          axis,
        );
        const y = 250 + (o[2] - j) * scale;
        const row = s.slice === 'XY' || s.slice === 'tilt' ? 250 - j * scale : y;
        stroke(
          c,
          [
            [0, row],
            [720, row],
          ],
          axis,
        );
      }
    }
    if (s.layout === 'down' && s.slice !== 'XY') {
      const edge = (x) => (s.slice === 'YZ' ? [0, x, 0] : [x, 0, 0]);
      stroke(c, [map(edge(-100)), map(edge(100))], white, 3);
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
          1,
        );
      }
    }
    for (const { b, frame } of entries) {
      const { tx, world } = pose(b);
      if (orbit) {
        const outer = Array.from({ length: 65 }, (_, i) =>
          map(world([52 * Math.cos((tau * i) / 64), 52 * Math.sin((tau * i) / 64), 6])),
        );
        c.fillStyle = '#23343a';
        stroke(c, outer, '#839a9f', 4);
        c.fill();
        tx.forEach((p, i) => {
          const pt = map(p);
          c.save();
          c.translate(...pt);
          c.scale(1, 0.6);
          dot(c, [0, 0], scale * 4.5, '#91a5a5');
          dot(c, [0, 0], scale * 3.7, '#142128');
          dot(c, [0, 0], scale * 2.5, channel(...frame[i]));
          c.restore();
        });
        const gain = (s.mode === 'cal' ? b.draft : b.trims).rgb;
        const light = (
          b.independent ? illumination({ ...s, color: b.color, paint: 'fixed' }, 0, 128, 0) : loc.rgb
        ).map((v, i) => byte((v * gain[i] * b.brightness) / 65025));
        for (const x of [-1, 1])
          for (const y of [-1, 1]) dot(c, map(world([33 * x, 33 * y, 9])), 4, `rgb(${light})`);
      } else if (s.slice !== 'XY' || s.layout === 'side') {
        tx.forEach((p, i) => dot(c, map(p), Math.max(2, 3.7 * scale), channel(...frame[i])));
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
    for (const [i, src] of activeSources(s, t).entries()) {
      const target = add(loc.p, rotate(r, sourcePoint(src, t))),
        [x, y] = map(target);
      if (s.particle) {
        const q = (this.particles[i] = trackParticle(this.particles[i], target, dt, s.stiffness, s.damping));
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
    text(c, `${s.slice}   ${loc.p.map((v) => v.toFixed(1)).join('   ')} mm`, 18, 28);
    stroke(
      c,
      [
        [20, 469],
        [20, 477],
        [20 + step * scale, 477],
        [20 + step * scale, 469],
      ],
      white,
      2,
    );
    text(c, `${step} mm`, 20, 461);
    if (!orbit && this.h && s.field !== 'phase') {
      c.fillStyle = '#0b1923d9';
      c.fillRect(546, 441, 168, 47);
      for (let i = 0; i < 140; i++) {
        c.fillStyle = `rgb(${color(i / 140)})`;
        c.fillRect(557 + i, 469, 1, 8);
      }
      text(
        c,
        s.field === 'db' ? '−32         0 dB' : this.h.energy ? 'min          max' : '0              1',
        555,
        460,
      );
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
