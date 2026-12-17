import test from 'node:test';
import assert from 'node:assert/strict';
import { fft } from '../../../public/tools/shared/fft.mjs';
import { compileScalar } from '../../../public/tools/shared/scalar-expression.mjs';
import {
  OP,
  WAIT_SYNC,
  NO_ACK,
  Decoder,
  Link,
  bytes,
  u16,
  u32,
  join,
  decode,
  packet,
  position,
  encodeTrims,
  sequence,
  direct,
  sense,
} from '../../../public/tools/caupa-demo/protocol.mjs';
import {
  source,
  participants,
  activeSources,
  jointFocus,
  board,
  defaults,
  neutral,
  arrange,
  pose,
  transform,
  rawFrame,
  physical,
  targets,
  formulas,
  rotate,
  rotation,
  add,
  sub,
  length,
  microphones,
  tau,
} from '../../../public/tools/caupa-demo/field.mjs';
import {
  buildPath,
  readPath,
  compileSequence,
  sample,
  keyframe,
  trackCenter,
  apertureAt,
} from '../../../public/tools/caupa-demo/path.mjs';
import {
  AudioSource,
  Capture,
  analyze,
  locate,
  simulatedCapture,
} from '../../../public/tools/caupa-demo/signal.mjs';
import { emitters, trackParticle } from '../../../public/tools/caupa-demo/view.mjs';
import { pressure } from '../../../public/tools/caupa-demo/pressure.mjs';
import { scene, modes, paths, scans } from '../../../public/tools/caupa-demo/controls.mjs';
import { Aperture } from '../../../public/tools/caupa-demo/aperture.mjs';
import { depthPlan, difference, echoes } from '../../../public/tools/caupa-demo/depth.mjs';
import { Session, poll, drive } from '../../../public/tools/caupa-demo/session.mjs';
const close = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const hex = (b) => Buffer.from(b).toString('hex');
const desc = () =>
  join(
    new TextEncoder().encode('UMH-84\0\0'),
    u16(8),
    u16(84),
    u32(40000),
    u32(1e6),
    u32(343e6),
    u32(65536),
    u32(7),
    ...board().profile.coordinates.map((p) => position(p.map((x) => x / 1000))),
  );

test('v8 frames match firmware examples, fragment on all boundaries, recover after noise', () => {
  const status = packet(OP.STATUS, 1),
    arm = packet(OP.MIC_START, 2, sense({ ...defaults(), count: 16 }), WAIT_SYNC);
  assert.equal(hex(status), '4d3802000100000000000000');
  assert.equal(hex(arm), '4d38400002000000080002000800020002100000');
  assert.throws(() => packet(OP.DIRECT, 1, bytes(), 2));
  assert.throws(() => packet(1, 1, new Uint8Array(1089)));
  const msg = join(
    bytes(234, 77, 56, 33, 2, 1, 3, 1, 3, 255, 255, 0, 0),
    status,
    packet(OP.DESCRIBE, 4, desc()),
    packet(OP.MIC_DATA, 9, bytes(3)),
  );
  for (let i = 0; i < msg.length; i++) {
    const d = new Decoder();
    assert.deepEqual(
      [...d.push(msg.slice(0, i)), ...d.push(msg.slice(i))].map((p) => p.seq),
      [1, 4, 9],
    );
  }
});
test('descriptor, calibration, bad-channel bitmap, 64-bit device time and signed drift', () => {
  const p = decode(OP.DESCRIBE, desc());
  assert.deepEqual(p.coordinates, board().profile.coordinates);
  assert.equal(p.generation, 7);
  const bad = desc();
  bad[8] = 7;
  assert.throws(() => decode(OP.DESCRIBE, bad));
  const t = neutral();
  t.channels[6].phase = 132;
  t.rgb[2] = 9;
  assert.deepEqual(decode(OP.CAL_READ, encodeTrims(t)), t);
  t.channels[0].enabled = 2;
  assert.throws(() => encodeTrims(t));
  const data = new Uint8Array(112);
  data[110] = 8;
  data[99] = 99;
  const cal = decode(OP.CAL_STATUS, data);
  assert.ok(cal.bad[83]);
  assert.equal(cal.amplitude[83], 99);
  const sync = decode(OP.SYNC_GET, new Uint8Array(32).fill(255));
  assert.equal(sync.drift, -1);
  assert.equal(sync.age, null);
  assert.equal(sync.time, '18446744073709551615');
});
test('Web Serial loopback: handshake is read-only, rejects failed ACK, separates NO_ACK errors and mic packets', async () => {
  const seen = [],
    errors = [],
    stream = [];
  let reader;
  const port = {
    open: async () => {},
    close: async () => {},
    readable: new ReadableStream({
      start(c) {
        reader = c;
      },
    }),
    writable: new WritableStream({
      write(frame) {
        const d = new DataView(frame.buffer),
          op = frame[2],
          seq = d.getUint32(4, true);
        seen.push(op);
        const response = packet(
          op,
          seq,
          { 1: desc(), 2: new Uint8Array(28), 5: new Uint8Array(32), 98: encodeTrims(neutral()) }[op],
        );
        if (op === OP.RGB) response[3] = 2;
        if (op === OP.STATUS) reader.enqueue(packet(OP.MIC_DATA, 0, new Uint8Array(12)));
        reader.enqueue(response.slice(0, 4));
        reader.enqueue(response.slice(4));
      },
    }),
  };
  const link = new Link(
    port,
    (x) => stream.push(x),
    (e) => errors.push(e),
    () => {},
  );
  assert.equal((await link.open()).profile.speed, 343);
  assert.deepEqual(seen, [1, 98, 2, 5]);
  assert.equal(stream.length, 1);
  await assert.rejects(link.send(OP.RGB), /BUSY/);
  await link.send(OP.RGB, bytes(), NO_ACK);
  await link.send(OP.ESTOP);
  assert.equal(errors[0].code, 2);
  await link.close();
  assert.ok(!port.readable.locked && !port.writable.locked);
});
test('world / local transformations include transducer height once and rotate relative sequence offsets in the board basis', () => {
  const b = board(),
    s = defaults(),
    c = board(1);
  s.layout = 'dual';
  arrange([b, c], s);
  assert.equal(pose(b).local([1, 2, 80])[2], 87);
  close(pose(c).local([0, 0, 80])[2], 67);
  b.angles = [37, -48, 120];
  b.origin = [-30, 9, 2];
  s.angles = [70, 12, -13];
  const a = pose(b);
  const point = [7, -6, 13];
  close(length(sub(a.local(a.world(point)), point)), 0);
  const wire = new Int32Array(transform(b, s).buffer),
    offset = Array.from(wire.slice(0, 3), (v) => v / 1000),
    R = rotation(Array.from(wire.slice(3), (v) => v / 1000));
  const expected = a.local(add(s.center, rotate(rotation(s.angles), point)));
  close(length(sub(add(offset, rotate(R, rotate(a.inverse, point))), expected)), 0, 0.002);
});
test('single-focus sign and scale, constructive focus, board gain, calibration and bad channel masking', () => {
  const s = defaults(),
    b = board(),
    n = { p: s.center, amp: 128 };
  const f = rawFrame(s, b, n, 0);
  assert.deepEqual(f[0], [96, 128]);
  assert.equal(targets(s, n, b)[0].p[2], 87);
  const a = emitters(s, [{ b, frame: f }]);
  const magnitude = (p) => Math.hypot(...pressure(a, p).slice(0, 2));
  assert.ok(magnitude(s.center) > 5 * magnitude([20, 0, 80]));
  b.trims.channels[0].enabled = 0;
  b.trims.channels[1].phase = 23;
  b.master = 128;
  s.gain = 127;
  const final = physical(f, b, s);
  assert.equal(final[0][1], 0);
  assert.deepEqual(final[1], [87, 32]);
  assert.equal(direct(0, f, 5, 255, [0, 0, 0]).length, 176);
});
test('max arena sizes, hot swap capacity, phase wrap and split writes', () => {
  const s = defaults(),
    b = board();
  s.nodes = 4096;
  s.engine = 'spaceSeq';
  const path = buildPath(s),
    p = compileSequence(s, b, path);
  assert.equal(p.size, 65536);
  assert.equal(p.head.length, 40);
  let off = 0;
  for (const c of p.chunks) {
    assert.equal(new DataView(c.buffer).getUint32(0, true), off);
    assert.ok(c.length <= 1088);
    off += c.length - 4;
  }
  assert.equal(off, 65536);
  assert.throws(() => compileSequence(s, b, path, 16));
  for (const [kind, count] of [
    [0, 390],
    [1, 780],
  ]) {
    const raw = Array(count).fill(Array(84).fill([255, 128]));
    const q = sequence(s, kind, [], raw, 7, 65536);
    assert.equal(q.head.length, 24);
    assert.equal(q.head[1], 3);
    assert.equal(q.head[2], 1);
    assert.equal(q.size, 65520);
    assert.throws(() => sequence(s, kind, [], [...raw, raw[0]], 7, 65536));
  }
  s.stepUs = 1000;
  assert.deepEqual(keyframe([[[250, 0]], [[6, 128]]], s, 0.0005), [[0, 64]]);
});
test('every scene and parametric path can render, including imported coordinates and jump blanking', () => {
  const s = defaults();
  for (const mode in modes) {
    scene(s, mode);
    const path = buildPath(s);
    assert.equal(path.length, s.nodes);
    assert.equal(rawFrame(s, board(), sample(path, s, 0.1), 0.1).length, 84);
  }
  s.custom = readPath('x,y,z,jump\n0,1,2,0\n2,1,1,1', 'csv');
  assert.deepEqual(s.custom[1], [2, 1, 1, 1]);
  for (const path in paths)
    if (path !== 'text') {
      s.path = path;
      const ps = buildPath(s);
      assert.ok(ps.every((n) => n.p.every(Number.isFinite)));
      if (path === 'custom') assert.ok(ps.some((n) => n.jump && !n.rgb.some(Boolean)));
    }
  assert.equal(readPath('v 0 0 0\nv 1 0 0\nl 1 2', 'obj').length, 2);
});
test('scalar expressions allow numeric variables only and respect exponent associativity', () => {
  close(compileScalar('-2^2+2^3^2 + sin(pi/2) + max(a,3)', ['a'])({ a: 4 }), 513);
  for (const src of ['alert(0)', 'a.constructor', 'globalThis', 'this', 'a=7', 'cos(', '1/0', '2**4'])
    assert.throws(() => compileScalar(src, ['a'])({ a: 1 }));
  const s = defaults();
  s.beam = 'formula';
  s.levelExpr = 'idx';
  formulas(s);
  assert.equal(rawFrame(s, board(), { p: s.center, amp: 128 }, 0)[40][1], 40);
});
test('FFT sign, windowed I/Q velocity, unwrap, timestamps and discontinuity rejection', () => {
  assert.throws(() => fft([1, 2, 3]));
  assert.deepEqual(Array.from(fft([1, 0, 0, 0]).re), [1, 1, 1, 1]);
  const cfg = { ...defaults(), continuous: true, width: 1 },
    cap = new Capture(cfg);
  for (let i = 0; i < 64; i += 16) {
    const samples = new Int16Array(16 * 8);
    for (let j = 0; j < 16; j++) {
      samples[j * 8] = Math.round(100 * Math.cos((tau * (j + i)) / 16));
      samples[j * 8 + 4] = Math.round(100 * Math.sin((tau * (j + i)) / 16));
    }
    cap.append({ first: i, origin: 111, width: 1, flags: 1, count: 16, data: new Uint8Array(samples.buffer) });
  }
  const m = analyze(cap, 343, 64);
  assert.equal(m.doppler, 2500);
  assert.ok(m.displacement.at(-1) > 16);
  assert.equal(cap.csv()[2][2], 136);
  assert.throws(() => cap.append({ first: 64, overflow: 1 }));
  assert.ok(cap.broken);
});
test('audio samples across feeds are continuous and legal for each modulation', () => {
  for (const mod of ['sr', 'dsb', 'ssb', 'pass']) {
    const s = { ...defaults(), mode: 'audio', mod },
      a = new AudioSource(),
      b = new AudioSource();
    const samples = join(a.render(s, 41), a.render(s, 1024));
    assert.deepEqual(samples, b.render(s, 1065));
    assert.ok(Math.max(...samples) <= 128);
    assert.ok(new Set(samples).size > 5);
  }
});
function mock() {
  const b = board(),
    ops = [];
  b.profile.generation = 0;
  b.link = {
    async send(op, data, flags) {
      ops.push({ op, data, flags });
      if (op === OP.STATUS) return { mode: 0, link: 1, generation: 0 };
      if (op === OP.SYNC_GET) return { edge: 0 };
    },
  };
  const session = new Session(
    [b],
    (e) => {
      throw e;
    },
    () => {},
  );
  return { b, ops, session };
}
test('joint trigger orders upload, MIC_START, prepared PLAY ACK; no rate change before edge', async () => {
  const { b, ops, session } = mock(),
    s = { ...defaults(), engine: 'spaceSeq', withMic: true, continuous: true, wait: true };
  await session.run(s, buildPath(s));
  assert.ok(b.armed);
  const cmds = ops.map((c) => c.op);
  assert.ok(cmds.indexOf(OP.MIC_START) < cmds.indexOf(OP.SEQ_PLAY));
  assert.equal(ops.at(-1).flags, WAIT_SYNC);
  assert.ok(!cmds.includes(OP.SEQ_RATE));
  b.link.send = async (op) => {
    ops.push({ op });
    if (op === OP.STATUS) return { mode: 2, generation: 0 };
    if (op === OP.SYNC_GET) return { edge: 2 };
  };
  await poll(b);
  assert.equal(ops.at(-1).op, OP.SEQ_RATE);
  assert.equal(b.armed, false);
  await session.stop(true);
  assert.equal(ops.at(-1).op, OP.ESTOP);
});
test('E-stop cancels an upload even if an old chunk is acknowledged later', async () => {
  const { b, ops, session } = mock(),
    s = { ...defaults(), engine: 'spaceSeq' };
  const send = b.link.send;
  let resolve;
  b.link.send = async (...args) => {
    const result = await send(...args);
    if (args[0] === OP.SEQ_WRITE)
      return new Promise((r) => {
        resolve = r;
      });
    return result;
  };
  const running = session.run(s, buildPath(s));
  await new Promise(setImmediate);
  await session.stop(true);
  resolve();
  await running;
  assert.equal(ops.at(-1).op, OP.ESTOP);
  assert.ok(!session.running);
  assert.ok(!ops.some((p) => p.op === OP.SEQ_PLAY));
});
test('fixed-aperture ENV uses calibrated PLANE or SPACE; live steering uses PHASE/SPACE only', () => {
  const b = board(),
    s = defaults(),
    n = { amp: 128, p: s.center, rgb: [1, 2, 3] };
  s.engine = 'env';
  s.beam = 'plane';
  s.linear = true;
  s.gain = 32;
  assert.deepEqual([...drive(s, b, n, 0)], [3, 7, 32, 0, 1, 2, 3, 0]);
  s.theta = 45;
  const update = drive(s, b, n, 0, true, true);
  assert.equal(update.length, 92);
  assert.deepEqual([...update.slice(0, 4)], [1, 1, 255, 0]);
  s.beam = 'focus';
  assert.deepEqual([...drive(s, b, n, 0, true, true).slice(0, 4)], [2, 1, 255, 1]);
  s.engine = 'phase';
  assert.equal(drive(s, b, n, 0)[0], 0);
  assert.equal(drive(s, b, n, 0, false, true)[0], 1);
});
test('a new PA9 run never treats old mic rows as a trigger', async () => {
  const { b, session } = mock(),
    s = { ...defaults(), engine: 'spaceSeq', wait: true };
  b.cap = { rows: [[1]] };
  await session.run(s, buildPath(s));
  await poll(b);
  assert.equal(b.armed, true);
  await session.stop(true);
});
test('gate reads wait for retry and fade credit, averaging signed phase pairs', async () => {
  const { b, ops, session } = mock(),
    s = { ...defaults(), count: 1, pulse: 0, differential: true };
  let n = 0;
  const send = b.link.send;
  b.link.send = async (op, ...args) => {
    const r = await send(op, ...args);
    if (op === OP.MIC_READ) {
      if (!n++) throw Object.assign(Error('NOT_READY'), { code: 5 });
      return new Uint8Array(new Int16Array(8).fill(n === 2 ? 20 : -10).buffer);
    }
    if (op === OP.MIC_ORIGIN) return 7;
    return r;
  };
  await session.measure(b, s, 0);
  assert.equal(b.cap.rows[0][0], 15);
  assert.equal(b.cap.origin, 7);
  assert.equal(ops.filter((x) => x.op === OP.STATUS).length, 2);
  const phases = ops.filter((x) => x.op === OP.DIRECT).map((x) => x.data[8]);
  assert.equal((phases[1] - phases[0]) & 255, 128);
});
test('3D scan uses local steering and 64 continuous gates at the actual sound speed', () => {
  const s = defaults(), b = board();
  scene(s, 'depth');
  b.angles = [23, 71, 8]; // World pose must not rotate a board-local scan.
  for (const [rings, count] of [[1, 7], [2, 19], [3, 37], [4, 61], [6, 127]]) {
    const { rays } = depthPlan({ ...s, rings }, b);
    if (rings === 6) assert.deepEqual(rays.slice(0, 37), depthPlan({ ...s, rings: 3 }, b).rays);
    assert.equal(rays.length, count);
    assert.equal(new Set(rays.map(({ dir }) => dir.join())).size, count);
    assert.deepEqual(rays[0].dir, [0, 0, 1]);
    for (const { dir, frame } of rays) {
      assert.ok(Math.abs(length(dir) - 1) < 1e-10 && dir[2] > 0.94);
      frame.forEach(([phase, level], i) => {
        const [x, y] = b.profile.coordinates[i];
        const r = 1e6 * Math.sqrt(s.near * s.far);
        const path = Math.hypot(x - r * dir[0], y - r * dir[1], r * dir[2]);
        assert.equal(phase, (Math.round((r - path) * 256 / 8575)) & 255);
        assert.equal(level, s.depthLevel);
      });
    }
  }
  for (const speed of [200, 343, 500]) {
    const { gates, metres } = depthPlan({ ...s, near: 0.1, far: 10 }, { ...b, speed });
    assert.equal(gates.width, gates.step);
    assert.equal(gates.count, 64);
    assert.ok(gates.width <= 64 && gates.width * gates.count * metres >= 9.9);
  }
  assert.equal(depthPlan({ ...s, near: 4, far: 5 }, b).gates.pulse, 12);
  assert.equal(depthPlan(scans.close, b).gates.pulse, 4);
  assert.equal(depthPlan(scans.far, b).gates.pulse, 20);
  assert.throws(() => depthPlan({ ...s, near: 7 }, b), RangeError);
});
test('3D echoes require two receivers, retain multiple ranges, reject clutter and respect the far clip', () => {
  const s = defaults();
  scene(s, 'depth');
  const plan = depthPlan({ ...s, refine: false }, board());
  const rows = Array.from({ length: 64 }, () => [5, 0, 12, 40, 0, 0, 0, 0]);
  const ray = plan.rays.at(-1), { dir } = ray;
  const read = () => echoes(plan, ray, { rows, origin: 9876, config: plan.gates });
  rows[2][1] = 4000;
  rows[2][3] = 60;
  rows[63][0] = rows[63][2] = 1000;
  assert.deepEqual(read(), []);
  for (const k of [11, 36]) {
    rows[k][0] = 35;
    rows[k][6] = 72;
  }
  const points = read();
  assert.equal(points.length, 2);
  for (const [i, { range, xyz, db, origin }] of points.entries()) {
    assert.ok(Math.abs(range - [1.527, 1.849][i]) < 0.01);
    assert.ok(Math.abs(db - 10 * Math.log10(1 + (72 / 12) ** 2)) < 1e-9);
    close(length(sub(xyz, dir.map((x) => x * range))), 0, 1e-12);
    assert.equal(origin, 9876);
  }
});
test('calibration is applied once by SEQ_PLAY, only the model needs effective acoustic amplitudes', () => {
  const b = board(), s = { ...defaults(), ...scans.detail };
  scene(s, 'depth');
  b.master = 181;
  b.trims.channels.forEach((c, i) => {
    c.phase = (29 * i) & 255;
    c.gain = 96 + (i % 5) * 31;
    c.enabled = i % 13 !== 0 ? 1 : 0;
  });
  const { gain, rays } = depthPlan(s, b);
  for (const { frame, dir } of rays) for (const [i, [slot, level]] of frame.entries()) {
    const [x, y, z] = b.profile.coordinates[i];
    const r = Math.sqrt(s.near * s.far), dx = r * 1000 * dir[0] - x / 1000;
    const dy = r * 1000 * dir[1] - y / 1000;
    const dz = r * 1000 * dir[2] - (z / 1000 - 7);
    const focused = Math.round((r * 1000 - Math.hypot(dx, dy, dz)) * 256 / 8.575);
    assert.equal(slot, focused & 255);
    assert.equal(level, s.depthLevel);
    const trim = b.trims.channels[i];
    const drive = Math.round(Math.round(level * trim.gain / 255) * b.master / 255);
    close(gain[i], trim.enabled ? Math.sin(drive * Math.PI / 256) : 0);
  }
});

test('empty sweeps measure I/Q clutter, keep a stationary target and reset on a fresh plan', () => {
  const plan = depthPlan(scans.close, board());
  const ray = plan.rays[0], empty = Array.from({ length: 64 }, () => [40, 60, 22, 31, -45, 30, 10, -12]);
  for (let i = 0; i < 3; i++) {
    assert.equal(difference(plan, ray, empty), null);
    plan.shots += plan.rays.length;
  }
  const target = structuredClone(empty);
  target[11][4] += 80;
  target[11][6] -= 65;
  for (const shot of [target, target, empty]) {
    const points = echoes(plan, ray, { rows: difference(plan, ray, shot), origin: 123 });
    if (shot === empty) assert.deepEqual(points, []);
    else close(points[0].range, 0.266, 0.01);
  }
  const fresh = depthPlan(scans.close, board());
  assert.equal(difference(fresh, fresh.rays[0], empty), null);
});

// Simulate a finite pulse from the actual TX positions. Distances below are
// ground truth, independent of the worker's inverse-range cache and solver.
function scatter(plan, target) {
  const { gates, tx, k, metres, lag } = plan;
  return plan.rays.map(({ frame }) => {
    const rows = Array.from({ length: gates.count }, () => Array(8).fill(0));
    for (const [ch, rx] of plan.receivers.entries()) {
      if (ch === 1) continue;
      for (const [i, c] of tx.entries()) {
        const path = length(sub(target, c)) + length(sub(target, rx));
        const phase = k * path + frame[i][0] * tau / 256;
        const center = (path / (2 * metres) + lag - gates.start) / gates.width - 0.5;
        for (let j = 0; j < rows.length; j++) {
          const amp = 2 * Math.exp(-0.5 * (j - center) ** 2);
          rows[j][ch] += amp * Math.cos(phase);
          rows[j][ch + 4] += amp * Math.sin(phase);
        }
      }
    }
    return rows;
  });
}

test('spherical focusing and single-shot phase unwrap recover sub-beam near-field offsets', () => {
  for (const [preset, target] of [[scans.macro, [0.011, -0.003, 0.122]], [scans.close, [0.02, -0.01, 0.68]]]) {
    const plan = depthPlan(preset, board());
    const rows = scatter(plan, target);
    const { points } = new Aperture(plan).image({ rows, origin: 77 });
    const peak = points.sort((a, b) => b.db - a.db)[0];
    assert.ok(peak.db >= preset.contrast);
    close(length(sub(peak.xyz, target)), 0, 0.006);
    if (!preset.refine) {
      const [point] = echoes(plan, plan.rays[0], { rows: rows[0], origin: 88 });
      close(length(sub(point.xyz, target)), 0, 0.006);
    }
  }
});

test('background statistics keep a coherent single-receiver spike out of an empty scene', () => {
  const plan = depthPlan(scans.macro, board());
  const aperture = new Aperture(plan);
  let rows;
  for (let pass = 0; pass < 4; pass++) {
    rows = plan.rays.map((ray, j) => {
      const shot = Array.from({ length: 64 }, () => Array(8).fill(0));
      shot[8][0] = pass === 3 ? 600 : 100;
      shot[8][2] = pass === 1 && j ? 130 : pass === 3 ? 103 : 100;
      const result = difference(plan, ray, shot);
      plan.shots++;
      return result;
    });
  }
  assert.ok(plan.variance[8][2] > 0);
  assert.deepEqual(aperture.image({ rows, origin: 9, variance: plan.variance }).points, []);
});

test('coherent aperture localizes two off-grid scatterers, drops a silent mic and clears stale returns', () => {
  const plan = depthPlan(scans.detail, board());
  const { gates, tx, k, metres, lag } = plan;
  const targets = [[-0.16, 0.07, 1.71], [0.08, -0.06, 1.71]];
  const rows = plan.rays.map(({ frame }) => {
    const shot = Array.from({ length: 64 }, () => Array(8).fill(0));
    for (const xyz of targets) {
      for (const [ch, r] of plan.receivers.entries()) {
        if (ch === 1) continue;
        const distance = length(sub(xyz, r));
        const gate = Math.floor(((distance + length(xyz)) / (2 * metres) + lag - gates.start) / gates.width);
        for (const [i, c] of tx.entries()) {
          const phase = k * (length(sub(xyz, c)) + distance) + frame[i][0] * tau / 256;
          shot[gate][ch] += 2 * Math.cos(phase);
          shot[gate][ch + 4] += 2 * Math.sin(phase);
        }
      }
    }
    return shot;
  });
  const aperture = new Aperture(plan);
  const { points, channels } = aperture.image({ rows, origin: 456 });
  assert.deepEqual(channels, [0, 2, 3]);
  for (const t of targets) assert.ok(points.some((p) => p.db >= 10 && length(sub(p.xyz, t)) < 0.035));
  assert.ok(points.every((p) => p.origin === 456 && Number.isFinite(p.db)));
  for (const shot of rows) for (const row of shot) row.fill(0, 1);
  assert.deepEqual(aperture.image({ rows, origin: 789 }).points, []);
});
test('depth preloads calibrated 300 µs shots with silent tails; ESTOP prevents the next beam', async () => {
  const { b, session, ops } = mock();
  const s = { ...defaults(), calibrated: false, linear: true };
  scene(s, 'depth');
  s.refine = false;
  const plan = depthPlan(s, b);
  const send = b.link.send;
  b.link.send = async (op, ...args) => {
    const result = await send(op, ...args);
    if (op === OP.STATUS && ops.some((x) => x.op === OP.SEQ_PLAY)) return { ...result, mode: 2 };
    if (op === OP.MIC_READ) return new Uint8Array(1024);
    if (op === OP.MIC_ORIGIN) return 3456;
    return result;
  };
  await assert.rejects(session.depth(b, plan, () => { void session.stop(true); }), { name: 'AbortError' });
  assert.equal(plan.shots, 1);
  const first = ops.findIndex(({ op }) => op === OP.SEQ_BEGIN);
  assert.deepEqual(ops.slice(first).map(({ op }) => op), [OP.SEQ_BEGIN, OP.SEQ_WRITE, OP.MIC_START,
    OP.SEQ_PLAY, OP.SEQ_BEGIN, OP.SEQ_WRITE, OP.STATUS, OP.MIC_READ, OP.MIC_ORIGIN, OP.ESTOP]);
  const head = ops[first].data;
  assert.equal(head[1], 17);
  assert.equal(new DataView(head.buffer).getUint32(12, true), 300);
  const data = ops[first + 1].data;
  for (let i = 5; i < 173; i += 2) {
    assert.equal(data[i], 28);
    assert.equal(data[i + 168], 0);
  }
});
test('depth aborts on a changed EEPROM generation before playing any staged beam', async () => {
  const { b, session, ops } = mock(), s = defaults();
  scene(s, 'depth');
  s.refine = false;
  const send = b.link.send;
  b.link.send = async (op, ...args) => {
    const result = await send(op, ...args);
    if (op === OP.STATUS && ops.some((x) => x.op === OP.SEQ_PLAY)) return { ...result, mode: 2, generation: 1 };
    return result;
  };
  await assert.rejects(session.depth(b, depthPlan(s, b), assert.fail), /CAL/);
  assert.equal(ops.filter((x) => x.op === OP.SEQ_PLAY).length, 1);
  assert.equal(ops.filter((x) => x.op === OP.SEQ_BEGIN).length, 2);
});
test('fresh scenes restore independent center coordinates', () => {
  const s = defaults();
  scene(s, 'volume');
  s.center[0] = 42;
  scene(s, 'haptics');
  scene(s, 'volume');
  assert.deepEqual(s.center, [0, 0, 70]);
});

test('single board selection, opposed pair and enabled free array drive exactly the visible ports', async () => {
  const devices = [mock(), mock(), mock()];
  const boards = devices.map((x) => x.b);
  const session = new Session(
      boards,
      (e) => {
        throw e;
      },
      () => {},
    ),
    s = { ...defaults(), primary: 2 };
  for (const layout of ['up', 'down', 'side', 'dual', 'free']) {
    s.layout = layout;
    arrange(boards, s);
    boards[1].enabled = layout !== 'free';
    const ids = layout === 'free' ? [0, 2] : layout === 'up' || layout === 'down' ? [2] : [0, 1];
    assert.deepEqual(
      participants(boards, s).filter((b) => b.enabled),
      ids.map((i) => boards[i]),
    );
    await session.run(s, buildPath(s));
    for (const [i, d] of devices.entries())
      assert.equal(
        d.ops.some((c) => c.op === OP.DIRECT),
        ids.includes(i),
      );
    await session.stop(true);
    for (const d of devices) d.ops.length = 0;
  }
});
test('mic stop during a pending read does not restart capture or stop the emitter', async () => {
  const { session, b, ops } = mock(),
    s = { ...defaults(), withMic: true, feedback: 'xyz' };
  let reject;
  const send = b.link.send;
  b.link.send = async (op, ...args) => {
    if (op === OP.MIC_READ)
      return new Promise((_, fail) => {
        reject = fail;
      });
    return send(op, ...args);
  };
  await session.run(s, buildPath(s));
  await session.stopMic(b);
  reject(Error('cancelled read'));
  await new Promise(setImmediate);
  assert.equal(b.cap.epoch, null);
  assert.equal(ops.at(-1).op, OP.MIC_STOP);
  assert.equal(session.running, true);
  await session.stop(true);
});
test('four receiver propagation through the 7 mm offset and inconsistent delays', () => {
  const s = { ...defaults(), center: [10, -8, 105], start: 0, width: 1, step: 1, count: 64 };
  const c = simulatedCapture(s, board(), 0);
  const m = analyze(c, 343, 512, 0, true);
  assert.equal(c.simulated, true);
  close(length(sub(m.position, s.center)), 0, 1.8);
  assert.equal(locate([20, 90, 80, 100]), null);
  assert.equal(locate([NaN, 0, 0, 0]), null);
});
test('joint focus, independent source motion and switching between audio targets', () => {
  const boards = [board(), board(1)],
    s = { ...defaults(), sources: [source(10), source(-10)], iterations: 2, layout: 'dual' };
  arrange(boards, s);
  s.sources[0].motion = 'orbit';
  const n = sample(buildPath(s), s, 0.25);
  assert.deepEqual(targets(s, n, boards[0])[0].p, [10, 5, 87]);
  const solved = jointFocus(s, boards, n);
  assert.equal(solved.size, 2);
  for (const f of solved.values()) assert.equal(f.length, 84);
  s.alternate = true;
  s.mode = 'audio';
  s.sweepHz = 1;
  assert.equal(activeSources(s, 1.1)[0], s.sources[1]);
});
test('aperture preview matches the exported RAW frames with short arc rounding', () => {
  const b = board(),
    s = { ...defaults(), engine: 'rawSeq', path: 'line', nodes: 5, stepUs: 1000 };
  const path = buildPath(s),
    bytes = compileSequence(s, b, path).chunks[0].slice(4);
  for (let i = 0; i < s.nodes; i++)
    assert.deepEqual(apertureAt(s, b, path, i * 0.001, [b]).flat(), [...bytes.slice(i * 168, (i + 1) * 168)]);
  assert.equal(keyframe([[[1, 10]], [[0, 20]]], s, 0.0005)[0][0], 0);
});
test('step tracking uses µm/s and damped particle motion converges', () => {
  let q = { p: [0, 0, 0], v: [0, 0, 0] };
  assert.deepEqual(trackCenter(q, [10, 0, 0], 0.1, { maxSpeed: 10000, maxAccel: 0 }).p, [1, 0, 0]);
  for (let i = 0; i < 60; i++) q = trackParticle(q, [10, 2, 3], 1 / 60, 50, 0.7);
  close(length(sub(q.p, [10, 2, 3])), 0);
});
test('segment colors and dark jumps survive independent board lighting', () => {
  const b = board(),
    s = {
      ...defaults(),
      engine: 'spaceSeq',
      paint: 'segments',
      path: 'custom',
      custom: [
        [0, 0, 0],
        [1, 0, 0],
        [0, 1, 0, true],
      ],
    };
  b.independent = true;
  const path = buildPath(s);
  const i = path.findIndex((n) => n.jump);
  assert.ok(i > 0);
  assert.deepEqual(path[0].rgb, [255, 134, 54]);
  const c = compileSequence(s, b, path).chunks[0];
  assert.deepEqual([...c.slice(i * 16 + 17, i * 16 + 20)], [0, 0, 0]);
});

test('phase trims correct the command, not the predicted acoustic wavefront', () => {
  const s = defaults(), b = board(), n = { p: s.center, amp: 128 };
  b.sync = { phase: 245 };
  b.bias = 33;
  const raw = rawFrame(s, b, n, 0);
  const model = (trims) => emitters(s, [{ b, frame: physical(raw, b, s, trims) }]);
  const ideal = model();
  for (const [i, c] of b.trims.channels.entries()) c.phase = i % 2 ? 249 : 121;
  assert.notDeepEqual(physical(raw, b, s), raw);
  for (const engine of ['direct', 'phase', 'rawSeq', 'phaseSeq', 'space', 'spaceSeq', 'env']) {
    s.engine = engine;
    s.calibrated = true;
    assert.deepEqual(model(), ideal, engine);
    s.calibrated = false;
    if (['space', 'spaceSeq', 'env'].includes(engine)) assert.deepEqual(model(), ideal);
    else assert.ok(Math.hypot(...pressure(model(), n.p).slice(0, 2)) < 0.1);
  }
  s.engine = 'direct';
  s.calibrated = true;
  const draft = structuredClone(b.trims);
  draft.channels[0].phase += 8;
  draft.channels[1].gain = 64;
  draft.channels[2].enabled = 0;
  const changed = model(draft);
  assert.equal(changed.length, 83);
  close(changed[0][7], ideal[0][7] + tau / 32);
  assert.ok(changed[1][8] < ideal[1][8]);
  assert.deepEqual(model(), ideal);
});

test('EEPROM generation, not a CAL_STATUS race or just a browser job, controls trim refresh', async () => {
  const { b, session } = mock();
  let generation = 0, state = 0, reads = 0;
  b.link.send = async (op) => {
    if (op === OP.STATUS) return { mode: 0, link: 1, generation, state };
    if (op === OP.CAL_STATUS) return { state };
    if (op === OP.CAL_READ) {
      reads++;
      const trims = neutral();
      trims.channels[0].phase = generation;
      return trims;
    }
  };
  await session.calibrate(b, false);
  state = 5;
  await poll(b);
  assert.ok(b.job);
  assert.equal(reads, 0);
  generation++;
  await poll(b);
  assert.equal(b.job, null);
  assert.equal(b.trims.channels[0].phase, 1);
  b.draft.channels[0].phase = 99;
  await poll(b);
  assert.equal(b.draft.channels[0].phase, 99);
  generation++; // panel job, no CAL_START from the page
  await poll(b);
  assert.equal(b.draft.channels[0].phase, 2);
  await session.calibrate(b, true);
  state = 6;
  await assert.rejects(poll(b), /CAL FAIL/);
  assert.equal(b.job, null);
  assert.equal(reads, 2);
});

test('wire-order RX2 is central, and one near-silent peripheral must not corrupt XYZ', () => {
  const r = Math.hypot(10, -8, 95);
  const ranges = [[-43.305, 24.994], [43.298, 24.994], [0, 0], [-0.004, -49.994]]
    .map(([x, y]) => r + Math.hypot(x - 10, y + 8, 102));
  close(length(sub(locate(ranges), [10, -8, 95])), 0, 1e-5);
  const c = simulatedCapture({ ...defaults(), center: [10, -8, 95], width: 1, step: 1 }, board(), 0);
  for (const row of c.rows) { row[1] = 1; row[5] = 0; }
  const m = analyze(c, 343, 512, 2, true);
  assert.ok(Number.isNaN(m.paths[1]));
  close(length(sub(m.position, [10, -8, 95])), 0, 2);
  assert.equal(locate([0, NaN, 197, 200]), null);
});

test('single-TX mirror distance uses the leading edge and TX offset, not pulse peak time', () => {
  const cfg = { ...defaults(), start: 8, step: 1, width: 1 };
  const cap = new Capture(cfg);
  cap.tx = [-26000, -5000, 7000];
  const delays = [[-43.305, 24.994], [43.298, 24.994], [0, 0], [-0.004, -49.994]]
    .map(([x, y]) => Math.hypot(x + 26, y + 5, 197) / 0.343 + 95);
  for (let i = 0; i < 48; ++i) {
    const t = (cfg.start + i) * 25;
    const echo = delays.map((us, j) => j === 1 ? 1 : Math.max(0, Math.min(100, 50 + (t - us) / 3)));
    cap.rows.push([...echo, 0, 0, 0, 0]);
  }
  const m = analyze(cap, 343);
  close(m.distance, 95, 0.2);
  assert.ok(m.tof > 800);
  for (const row of cap.rows) row[0] = 0;
  assert.equal(analyze(cap, 343).distance, undefined);
});
