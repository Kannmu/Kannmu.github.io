import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OrbitCamera } from '../../../public/tools/shared/orbit-camera.mjs';
import { add, board, defaults, arrange, pose, rawFrame } from '../../../public/tools/caupa-demo/field.mjs';
import { emitters, fieldBox, slicePoint, View } from '../../../public/tools/caupa-demo/view.mjs';
import { depthPlan } from '../../../public/tools/caupa-demo/depth.mjs';
import { pressure, volume } from '../../../public/tools/caupa-demo/pressure.mjs';

const close = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test('pan, anchor zoom, screen-plane drags and pole views share one projection', () => {
  const c = new OrbitCamera(),
    w = 920,
    h = 510;
  for (const perspective of [true, false])
    for (const [yaw, pitch] of [
      [15, 18],
      [0, 90],
      [90, -90],
      [-115, -37],
    ]) {
      c.reset([0, 5, 45], 190);
      c.perspective = perspective;
      c.angles(yaw, pitch);
      const p = [-13, 5, 60],
        [a, b, z] = c.project(p, w, h);
      const [x, y] = c.project(add(p, c.delta(23, -15, h, z)), w, h);
      close(x, a + 23);
      close(y, b - 15);
      for (let i = 0; i < 3; i++) {
        const axis = c.axis(p, i, h);
        if (!axis) continue;
        const q = [...p];
        q[i] += axis.distance(30 * axis.dx, 30 * axis.dy);
        const [u, v] = c.project(q, w, h);
        close(u, a + 30 * axis.dx);
        close(v, b + 30 * axis.dy);
      }
      const pivot = add(c.center, c.delta(100, -30, h));
      c.zoom(0.7, w, h, w / 2 + 100, h / 2 - 30);
      c.pan(-9, 12, h);
      const [u, v] = c.project(pivot, w, h);
      close(u, w / 2 + 91);
      close(v, h / 2 - 18);
    }
});

test('Home frames both boards and the target across wide, narrow and offset layouts', () => {
  const camera = new OrbitCamera(),
    canvas = { clientWidth: 1000, clientHeight: 700 };
  const view = { camera, c: { canvas } };
  const s = defaults(),
    boards = [board(), board(1)];
  for (const layout of ['dual', 'side', 'free']) {
    Object.assign(s, { layout, dx: 195, dy: -125, tiltX: 25, tiltY: 40 });
    arrange(boards, s);
    View.prototype.reset.call(view, s, false, boards);
    for (const [w, h] of [
      [1000, 700],
      [340, 620],
      [800, 250],
    ]) {
      camera.span = view.fit.measure(w, h);
      for (const p of [s.center, ...boards.flatMap((b) => pose(b).tx)]) {
        const [x, y] = camera.project(p, w, h);
        assert.ok(x > 0 && x < w && y > 0 && y < h, `${layout}: ${x}, ${y}`);
      }
    }
  }
});

test('depth uses one mm scale for the real board, XY, Z and F framing', () => {
  const b = board(), camera = new OrbitCamera(), plan = depthPlan(b);
  const canvas = { clientWidth: 1050, clientHeight: 740 };
  const view = Object.assign(Object.create(View.prototype), {
    c: { canvas }, camera, glCanvas: { dataset: { webgpu: 'ready' } },
    clear: () => ({ c: { beginPath() {}, arc() {}, fill() {} }, w: 1050, h: 740 }),
    gl(cam, s, entries, loc, t, step, w, h, fast, input) {
      assert.equal(cam, camera);
      assert.equal(entries[0].b, b);
      assert.equal(input.sources.length, 0);
    },
  });
  const s = { ...defaults(), mode: 'depth', gridVisible: false, fieldVisible: false };
  view.reset(s);
  assert.equal(camera.perspective, false);
  const points = [[0, 0, 0.5], [0.1, 0, 0.5], [0, 0.1, 0.5], [0, 0, 0.6]].map((xyz) =>
    ({ xyz, range: Math.hypot(...xyz), db: 12 }));
  for (const pitch of [90, 0]) {
    camera.angles(0, pitch);
    view.drawDepth(s, plan, points, b);
    const xy = (i) => view.returns.find((p) => p.xyz === points[i].xyz).screen;
    close(xy(1)[0] - xy(0)[0], 100 * 740 / camera.span);
    close(xy(0)[1] - xy(pitch ? 2 : 3)[1], 100 * 740 / camera.span);
    const [tx] = pose(b).tx;
    close(camera.project(tx, 1050, 740)[0] - xy(0)[0], plan.tx[0][0] * 1000 * 740 / camera.span);
  }
  view.reset(s, true);
  assert.deepEqual(camera.center, [25, 25, 525]);
});

test('3D voxels match the complex point-source sum across the entire box, including mirrors and opposed arrays', () => {
  const s = defaults(),
    bs = [board(), board(1)],
    n = 9;
  for (const layout of ['up', 'dual', 'down', 'side', 'free']) {
    s.layout = layout;
    arrange(bs, s);
    const boards = ['up', 'down'].includes(layout) ? bs.slice(0, 1) : bs;
    for (const x of [0, 14]) {
      const loc = { p: [x, 0, 45], amp: 128 };
      const entries = boards.map((b) => ({ b, frame: rawFrame(s, b, loc, 0) }));
      const box = fieldBox(s, entries, loc, 0),
        sources = emitters(s, entries, true);
      if (layout === 'down') assert.equal(sources.length, 168);
      const args = { sources, box, n },
        data = volume({ ...args, reuse: true });
      const samples = new Float32Array(2 * n ** 3);
      volume(args, 0, 4, samples);
      const fine = volume(args, 4, n, samples);
      close(data.peak, fine.peak, 0.0002);
      assert.ok(data.peak > 0);
      for (let k = 0; k < n ** 3; k++) {
        const p = box.min.map((v, i) => v + (box.size[i] * ((Math.floor(k / n ** i) % n) + 0.5)) / n);
        const [re, im] = pressure(sources, p);
        close((data.voxels[k * 4] * data.peak) / 255, Math.hypot(re, im), data.peak / 510 + 0.0002);
        close(samples[2 * k], re, 0.0002);
        close(samples[2 * k + 1], im, 0.0002);
      }
    }
  }
});

test('silent channels do not leak stale pressure through the cached basis', () => {
  const s = defaults(),
    b = board(),
    loc = { p: s.center, amp: 128 };
  const entries = [{ b, frame: rawFrame(s, b, loc, 0) }];
  const args = { n: 11, box: fieldBox(s, entries, loc, 0), sources: emitters(s, entries, true), reuse: true };
  assert.ok(volume(args).peak > 0);
  for (const source of args.sources) source[8] = 0;
  const result = volume(args);
  assert.equal(result.peak, 0);
  assert.ok(!result.voxels.some(Boolean));
  s.slice = 'XZ';
  s.span = 100;
  s.offset = 6;
  assert.deepEqual(slicePoint(s, 0.1, -0.2, [1, 52]), [11, 6, 32]);
});
