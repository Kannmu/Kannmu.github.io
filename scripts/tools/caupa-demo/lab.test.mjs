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

test('passive filtered baseband uses the additive CIC2 flag and keeps legacy sense bits stable', () => {
  assert.equal(sense({ start: 0, step: 1, width: 1, count: 64, continuous: true, baseband: true })[6], 3);
  assert.equal(sense({ start: 0, step: 1, width: 1, count: 64, continuous: true, baseband: true, enhanced: true })[6], 11);
  const capture = new Capture({ start: 0, step: 1, width: 1, count: 64, continuous: true, baseband: true, enhanced: true });
  capture.append({ first: 0, origin: 10, data: new Uint8Array(32), flags: 11, count: 4, width: 1, overflow: false });
  assert.equal(capture.rows.length, 4);
  assert.ok(capture.rows.every((row) => row.length === 4));
});
import {
  source,
  wavelength,
  envelopeRate,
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
import { scene, modes, paths } from '../../../public/tools/caupa-demo/controls.mjs';
import { Aperture } from '../../../public/tools/caupa-demo/aperture.mjs';
import { depthPlan } from '../../../public/tools/caupa-demo/depth.mjs';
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
  assert.equal(cal.receivers, null);
  for (const mask of [0, 4, 12, 15]) {
    data[111] = 0x80 | mask;
    const result = decode(OP.CAL_STATUS, data);
    assert.equal(result.receivers, mask);
    assert.deepEqual(result.bad, cal.bad);
  }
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
        if (op === OP.RES_STATUS) response[3] = 6; // legacy v8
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
  assert.deepEqual(seen, [1, 98, 2, 5, 101]);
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
test('camera covers both bands with legal v8 gates and orthogonal full-aperture phase masks', () => {
  const b = board();
  for (const speed of [200, 343, 500]) {
    const plan = depthPlan({ ...b, speed });
    assert.equal(plan.bands[0].far, plan.bands[1].near);
    for (const { gates, lag, near, far, frames } of plan.bands) {
      assert.equal(sense(gates).length, 8);
      assert.equal(gates.step, gates.width);
      assert.equal(gates.count, 64);
      assert.equal(gates.pulse % 4, 0);
      const range = (i) => (gates.start + gates.width * (i + 0.5) - lag) * plan.metres - 0.0035;
      assert.ok(range(0) < near && range(63) > far);
      assert.equal(frames.length, 12);
      for (const [i, frame] of frames.entries()) {
        assert.equal(frame.length, 84);
        for (const prev of frames.slice(0, i)) {
          const angles = prev.map(([v], j) => (v - frame[j][0]) * tau / 256);
          for (const fn of [Math.cos, Math.sin]) close(angles.reduce((sum, angle) => sum + fn(angle), 0), 0);
        }
      }
    }
  }
  assert.throws(() => depthPlan({ ...b, speed: 0 }), RangeError);
});

test('the camera uses DESCRIBE geometry and models RAW trims once without changing phase codes', () => {
  const b = board();
  b.profile = { ...b.profile, coordinates: structuredClone(b.profile.coordinates) };
  b.profile.coordinates[0] = [5400, -7500, 7180];
  b.master = 181;
  b.trims.channels.forEach((c, i) => {
    c.phase = (29 * i) & 255;
    c.gain = 96 + (i % 5) * 31;
    c.enabled = i % 13 !== 0 ? 1 : 0;
  });
  const plan = depthPlan(b);
  const [x, y, z] = plan.tx[0];
  close(x, 0.0054); close(y, -0.0075); close(z, 0.00018);
  for (const [index, { gain, frames }] of plan.bands.entries()) {
    assert.deepEqual(frames, depthPlan(board()).bands[index].frames);
    for (const [i, [, level]] of frames[0].entries()) {
      const trim = b.trims.channels[i];
      const drive = Math.round(Math.round(level * trim.gain / 255) * b.master / 255);
      close(gain[i], trim.enabled ? Math.sin(drive * Math.PI / 256) : 0);
    }
  }
});

// Forward experiment: integrate a finite envelope from every real TX to
// each point and back to every microphone. No worker tables or steering
// functions are used to generate the synthetic observations.
function scatter(plan, targets, { band = 0, bad, velocity = 0 } = {}) {
  const { gates, frames, lag } = plan.bands[band], { tx, k, metres } = plan;
  const origins = frames.map((_, j) => (0xfffe0000 + 21000 * j + 39000 * Math.floor(j / 4)) >>> 0);
  const rows = frames.map((frame, code) => {
    const shot = Array.from({ length: gates.count }, () => Array(8).fill(0));
    for (const target of targets) {
      const xyz = [...target];
      xyz[2] += velocity * ((origins[code] - origins[0]) >>> 0) / 1e6;
      for (const [ch, rx] of plan.receivers.entries()) {
        if (ch === bad) continue;
        for (const [i, c] of tx.entries()) {
          const path = length(sub(xyz, c)) + length(sub(xyz, rx));
          const phase = k * path + frame[i][0] * tau / 256;
          const center = (path / (2 * metres) + lag - gates.start) / gates.width - 0.5;
          for (let j = 0; j < shot.length; j++) {
            const amp = 8 * Math.exp(-0.75 * (j - center) ** 2);
            shot[j][ch] += amp * Math.cos(phase);
            shot[j][ch + 4] += amp * Math.sin(phase);
          }
        }
      }
    }
    return shot;
  });
  return { band, rows, origins, origin: origins.at(-1) };
}

test('metric XYZ and multiple depths survive loss of any microphone including the center', () => {
  const plan = depthPlan(board()), engine = new Aperture(plan);
  const targets = [[0.03, -0.014, 0.163], [-0.21, 0.12, 0.81], [0.24, -0.07, 1.57]];
  for (const bad of [0, 1, 2, 3, undefined]) {
    const shot = scatter(plan, targets, { bad });
    const { points, channels } = engine.image(shot);
    assert.deepEqual(channels, [0, 1, 2, 3].filter((i) => i !== bad));
    for (const p of points) {
      close(p.range, length(p.xyz));
      assert.ok(p.origin === shot.origin && Number.isFinite(p.db));
    }
    for (const target of targets) {
      const peak = points.filter((p) => Math.abs(p.range - length(target)) < 0.06).sort((a, b) => b.db - a.db)[0];
      assert.ok(peak, String(target));
      close(length(sub(peak.xyz, target)), 0, 0.018);
    }
  }
});

test('one intermittent or clipped input cannot move a valid return from the other three', () => {
  const plan = depthPlan(board()), target = [0.06, -0.03, 1.23];
  const shot = scatter(plan, [target], { bad: 2 });
  const engine = new Aperture(plan);
  const expected = engine.image(shot);
  assert.ok(expected.points.length);
  shot.rows[4][34][2] = 789;
  assert.deepEqual(engine.image(shot), expected);
  for (const row of shot.rows) row[34][2] = 800;
  assert.deepEqual(engine.image(shot), expected);
});

test('two angular targets in one gate and a distant target are reconstructed without cross-band ghosts', () => {
  const plan = depthPlan(board()), engine = new Aperture(plan);
  const targets = [[-0.16, 0.07, 1.71], [0.08, -0.06, 1.71]];
  const { points } = engine.image(scatter(plan, targets, { bad: 1 }));
  for (const t of targets) assert.ok(points.some((p) => length(sub(p.xyz, t)) < 0.035));
  const far = [0.34, 0.6, 5.2];
  const result = engine.image(scatter(plan, [far], { band: 1, bad: 2 }));
  assert.ok(result.points.some((p) => length(sub(p.xyz, far)) < 0.07));
  assert.ok(result.points.every((p) => p.range >= plan.split));
  assert.deepEqual(engine.image(scatter(plan, [])).points, []);
});

test('moving reflector uses irregular FPGA timestamps even across uint32 wrap', () => {
  const plan = depthPlan(board()), target = [0.1, -0.11, 0.87];
  const shot = scatter(plan, [target], { bad: 1, velocity: 0.08 });
  const { points } = new Aperture(plan).image(shot);
  assert.ok(points.some((p) => length(sub(p.xyz, target)) < 0.035));
});

test('noise, a stuck microphone and a single-channel spike are not a scene', () => {
  const plan = depthPlan(board()), engine = new Aperture(plan);
  const shot = scatter(plan, []);
  let seed = 51;
  for (const rows of shot.rows) {
    for (const row of rows) {
      for (let i = 0; i < 8; i++) {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        row[i] = (seed >>> 26) - 32;
      }
      row[1] = row[5] = 700;
    }
    rows[9][2] = rows[9][6] = 500;
  }
  assert.deepEqual(engine.image(shot).points, []);
});

function mockWorker(t) {
  globalThis.Worker = class {
    postMessage() {}
    terminate() {}
  };
  t.after(() => { delete globalThis.Worker; });
}

test('near and far rolling windows stay paired with the played codes, including after wrap', async (t) => {
  const { b, session, ops } = mock(), plan = depthPlan(b);
  const sent = [], counts = [0, 0];
  globalThis.Worker = class {
    postMessage(packet) {
      if (packet.plan) return;
      const { band, rows, origins, origin } = structuredClone(packet);
      sent.push(band);
      assert.equal(rows.length, 12);
      rows.forEach((row, index) => {
        assert.equal(row[0][0], origins[index]);
        assert.equal(row[0][1], index);
        assert.equal(row[0][2], band);
      });
      assert.equal(origin, Math.max(...origins));
      this.onmessage({ data: { band, points: [], channels: [] } });
    }
    terminate() {}
  };
  t.after(() => { delete globalThis.Worker; });
  session.ping = async (_, gates, id, direct, prepare) => {
    if (plan.shots === 66) { await session.stop(true); session.check(id); }
    const band = (plan.shots + 1) % 5 === 0 ? 1 : 0, index = counts[band]++ % 12;
    assert.equal(gates, plan.bands[band].gates);
    const wire = ops.findLast((x) => x.op === OP.SEQ_WRITE).data;
    assert.deepEqual([...wire.slice(4, 172)], plan.bands[band].frames[index].flat());
    ops.push({ op: OP.SEQ_PLAY });
    await prepare();
    return { rows: [[plan.shots, index, band]], origin: plan.shots };
  };
  const send = b.link.send;
  b.link.send = async (op, ...args) => {
    const result = await send(op, ...args);
    if (op === OP.STATUS && ops.some((x) => x.op === OP.SEQ_PLAY)) return { ...result, mode: 2 };
    return result;
  };
  await assert.rejects(session.depth(b, plan, () => {}), { name: 'AbortError' });
  assert.deepEqual(counts, [53, 13]);
  assert.equal(sent.filter((band) => band === 1).length, 2);
  assert.equal(sent.filter((band) => band === 0).length, 42);
});

test('depth preloads calibrated 200 µs codes with silent tails; ESTOP prevents the next code', async (t) => {
  mockWorker(t);
  const { b, session, ops } = mock();
  const s = { ...defaults(), calibrated: false, linear: true };
  scene(s, 'depth');
  const plan = depthPlan(b);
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
  assert.equal(new DataView(head.buffer).getUint32(12, true), 200);
  const data = ops[first + 1].data;
  for (let i = 5; i < 173; i += 2) {
    assert.equal(data[i], 24);
    assert.equal(data[i + 168], 0);
  }
});
test('depth aborts on a changed EEPROM generation before playing any staged code', async (t) => {
  mockWorker(t);
  const { b, session, ops } = mock(), s = defaults();
  scene(s, 'depth');
  const send = b.link.send;
  b.link.send = async (op, ...args) => {
    const result = await send(op, ...args);
    if (op === OP.STATUS && ops.some((x) => x.op === OP.SEQ_PLAY)) return { ...result, mode: 2, generation: 1 };
    return result;
  };
  await assert.rejects(session.depth(b, depthPlan(b), assert.fail), /CAL/);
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
    if (op === OP.DESCRIBE) return { ...b.profile, generation };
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

test('measured carrier follows DESCRIBE through phase, pressure, range, spectrum and timestamps', () => {
  const b = board(), s = defaults(), d = desc();
  const set = (hz) => { d.set(u32(hz), 12); return decode(OP.DESCRIBE, d); };
  assert.throws(() => set(35999));
  assert.throws(() => set(44001));
  const point = { p: [0, 0, 50], amp: 128 };
  const initial = rawFrame(s, b, point, 0);
  b.profile = set(38000);
  const frame = rawFrame(s, b, point, 0);
  assert.notDeepEqual(frame, initial);
  close(wavelength(b.speed, b.profile.carrier), 343 / 38);
  close(emitters(s, [{ b, frame }])[0][6], tau * 38 / 343);
  const plan = depthPlan(b);
  close(plan.metres, 343 / 76000);
  close(plan.bands[0].lag, 4 + 95e-6 * 38000);
  assert.equal(envelopeRate(b, s), 38000);
  assert.equal(envelopeRate(b, { ...s, outputDivider: 2 }), 19000);
  const c = new Capture({ ...s, continuous: true, width: 2 }, b.profile.carrier);
  c.origin = 10;
  c.rows = Array.from({ length: 64 }, (_, i) => [Math.cos(tau * i / 8), 0, 0, 0, Math.sin(tau * i / 8), 0, 0, 0]);
  close(c.csv()[2][2], 10 + 2e6 / 38000);
  close(analyze(c, b.speed, 64).doppler, 38000 / 16);
});

test('sweep reloads frequency and invalidates old captures; repeat peak requires no new generation', async () => {
  const { b, session } = mock();
  let generation = 0, hz = 40000, state = 0, starts = 0;
  const r = new Uint8Array(32);
  r.set([5, 100, 0, 12]);
  r.set(u32(40450), 4);
  r.set(u32(40450), 12);
  new DataView(r.buffer).setFloat32(20, 43.125, true);
  b.resonance = decode(OP.RES_STATUS, r);
  assert.equal(b.resonance.peak, 43.125);
  assert.equal(b.resonance.receivers, 12);
  assert.equal(b.resonance.best, 40450);
  b.link.send = async (op) => {
    if (op === OP.RES_START) { starts++; state = 2; }
    if (op === OP.STATUS) return { mode: state === 2 ? 4 : 0, link: 1, generation, state };
    if (op === OP.RES_STATUS) return { saved: hz, state };
    if (op === OP.DESCRIBE) return { ...b.profile, generation, carrier: hz };
    if (op === OP.CAL_READ) return neutral();
  };
  b.cap = new Capture(defaults());
  await session.calibrate(b, false, true);
  await poll(b);
  assert.ok(b.job && b.cap);
  generation++; hz = 40450; state = 5;
  await poll(b);
  assert.equal(b.profile.carrier, hz);
  assert.equal(b.cap, null);
  assert.equal(b.job, null);
  await session.calibrate(b, false, true);
  state = 5;
  await poll(b);
  assert.equal(b.job, null);
  await session.calibrate(b, false, true);
  state = 6;
  await assert.rejects(poll(b), /RES FAIL/);
  assert.equal(starts, 3);
  assert.equal(b.profile.carrier, hz);
  const other = board(1);
  other.link = b.link;
  session.boards.push(other);
  await assert.rejects(session.run({ ...defaults(), layout: 'dual' }, []), /Carrier mismatch/);
});
