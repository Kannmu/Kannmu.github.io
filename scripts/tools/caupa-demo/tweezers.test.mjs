import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  add, board, defaults, dynamicTrapFrames, equalFluxWeights, length, mul,
  phasePairs, physical, piston, pose, sub, trapMode, trapPoint,
} from '../../../public/tools/caupa-demo/field.mjs';
import { scene } from '../../../public/tools/caupa-demo/controls.mjs';
import { emitters, View } from '../../../public/tools/caupa-demo/view.mjs';
import { averagedField, heat, pressure } from '../../../public/tools/caupa-demo/pressure.mjs';
import {
  buildPath, compileDynamicSequence, dynamicRoute, microSequence, TrapMotion,
} from '../../../public/tools/caupa-demo/path.mjs';
import { NO_ACK, OP } from '../../../public/tools/caupa-demo/protocol.mjs';
import { Session } from '../../../public/tools/caupa-demo/session.mjs';

function settings(overrides = {}) {
  const s = defaults();
  scene(s, 'tweezers');
  return Object.assign(s, overrides);
}
const magnitude = (sources, p) => Math.hypot(...pressure(sources, p).slice(0, 2));

test('face coordinates, piston, masks, gains and phase-only scene isolation', () => {
  const b = board(), p = [0, 0, 45];
  assert.deepEqual(pose(b).local(p), [0, 0, 52]);
  assert.equal(piston(1, 1), 1);
  assert.ok(Math.abs(piston(2 / 4.5, 0) - 0.5767248077568734) < 1e-12);
  const a = equalFluxWeights(b, p);
  assert.equal(a.active.length, 84);
  assert.equal(equalFluxWeights(b, [0, 0, 0]).total, 0);
  b.trims.channels[61].enabled = 0;
  b.trims.channels[3].gain = 122;
  const { active, channels } = equalFluxWeights(b, p);
  assert.equal(active.length, 83);
  assert.equal(channels[61].w, 0);
  assert.ok(Math.abs(channels[3].w / a.channels[3].w - 122 / 255) < 1e-12);
  const s = { ...defaults(), linear: true, calibrated: false, level: 39 };
  scene(s, 'tweezers');
  assert.deepEqual([s.center, s.layout, s.engine, s.calibrated, s.linear, s.workMaster],
    [p, 'up', 'phaseSeq', true, false, 104]);
  scene(s, 'raw');
  assert.deepEqual([s.linear, s.calibrated, s.level], [true, false, 39]);
});

test('quantized ±2, ±1 and bottle dark core below −30 dB relative to each sampled field peak', () => {
  const s = settings();
  for (const p of [[0, 0, 45], [18, -12, 42]]) {
    for (const bad of [[], [61], [61, 12], [61, 12, 23], [81, 17, 18], [78, 67, 21]]) {
      const b = board();
      b.master = 104;
      for (const i of bad) b.trims.channels[i].enabled = 0;
      const frames = () => ['catch', 'vortexBottle'].flatMap((mode) => dynamicTrapFrames(mode, b, p));
      const raw = frames();
      b.trims.channels.forEach((c, i) => { c.phase = (17 * i + 37) & 255; });
      assert.deepEqual(frames(), raw);
      assert.deepEqual(raw[3], raw[5]);
      assert.deepEqual(dynamicTrapFrames('altVortex', b, p), [raw[2], raw[4]]);
      for (const frame of raw.slice(0, 5)) {
        assert.equal(frame.byteLength, 84);
        const drive = physical(phasePairs(frame), b, s);
        assert.equal(drive[0][0], (frame[0] + 37) & 255);
        const sources = emitters(s, [{ b, frame: drive }]);
        assert.equal(sources.length, 84 - bad.length);
        // Sample both axial planes, not a hypothetical coherent sum.
        let peak = 0;
        for (let x = -10; x <= 10; x += 2)
          for (let z = -30; z <= 20; z += 2)
            peak = Math.max(peak, magnitude(sources, add(p, [x, 0, z])), magnitude(sources, add(p, [0, x, z])));
        const db = 20 * Math.log10(magnitude(sources, p) / peak);
        assert.ok(db < -30, `${p} ${bad}: ${db} dB`);
      }
    }
  }
});

test('slice/volume use mean energy and RMS, never the coherent mean of TDM slots', () => {
  const s = settings({ trap: 'vortexBottle', field: 'force', slice: 'XZ' });
  const b = board(), p = s.center;
  b.master = 104;
  const slots = dynamicTrapFrames(s.trap, b, p).map((f) => physical(phasePairs(f), b, s));
  const view = { pan: [0, 45] };
  const solve = () => {
    View.prototype.solve.call(view, s, [{ b, frame: slots[0], slots }], { p }, 0, 200, 200);
    return view.computeInput;
  };
  const input = solve();
  assert.equal(input.slots, 4);
  const groups = slots.map((_, i) => input.sources.slice(i * 84, (i + 1) * 84));
  const avg = averagedField(groups, p);
  const U = groups.map((g) => pressure(g, p, true)[2]);
  assert.equal(avg.potential, U.reduce((a, v) => a + v, 0) / 4);
  assert.equal(heat(input, 1, 1).data[0][0], avg.potential);
  assert.equal(avg.rms, Math.sqrt(groups.reduce((sum, g) => {
    const [re, im] = pressure(g, p);
    return sum + (re ** 2 + im ** 2);
  }, 0) / 4));
  // The model's axial minimum is not assumed to be the pressure null.
  for (const offset of [[2, 0, 0], [-2, 0, 0], [0, 2, 0], [0, -2, 0], [0, 0, 8], [0, 0, -8]])
    assert.ok(averagedField(groups, add(p, offset)).potential > avg.potential);
  s.average = false;
  s.slot = 2;
  assert.deepEqual(solve().sources, groups[2]);
  s.slice = '3D';
  s.field = 'db';
  assert.equal(solve().slots, 4);
  s.envelope = false;
  assert.equal(solve().slots, 1);
});

test('lead-in, closed seam, clipped paths, dark jumps and return respect speed and acceleration', () => {
  const [x, y, z] = trapPoint([18, 24, 5]);
  assert.ok(Math.abs(Math.hypot(x, y) - 22) < 1e-10 && z === 28);
  assert.equal(trapMode('vortexBottle', [0, 0, 49]), 'altVortex');
  for (const path of ['circle', 'eight', 'heart', 'star', 'helix', 'custom']) {
    const s = settings({ path, radius: 16, rise: 24, jump: 10, custom: [[0, 0, 0, true], [2, 0, 1], [0, 1, -1, true]] });
    const route = dynamicRoute(s, buildPath(s)), motion = new TrapMotion(s);
    motion.follow(route);
    let last = motion.p, velocity = [0, 0, 0], blank = false;
    for (let i = 0; i < 2500; i++) {
      if (i === 2300) motion.hover();
      motion.advance(0.012);
      const { p, jump, rgb } = motion.location;
      assert.ok(Math.hypot(p[0], p[1]) <= 22.000001 && p[2] >= 28 && p[2] <= 60);
      const v = mul(sub(p, last), 1 / 0.012);
      assert.ok(length(v) <= 60.00001, path);
      assert.ok(length(sub(v, velocity)) <= 800.001 * 0.012, `${path} ${i}`);
      if (jump) {
        assert.deepEqual(rgb, [0, 0, 0]);
        blank = true;
      }
      last = p;
      velocity = v;
    }
    assert.equal(blank, path === 'custom');
    assert.deepEqual(motion.p, s.center);
  }
});

test('v8 STEP micro headers; whole loops interleave slots and reserve space to hot-swap back', () => {
  const b = board();
  for (const hz of [500, 800, 1000]) for (const trap of ['altVortex', 'vortexBottle']) {
    const s = settings({ hz, trap, radius: 3, path: 'circle' });
    const frames = dynamicTrapFrames(trap, b, s.center), K = frames.length;
    const micro = microSequence(b, hz, frames);
    const head = new DataView(micro.head.buffer);
    assert.equal(head.byteLength, 24);
    assert.deepEqual([...micro.head.slice(0, 6)], [1, 9, 0, 0, K, 0]);
    assert.equal(head.getUint16(6, true), hz);
    assert.deepEqual([8, 12, 16, 20].map((i) => head.getUint32(i, true)), [0, 1e6 / hz, 0, 0]);
    assert.equal(micro.chunks.length, 1);
    assert.equal(micro.chunks[0].length, 4 + K * 84);
    const route = dynamicRoute(s, buildPath(s));
    const { image, period } = compileDynamicSequence(s, b, route, micro.size);
    assert.ok(period >= route.duration);
    assert.equal(image.head[1], 1); // start at the lead-in endpoint, not a remapped K→N segment
    assert.equal(image.size % (84 * K), 0);
    const body = Uint8Array.from(image.chunks.flatMap((c) => [...c.slice(4)]));
    for (const i of [0, 1, 2, 3, image.size / 84 - 1]) {
      const frame = dynamicTrapFrames(trap, b, route.at(i * 84 / image.size * route.duration).p)[i % K];
      assert.deepEqual(body.slice(i * 84, (i + 1) * 84), frame);
    }
    assert.equal(compileDynamicSequence(s, b, route, b.profile.arena), null);
    assert.equal(compileDynamicSequence({ ...s, paint: 'hue' }, b, route, 0), null);
  }
});

async function catchTrap(s) {
  const b = board(), log = [], errors = [];
  b.link = {
    async send(op, data, flags = 0) {
      log.push({ op, data, flags });
      if (op === OP.STATUS) return { mode: 0, faults: 0, link: 1 };
    },
  };
  const session = new Session([b], (e) => errors.push(e), () => {});
  await session.run(s, buildPath(s));
  const driver = session.tweezers;
  driver.close(); // advance explicitly, including while PLAY is blocked
  const tick = () => driver.tick(driver.last + 12);
  return { b, log, errors, session, driver, tick };
}

test('Catch → Lock → Track guard ramp, one PLAY in flight and explicit Release', async () => {
  const s = settings({ trap: 'vortexBottle' });
  const { b, log, errors, session, driver, tick } = await catchTrap(s);
  assert.deepEqual(log.map((e) => e.op), [OP.STOP, OP.MIC_STOP, OP.STATUS, OP.MEDIUM, OP.GUARD,
    OP.SEQ_BEGIN, OP.SEQ_WRITE, OP.SEQ_PLAY, OP.RGB]);
  assert.deepEqual([...log[4].data], [16, 255, 80]);
  assert.equal(log[5].data[4], 2);
  assert.equal(log[6].data.length, 172);
  assert.deepEqual(log.slice(5).map((e) => e.flags), [0, 0, 0, NO_ACK]);
  driver.lock();
  await tick();
  assert.equal(driver.stage, 'track');
  assert.deepEqual(log.slice(9, 12).map((e) => [e.op, e.flags]), [[OP.SEQ_BEGIN, NO_ACK], [OP.SEQ_WRITE, NO_ACK], [OP.SEQ_PLAY, 0]]);
  assert.equal(log[9].data[4], 4);
  assert.equal(log[10].data.length, 340);
  assert.deepEqual(log.filter((e) => e.op === OP.GUARD).map((e) => e.data[2]), [80, 84, 88, 92, 96, 100, 104]);
  await tick();
  assert.equal(log.length, 18);
  const play = Promise.withResolvers(), sent = Promise.withResolvers();
  const send = b.link.send;
  b.link.send = async (...args) => {
    await send(...args);
    if (args[0] === OP.SEQ_PLAY) {
      sent.resolve();
      await play.promise;
    }
  };
  s.center = [10, 0, 45];
  const writing = tick();
  await sent.promise;
  const p = driver.location.p;
  for (let i = 0; i < 50; i++) {
    s.center = [-i, 0, 45];
    await tick();
  }
  assert.deepEqual(driver.location.p, p);
  assert.equal(log.length, 21);
  play.resolve();
  await writing;
  s.workMaster = 255;
  for (let i = 0; i < 80; i++) await tick();
  assert.deepEqual(driver.location.p, [-22, 0, 45]);
  assert.equal(driver.master, 154);
  assert.equal(log.filter((e) => e.op === OP.STOP || e.op === OP.MEDIUM).length, 2);
  await session.stop();
  await tick();
  assert.equal(log.at(-1).op, OP.STOP);
  assert.deepEqual(errors, []);
});

test('ESTOP during tightening cancels all delayed GUARD and PLAY commands', async () => {
  const { log, session, driver, tick, errors } = await catchTrap(settings());
  driver.lock();
  const lock = tick();
  await new Promise((resolve) => setTimeout(resolve, 10));
  await session.stop(true);
  await lock;
  assert.equal(log.at(-1).op, OP.ESTOP);
  assert.equal(log.filter((e) => e.op === OP.GUARD).length, 1);
  assert.deepEqual(errors, []);
});

test('resident loop is uploaded after lead-in, silent on USB until return; jumps blank RGB over USB', async () => {
  const s = settings({ path: 'circle', radius: 3, resident: true });
  const { log, driver, tick, errors, session } = await catchTrap(s);
  driver.lock();
  await tick();
  driver.follow(dynamicRoute(s, buildPath(s)));
  await tick();
  assert.deepEqual(driver.location.p, s.center);
  for (let i = 0; i < 50; i++) await tick();
  assert.ok(driver.resident);
  const count = log.length;
  for (let i = 0; i < 50; i++) await tick();
  assert.equal(log.length, count);
  driver.follow();
  for (let i = 0; i < 50; i++) await tick();
  assert.deepEqual(driver.location.p, s.center);
  s.path = 'custom';
  s.custom = [[0, 0, 0], [1, 0, 0, true], [1, 1, 0]];
  driver.follow(dynamicRoute(s, buildPath(s)));
  for (let i = 0; i < 100; i++) await tick();
  assert.ok(!driver.resident);
  const colors = log.filter((e) => e.op === OP.RGB);
  assert.ok(colors.every((e) => e.flags === NO_ACK));
  assert.deepEqual([...colors[1].data], [0, 0, 0]);
  assert.deepEqual(colors[2].data, colors[0].data);
  assert.deepEqual(errors, []);
  await session.stop();
});
