import { coordinates } from './coordinates.mjs';
import { compileScalar } from '../shared/scalar-expression.mjs';
import { parseColor } from '../shared/color-values.mjs';
import { join, position } from './protocol.mjs';

export const tau = 2 * Math.PI,
  rad = tau / 360,
  wrap = (x) => x - Math.floor(x),
  clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const byte = (v, max = 255) => Math.round(clamp(v, 0, max)),
  phase = (v) => Math.round(v) & 255;
export const add = (p, q) => p.map((v, i) => v + q[i]),
  sub = (p, q) => p.map((v, i) => v - q[i]),
  mul = (p, k) => p.map((v) => v * k);
export const length = (p) => Math.hypot(...p),
  dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
export const transpose = (m) => m[0].map((_, i) => m.map((r) => r[i]));
export const rotate = (m, p) => m.map((r) => dot(r, p));
export const compose = (m, n) => transpose(transpose(n).map((p) => rotate(m, p)));
export function rotation([x, y, z]) {
  const [a, c, e] = [x, y, z].map((t) => Math.cos(t * rad)),
    [b, d, f] = [x, y, z].map((t) => Math.sin(t * rad));
  return [
    [e * c, e * d * b - f * a, e * d * a + f * b],
    [f * c, f * d * b + e * a, f * d * a - e * b],
    [-d, c * b, c * a],
  ];
}
// Firmware us_calibration.c, in MIC_READ / MIC_DATA wire order.
export const microphones = [
  [-43.305, 24.994],
  [43.298, 24.994],
  [0, 0],
  [-0.004, -49.994],
];
export const centerMic = 2;
export const nominalHz = 40000;
export const wavelength = (speed, carrier = nominalHz) => (1000 * speed) / carrier;
export const envelopeRate = (b, s) => b.profile.carrier / s.outputDivider;
export const sameCarrier = (boards) => boards.every((b) => b.profile.carrier === boards[0].profile.carrier);
export const planePhase = (dir, x, y, z, k) => (dot(dir, [x, y, z - 7]) * k * 256) / tau;
export const neutral = () => ({
  channels: Array.from({ length: 84 }, () => ({ phase: 0, gain: 255, enabled: 1 })),
  rgb: [255, 255, 255],
});
export function board(i = 0) {
  const trims = neutral();
  return {
    profile: { coordinates, carrier: nominalHz, timebase: 1e6, arena: 65536, generation: null },
    trims,
    draft: structuredClone(trims),
    master: 255,
    brightness: 255,
    steps: 8,
    name: String.fromCharCode(65 + i),
    enabled: true,
    speed: 343,
    syncMode: 0,
    trim: 0,
    bias: i ? 128 : 0,
    origin: [0, 0, i * 140],
    angles: [i ? 180 : 0, 0, 0],
    color: '#ff8939',
    independent: false,
    edits: {},
    frames: [],
  };
}
export function pose(b) {
  const R = rotation(b.angles),
    inverse = transpose(R);
  const world = (p) => add(b.origin, rotate(R, sub(p, [0, 0, 7])));
  return {
    R,
    inverse,
    world,
    normal: rotate(R, [0, 0, 1]),
    local: (p) => add(rotate(inverse, sub(p, b.origin)), [0, 0, 7]),
    tx: b.profile.coordinates.map((p) => world(mul(p, 0.001))),
  };
}
// The board-local Euler transform for a trajectory of relative offsets already in board axes.
export function transform(b, s) {
  const a = pose(b),
    m = compose(compose(a.inverse, rotation(s.angles)), a.R),
    c = Math.hypot(m[0][0], m[1][0]);
  const angles =
    c > 1e-7
      ? [Math.atan2(m[2][1], m[2][2]), Math.atan2(-m[2][0], c), Math.atan2(m[1][0], m[0][0])]
      : [0, Math.atan2(-m[2][0], c), Math.atan2(-m[0][1], m[1][1])];
  return join(position(a.local(s.center)), position(mul(angles, 1 / rad)));
}
// Single and opposed presets address only the boards pictured in the viewport.
export function participants(boards, s) {
  if (s.layout === 'free') return boards;
  if (s.layout === 'side' || s.layout === 'dual') return boards.slice(0, 2);
  return [boards[s.primary] ?? boards[0]];
}
export function arrange(boards, s) {
  if (s.layout === 'free') return;
  boards.forEach((b, i) => {
    const side = s.layout === 'side',
      down = s.layout === 'down';
    if (s.layout === 'up') {
      b.origin = [0, 0, 0];
      b.angles = [0, 0, 0];
      return;
    }
    b.origin = down
      ? [0, 0, s.height]
      : side
        ? [i * s.gap, i * s.dx, (s.elevation ?? 0) + i * s.dy]
        : [i * s.dx, i * s.dy, (s.elevation ?? 0) + i * s.gap];
    b.angles = down ? [180, 0, 0] : side ? [0, i ? -90 : 90, 0] : [i ? 180 : 0, 0, 0];
    if (i && !down) b.angles = add(b.angles, [s.tiltX, s.tiltY, 0]);
  });
}
export function defaults() {
  return {
    primary: 0,
    pairName: 'A-B',
    particle: false,
    stiffness: 75,
    damping: 0.75,
    spin: [0, 0, 0],
    gridVisible: true,
    arrayVisible: true,
    fieldVisible: true,
    targetVisible: true,
    cutoff: -26,
    surfaces: false,
    opacity: 85,
    mode: 'haptics',
    preset: 'point',
    engine: 'direct',
    layout: 'up',
    height: 90,
    elevation: 0,
    gap: 140,
    dx: 0,
    dy: 0,
    tiltX: 0,
    tiltY: 0,
    center: [0, 0, 80],
    angles: [0, 0, 0],
    sources: [source()],
    gain: 255,
    level: 128,
    calibrated: true,
    linear: false,
    color: '#ff8038',
    paint: 'fixed',
    blank: true,
    cycles: 1,
    lightHz: 4,
    path: 'static',
    sides: 6,
    segments: 4,
    segmentColors: ['#ff8636', '#f8d352', '#52d7c2', '#749cff'],
    extrude: false,
    radius: 20,
    stretch: 1,
    rise: 10,
    text: 'SEU',
    custom: [],
    formula: ['cos(u)', 'sin(u)', 'sin(3*u)'],
    nodes: 128,
    interpolation: 2,
    hz: 4000,
    stepUs: 7813,
    loops: 0,
    maxSpeed: 0,
    maxAccel: 0,
    hold: false,
    keep: true,
    rate: 1,
    ease: 0,
    am: false,
    amHz: 200,
    depth: 100,
    distance: 2,
    volume: 35,
    listenGain: 36,
    suppression: 85,
    aimX: 0,
    aimY: 0,
    wave: 'sine',
    duty: 50,
    initial: 0,
    amExpression: '(1+sin(2*pi*200*t))/2',
    attack: 5,
    decay: 20,
    sustain: 100,
    release: 40,
    sustainLevel: 0.6,
    lm: false,
    lmHz: 100,
    lmWave: 'sine',
    axis: [1, 0, 0],
    jitter: 1,
    beam: 'focus',
    alternate: false,
    theta: 0,
    phi: 0,
    cone: 15,
    charge: 1,
    split: 0.6,
    delta: 128,
    axisAngle: 0,
    rpm: 0,
    weights: [1, 1, 1],
    scan: 'off',
    sweep: 30,
    sweepHz: 0.5,
    taper: 'none',
    falloff: 1,
    iterations: 0,
    phaseOnly: false,
    phaseExpr: '128*theta/pi',
    levelExpr: '128',
    variable: 'level',
    from: 0,
    to: 128,
    increment: 8,
    dwell: 0.5,
    scanLoops: 1,
    input: 48000,
    outputDivider: 1,
    prebuffer: 2048,
    signal: 'sine',
    tone: 440,
    tone2: 880,
    duration: 2,
    mod: 'sr',
    bias: 64,
    index: 85,
    preGain: 0,
    hp: 20,
    lp: 18000,
    ratio: 1,
    soft: false,
    seek: 0,
    end: 0,
    loop: true,
    continuous: false,
    baseband: false,
    start: 8,
    step: 2,
    width: 2,
    count: 48,
    fft: 512,
    probe: 'plane',
    pulse: 8,
    coherent: false,
    differential: false,
    averages: 1,
    gridLayer: 'power',
    feedback: 'off',
    smooth: 0.35,
    mapping: 1,
    grid: 8,
    extent: 40,
    wait: false,
    withMic: false,
    layer: 'drive',
    slice: '3D',
    field: 'db',
    span: 160,
    offset: 0,
    cutAngle: 30,
    iso: true,
    pov: false,
    travel: true,
    section: 'none',
    cutOffset: 0,
    temperature: 20,
    gas: 'air',
    pad: false,
    bindings: ['x', 'y', 'yaw', 'z', 'gain', 'gain'],
    streamHz: 60,
  };
}
export function modulation(shape, t, s) {
  const x = wrap(t + s.initial / 360);
  switch (shape) {
    case 'square':
      return +(x < 0.5);
    case 'pulse':
      return +(x < s.duty / 100);
    case 'triangle':
      return 1 - 2 * Math.abs(x - 0.5);
    case 'saw':
      return x;
    case 'gaussian':
      return Math.exp(-0.5 * ((x - 0.5) / 0.1) ** 2);
    case 'noise':
      return wrap(Math.sin(Math.floor(t * 64) * 437.1) * 1e4);
    case 'heart':
      return Math.exp(-((x - 0.15) ** 2) * 500) + 0.7 * Math.exp(-((x - 0.38) ** 2) * 500);
    default:
      return 0.5 + 0.5 * Math.sin(tau * x);
  }
}
export function amplitude(s, t) {
  if (!s.am) return 1;
  let a = modulation(s.wave, t * s.amHz, s);
  if (s.wave === 'custom') a = s.amFn({ t });
  if (s.wave === 'adsr') {
    const { attack: A, decay: D, sustain: S, release: R, sustainLevel: L } = s;
    const ms = (t * 1000) % (A + D + S + R);
    a =
      ms < A
        ? ms / A
        : ms < A + D
          ? 1 - ((1 - L) * (ms - A)) / D
          : ms < A + D + S
            ? L
            : L * (1 - (ms - A - D - S) / R);
  }
  return clamp(1 - (s.depth / 100) * (1 - a), 0, 1);
}
export function formulas(s) {
  const names = ['x', 'y', 'z', 'r', 'theta', 'idx', 't'];
  if (s.beam === 'formula') {
    s.phaseFn = compileScalar(s.phaseExpr, names);
    s.levelFn = compileScalar(s.levelExpr, names);
  }
  if (s.wave === 'custom') s.amFn = compileScalar(s.amExpression, ['t']);
}
export function illumination(s, u, level, z) {
  let color = s.color;
  if (s.paint === 'segments')
    color = s.segmentColors[Math.min(s.segments - 1, Math.floor(wrap(u) * s.segments))] ?? s.color;
  if (s.paint === 'hue' || s.paint === 'height')
    color = `hsl(${360 * (s.paint === 'height' ? 0.38 * (1 + z / Math.max(1, s.rise)) : u * s.cycles)} 95% 58%)`;
  const { r, g, b } = parseColor(color);
  return [r, g, b].map((v) =>
    byte(v * (s.paint === 'level' ? level / 128 : s.paint === 'flash' ? +(wrap(u * s.lightHz) < 0.5) : 1)),
  );
}
export const source = (x = 0, y = 0, z = 0) => ({
  p: [x, y, z],
  phase: 0,
  amp: 255,
  motion: 'off',
  radius: 5,
  hz: 1,
  offset: 0,
});
export function sourcePoint(q, t = 0) {
  if (!q.motion || q.motion === 'off') return q.p;
  const a = tau * t * q.hz + q.offset * rad;
  return add(
    q.p,
    mul([Math.cos(a), q.motion === 'orbit' ? Math.sin(a) : 0, q.motion === 'helix' ? Math.sin(a) : 0], q.radius),
  );
}
export function activeSources(s, t = 0) {
  if (!s.alternate || s.mode !== 'audio' || s.beam !== 'focus') return s.sources;
  return [s.sources[Math.floor(t * s.sweepHz) % s.sources.length]];
}
export function targets(s, location, b, kernel = false) {
  const a = pose(b),
    r = rotation(s.angles);
  const points = activeSources(s, location?.t);
  return points.map((q) => ({
    p: kernel ? rotate(a.inverse, q.p) : a.local(add(location.p, rotate(r, sourcePoint(q, location.t)))),
    amp: kernel ? q.amp : byte((q.amp * location.amp) / 255),
    phase: phase(q.phase + b.bias),
  }));
}
// Phase conjugation in firmware time-delay convention, then optional iterative back-projection.
function focus(weights, matrix, iterations) {
  let offsets = weights.map((w) => (w.phase * tau) / 256),
    out;
  for (let n = 0; n <= iterations; n++) {
    out = matrix[0].map((_, j) => {
      let re = 0,
        im = 0;
      for (let i = 0; i < weights.length; i++) {
        const a = offsets[i] + matrix[i][j],
          g = weights[i].amp;
        re += g * Math.cos(a);
        im += g * Math.sin(a);
      }
      return [Math.atan2(im, re), Math.hypot(re, im)];
    });
    if (n < iterations)
      offsets = matrix.map((row, i) => {
        let re = 0,
          im = 0;
        row.forEach((v, j) => {
          re += Math.cos(out[j][0] - v);
          im += Math.sin(out[j][0] - v);
        });
        return Math.atan2(im, re);
      });
  }
  return out;
}
// A single target phase vector is iterated against all active apertures. The board
// bias is applied afterwards so opposed arrays can deliberately form a pressure node.
export function jointFocus(s, boards, location) {
  const active = boards.filter((b) => b.enabled);
  if (!s.iterations || activeSources(s, location.t).length < 2 || active.length < 2 || !sameCarrier(active)) return null;
  const r = rotation(s.angles);
  const tx = active.flatMap((b) => pose(b).tx.map((p) => ({ p, k: tau / wavelength(b.speed, b.profile.carrier) })));
  const matrix = s.sources.map((q) => {
    const p = add(location.p, rotate(r, sourcePoint(q, location.t)));
    return tx.map((c) => -c.k * length(sub(p, c.p)));
  });
  const values = focus(
    s.sources.map((q) => ({ ...q, amp: byte((q.amp * location.amp) / 255) })),
    matrix,
    s.iterations,
  );
  return new Map(
    active.map((b, i) => [b, values.slice(84 * i, 84 * (i + 1)).map(([a, l]) => [a + (b.bias * tau) / 256, l])]),
  );
}
// World mm from the emitting face. Only pose.local adds the microphone offset.
export function trapPoint([x, y, z]) {
  if (![x, y, z].every(Number.isFinite)) throw RangeError('XYZ');
  const scale = 22 / Math.max(22, Math.hypot(x, y));
  return [x * scale, y * scale, clamp(z, 28, 60)];
}
export const trapMode = (mode, p) => mode === 'vortexBottle' && p[2] > 48 ? 'altVortex' : mode;
export const trapMaster = (value) => Math.round(clamp(value, 40, 154));

// 2 J1(u)/u = sum (-u²/4)^n / (n! (n+1)!). u <= 5.66 over the MEDIUM range.
export function piston(k, cosine) {
  const x = -((k * 4.5) ** 2) * Math.max(0, 1 - cosine * cosine) / 4;
  if (x > -2.5e-9) return 1;
  let d = 1;
  for (let n = 13; n > 0; n--) d = 1 + x * d / (n * (n + 1));
  return Math.max(0, d);
}
export function equalFluxWeights(b, worldPos) {
  const q = pose(b).local(worldPos), k = tau / wavelength(b.speed, b.profile.carrier);
  const channels = b.profile.coordinates.map((r, i) => {
    const [x, y, z] = mul(r, 0.001);
    const dz = q[2] - z, d = Math.hypot(q[0] - x, q[1] - y, dz);
    const c = b.trims.channels[i], cosine = dz / (d || 1);
    const w = c.enabled && dz > 0 ? c.gain / 255 * piston(k, cosine) / d : 0;
    return { i, w, d, cosine, alpha: Math.atan2(y - q[1], x - q[0]), delay: -k * d / tau };
  });
  const active = channels.filter((c) => c.w > 0);
  const total = active.reduce((sum, c) => sum + c.w, 0);
  return { channels, active, total };
}
const signatures = { catch: [2, -2], altVortex: [1, -1], vortexBottle: [1, 0, -1, 0] };
export function dynamicTrapFrames(mode, b, worldPos) {
  const { active, total } = equalFluxWeights(b, worldPos);
  const slots = signatures[mode];
  const frames = slots.map(() => new Uint8Array(84));
  // Midpoints in turns. Do not apply phase trims here: SEQ/CALIBRATED owns them.
  const distribute = (compare, assign) => {
    let sum = 0;
    for (const c of active.sort(compare)) {
      assign(c, (sum + c.w / 2) / total);
      sum += c.w;
    }
  };
  distribute((a, b) => a.alpha - b.alpha, (c, u) => { c.turn = u; });
  if (slots.length === 4)
    distribute((a, b) => b.cosine - a.cosine, (c, u) => { c.bottle = u < 0.5 ? 0 : 0.5; });
  for (const c of active)
    slots.forEach((l, j) => { frames[j][c.i] = phase(256 * (c.delay + (l ? l * c.turn : c.bottle))); });
  return frames;
}
export const phasePairs = (frame) => Array.from(frame, (p) => [p, 128]);
export function rawFrame(s, b, location, t, joint) {
  if (s.mode === 'tweezers') return phasePairs(dynamicTrapFrames(trapMode(s.trap, location.p), b, location.p)[0]);
  const coords = b.profile.coordinates.map((p) => mul(p, 0.001)),
    k = tau / wavelength(b.speed, b.profile.carrier),
    src = targets(s, location, b);
  const base =
    joint?.get(b) ??
    focus(
      src,
      src.map((q) => coords.map((c) => -k * length(sub(q.p, c)))),
      src.length > 1 ? s.iterations : 0,
    );
  const spin = (s.axisAngle + t * s.rpm * 6) * rad;
  const a = t * s.sweepHz,
    elevation =
      (s.theta +
        s.sweep *
          (s.scan === 'sine' ? Math.sin(tau * a) : s.scan === 'triangle' ? 1 - 4 * Math.abs(wrap(a) - 0.5) : 0)) *
      rad;
  const azimuth = s.phi * rad + (s.scan === 'circle' ? tau * a : 0);
  const tilt = s.scan === 'circle' ? (s.theta + s.sweep) * rad : elevation;
  const dir = rotate(transpose(rotation(b.angles)), [
    Math.sin(tilt) * Math.cos(azimuth),
    Math.sin(tilt) * Math.sin(azimuth),
    Math.cos(tilt),
  ]);
  return coords.map(([x, y, z], idx) => {
    const r = Math.hypot(x, y),
      theta = Math.atan2(y, x),
      twin = x * Math.cos(spin) + y * Math.sin(spin) < 0 ? s.delta : 0;
    const vortex = (theta * s.charge * 256) / tau,
      bottle = r > 50 * s.split ? s.delta : 0;
    let ph = (base[idx][0] * 256) / tau,
      level = s.phaseOnly && location.amp ? location.amp : base[idx][1];
    switch (s.beam) {
      case 'twin':
        ph += twin;
        break;
      case 'vortex':
        ph += vortex;
        break;
      case 'bottle':
        ph += bottle;
        break;
      case 'mix':
        ph += dot(s.weights, [twin, vortex, bottle]);
        break;
      case 'reverse':
        ph = 2 * b.bias - ph;
        break;
      case 'plane':
        ph = planePhase(dir, x, y, z, k) + b.bias;
        level = location.amp;
        break;
      case 'bessel':
        ph = b.bias - (r * Math.sin(s.cone * rad) * k * 256) / tau;
        level = location.amp;
        break;
      case 'line':
        ph = b.bias - (k * Math.hypot(x - src[0].p[0], z - src[0].p[2]) * 256) / tau;
        break;
      case 'fresnel':
        ph = 128 * Math.round(ph / 128);
        break;
      case 'checker':
        ph = b.bias + 128 * ((Math.round(x / 8.66) + Math.round(y / 10)) & 1);
        break;
      case 'random':
        ph = 256 * wrap(Math.sin(idx * 437.13) * 1e4);
        break;
      case 'formula': {
        const vars = { x, y, z, r, theta, idx, t };
        ph = s.phaseFn(vars) + b.bias;
        level = (s.levelFn(vars) * location.amp) / 128;
        break;
      }
    }
    if (s.taper === 'gaussian') level *= Math.exp(-s.falloff * (r / 50) ** 2);
    if (s.taper === 'hann') level *= (0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, r / 50))) ** s.falloff;
    const edit = b.edits[idx];
    return edit && s.mode === 'raw' ? [edit.phase, edit.enabled ? edit.level : 0] : [phase(ph), byte(level, 128)];
  });
}
// SPACE always applies board trims, including a spatial ENV aperture.
export const spatialDrive = (s) =>
  s.engine === 'space' || s.engine === 'spaceSeq' ||
  (s.engine === 'env' && s.beam === 'focus' && !s.iterations && s.taper === 'none');
export function physical(frame, b, s, trims = b.trims, envelope = s.level) {
  const gain = byte(((['rawSeq', 'phaseSeq', 'spaceSeq'].includes(s.engine) ? 255 : s.gain) * b.master) / 255);
  const cal = s.calibrated || spatialDrive(s);
  return frame.map(([ph, l], i) => {
    const c = trims.channels[i];
    if (s.engine === 'phaseSeq') l = 128;
    let level = cal ? (c.enabled ? byte((l * c.gain) / 255, 128) : 0) : l;
    if (s.engine === 'env') level = level ? envelope : 0;
    const v = byte((level * gain) / 255, 128);
    return [
      phase(ph + (cal ? c.phase : 0) + (b.sync?.phase ?? 0)),
      s.linear ? Math.round((256 / Math.PI) * Math.asin(v / 128)) : v,
    ];
  });
}
