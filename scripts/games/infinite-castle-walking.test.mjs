import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Explorer, Land, EYE } from '../../docs/games/infinite-castle/legacy/spatial.js';
import { BAND_HEIGHT, WIDTH, bandBase } from '../../docs/games/infinite-castle/legacy/grid.js';
import { MeshWriter } from '../../docs/games/infinite-castle/legacy/kit-mesh.js';

import { districtJobs } from '../../docs/games/infinite-castle/legacy/district-jobs.js';
import { coord } from '../../docs/games/infinite-castle/legacy/grid.js';

const idle = { side: 0, forward: 0, turn: 0, tilt: 0, run: false };
const close = (actual, expected, tolerance = 1e-5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be near ${expected}`);

const flat = (x0, z0, x1, z1, y = 0) => [x0, z0, x1, z1, y, y, 0];
const geometry = (land, floors, boxes = [], cx = 0, cz = 0) =>
  land.put({ cx, cz, detail: true, cells: [], geometry: { floors: new Float32Array(floors), boxes: new Float32Array(boxes) } });
const pose = (x, height, z, yaw = 0) => ({ x, y: height + EYE, z, yaw, pitch: 0 });
const simulate = (explorer, seconds, input, hz = 60) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) explorer.update(1 / hz, { ...idle, ...input });
};

test('near an unloaded diagonal district, the circular body only blocks at the corner itself', () => {
  const land = new Land();
  for (const [cx, cz] of [[-1, -1], [0, -1], [-1, 0]]) geometry(land, flat(0, 0, WIDTH, WIDTH), [], cx, cz);
  const walker = new Explorer(land, pose(-.22, 0, -.22));
  assert.ok(land.clear(walker.x, 0, walker.z));
  assert.equal(walker.walk(.12, .12), false);
  close(walker.x, -.24 / Math.SQRT2, .002);
  close(walker.z, walker.x);
  geometry(land, flat(0, 0, WIDTH, WIDTH));
  assert.equal(walker.walk(.22, .22), true);
  assert.ok(walker.x > 0 && walker.z > 0);
});
test('walking, sprinting, crouching and jump arcs stay in sync with the ground collider', () => {
  const makeLand = roof => {
    const land = new Land();
    land.put({ cx: 0, cz: 0, detail: true, cells: [], geometry: {
      floors: new Float32Array([0, 0, 40, 40, 0, 0, 0]),
      boxes: new Float32Array([0, -1, 0, 40, 0, 40, ...roof]),
    } });
    return land;
  };
  const regular = new Explorer(makeLand([]), pose(16, 0, 16));
  const sprinter = new Explorer(makeLand([]), pose(16, 0, 16));
  simulate(regular, .9, { forward: 1 });
  simulate(sprinter, .9, { forward: 1, run: true });
  assert.ok(sprinter.z < regular.z - 1.5, 'sprint increases ground speed');

  const crouched = new Explorer(makeLand([0, 1.5, 0, 40, 1.8, 40]), pose(16, 0, 16));
  assert.equal(crouched.land.clear(crouched.x, crouched.footY, crouched.z), false, 'standing headroom is blocked');
  assert.equal(crouched.land.clear(crouched.x, crouched.footY, crouched.z, crouched.footY + 1.16), true,
    'the lower collision capsule fits beneath the lintel');
  crouched.crouched = crouched.crouchInput = crouched.wantsCrouch = true;
  crouched.height = 1.16;
  crouched.y = EYE + crouched.height - 1.8;
  simulate(crouched, .4, { crouch: false });
  assert.equal(crouched.crouched, true, 'standing remains blocked until there is headroom');
  close(crouched.footY, 0);

  const jumper = new Explorer(makeLand([]), pose(16, 0, 16));
  jumper.update(1 / 60, { ...idle, jump: true });
  assert.equal(jumper.grounded, false);
  let apex = jumper.y;
  for (let i = 0; i < 75; i++) {
    jumper.update(1 / 60, idle);
    apex = Math.max(apex, jumper.y);
  }
  assert.ok(apex > EYE + .7, 'jump gains visible height');
  assert.equal(jumper.grounded, true, 'jump lands on the generated floor');
  close(jumper.footY, 0);
});

test('standing reserves headroom before the crouch camera finishes rising', () => {
  const land = new Land();
  geometry(land, flat(0, 0, 16, 16), [5, 1.44, 0, 16, 1.64, 16]);
  const walker = new Explorer(land, pose(4.755, 0, 4, -Math.PI / 2));
  simulate(walker, .5, { crouch: true });
  simulate(walker, .4, { forward: 1, run: true });
  assert.equal(walker.crouched, false);
  close(walker.x, 4.76, .002);
  assert.ok(land.clear(walker.x, walker.footY, walker.z));
  simulate(walker, .75, { forward: 1, crouch: true });
  assert.ok(walker.x > 5.5);
  simulate(walker, .4, {});
  assert.equal(walker.crouched, true, 'the full standing body remains blocked below the lintel');
});

test('jump head clearance and interpolated cameras do not pass through a low ceiling', () => {
  const land = new Land();
  land.put({ cx: 0, cz: 0, detail: true, cells: [], geometry: {
    floors: new Float32Array([0, 0, 40, 40, 0, 0, 0]),
    boxes: new Float32Array([0, -1, 0, 40, 0, 40, 0, 2.4, 0, 40, 2.8, 40]),
  } });
  const jumper = new Explorer(land, pose(16, 0, 16));
  jumper.update(1 / 60, { ...idle, jump: true });
  let apex = jumper.y;
  for (let i = 0; i < 75; i++) {
    jumper.update(1 / 60, idle);
    apex = Math.max(apex, jumper.y);
  }
  assert.ok(apex <= 2.4 - 1.8 + EYE + 1e-4, 'the player stops below the ceiling rather than clipping through it');
  assert.equal(jumper.grounded, true);
  close(jumper.footY, 0);
  assert.ok(jumper.cameraY <= jumper.y + 1e-4);
});

test('low risers step both ways, camera eases to rest and fixed motion is consistent across refresh rates', () => {
  const land = new Land();
  land.put({ cx: 0, cz: 0, detail: true, cells: [], geometry: {
    floors: new Float32Array([0, 0, 3, 8, 0, 0, 0, 3, 0, 8, 8, .21, .21, 0]),
    boxes: new Float32Array([3, -.25, 0, 8, .21, 8]),
  } });
  const walker = new Explorer(land, pose(2.7, 0, 4, -Math.PI / 2));
  simulate(walker, .15, { forward: 1 });
  close(walker.y - EYE, .21);
  assert.ok(walker.cameraY < walker.y);
  simulate(walker, .6, {});
  assert.equal(walker.moving(), false);
  close(walker.cameraY, walker.y);
  simulate(walker, .5, { forward: -1 });
  close(walker.y - EYE, 0);

  const high = new Explorer(land, pose(2, 0, 6));
  const low = new Explorer(land, pose(2, 0, 6));
  for (const [explorer, hz] of [[high, 144], [low, 30]]) {
    simulate(explorer, 1, { forward: 1, turn: .18, tilt: .1 }, hz);
    assert.ok(explorer.z < 2.5 && explorer.grounded);
    close(explorer.y, EYE + .21);
  }
  for (const key of ['x', 'y', 'z', 'yaw', 'pitch']) close(high[key], low[key]);
});

test('a diagonal cannot tunnel through a rounded corner even with two clear endpoints', () => {
  const land = new Land();
  geometry(land, flat(0, 0, 16, 16), [5, 0, 5, 6, 3, 6]);
  const middle = 5 - .2395 / Math.SQRT2;
  const x = middle - .02, z = middle + .02;
  const walker = new Explorer(land, pose(x, 0, z));
  assert.ok(land.clear(x, 0, z) && land.clear(x + .04, 0, z - .04));
  assert.equal(walker.walk(.04, -.04), false);
  assert.ok(walker.x > x && walker.x < middle);
  assert.ok(land.clear(walker.x, walker.footY, walker.z));
});

test('a frame stall keeps sprinting against and sliding along a thin wall without clipping', () => {
  const land = new Land();
  geometry(land, flat(0, 0, 32, 32), [5, -.2, 0, 5.004, 3, 32]);
  const walker = new Explorer(land, pose(4.5, 0, 15));
  const regular = new Explorer(land, pose(4.5, 0, 15));
  const run = { ...idle, side: 1, forward: 1, run: true };
  for (let i = 0; i < 10; i++) {
    walker.update(.6, run);
    regular.update(.075, run);
    assert.ok(land.clear(walker.x, walker.footY, walker.z));
  }
  close(walker.x, 4.76, .002);
  assert.ok(walker.z < 12, 'the unblocked axis still advances');
  close(walker.x, regular.x);
  close(walker.z, regular.z);
});

test('descending support only catches crossed tops, with full body headroom for steps', () => {
  const land = new Land();
  geometry(land, [...flat(0, 0, 5, 8), ...flat(5, 0, 8, 8, .21)], [
    5, -.3, 0, 8, .21, 8,
    5, 1.91, 0, 8, 1.92, 8,
  ]);
  close(land.support(6, 4, .17, .24), .21);
  assert.equal(land.support(6, 4, -.02, .10), -Infinity, 'do not snap to a box above the previous foot');
  const walker = new Explorer(land, pose(4.5, 0, 4, -Math.PI / 2));
  simulate(walker, .6, { forward: 1, run: true });
  close(walker.x, 4.76, .002);
  close(walker.footY, 0);
  simulate(walker, .8, { forward: 1, crouch: true });
  assert.ok(walker.x > 5.5, 'the same step is accessible with enough headroom');
  close(walker.footY, .21);
});

test('landing catches the body on a floor-only ledge but falling restores an inset foothold', () => {
  const land = new Land();
  geometry(land, flat(1, 1, 8, 8));
  const walker = new Explorer(land, pose(7.7, 0, 4, -Math.PI / 2));
  const jumper = new Explorer(land, pose(8.15, 2, 4));
  simulate(jumper, .8, {});
  assert.equal(jumper.grounded, true, 'the disk still overlaps a floor beyond the center');
  close(jumper.footY, 0);
  assert.equal(jumper.safeY, undefined, 'edge-only support is not a checkpoint');

  const run = { ...idle, forward: 1, run: true };
  for (let i = 0; i < 120 && !walker.recovered; i++) walker.update(.075, run);
  assert.equal(walker.recovered, true);
  assert.equal(walker.grounded, true);
  close(walker.x, 7.7);
  close(walker.footY, 0);
  close(walker.cameraY, walker.y);
  close(walker.vx, 0);
  close(walker.yaw, -Math.PI / 2);
});

test('a covered checkpoint is skipped and an unloaded body waits for collision detail', () => {
  const land = new Land();
  geometry(land, flat(0, 0, 24, 16));
  const walker = new Explorer(land, pose(2, 0, 4, -Math.PI / 2));
  simulate(walker, 1, { forward: 1 });
  assert.ok(walker.safeX > 5);
  geometry(land, flat(0, 0, 4, 16), [4, -1, 0, 24, 4, 16]);
  walker.update(.075, idle);
  assert.equal(walker.recovered, true);
  assert.equal(walker.grounded, true);
  assert.ok(walker.x < 3.76 && land.clear(walker.x, walker.footY, walker.z));

  const before = walker.x;
  land.drop('0,0');
  simulate(walker, 2, { forward: 1, run: true });
  close(walker.x, before);
  close(walker.footY, 0);
  assert.equal(walker.grounded, false);
  geometry(land, flat(0, 0, 4, 16));
  walker.update(.075, idle);
  assert.equal(walker.recovered, true);
  assert.equal(walker.grounded, true);
  close(walker.x, before);
});

test('a vertical crossing waits for the missing diagonal block overlapped by the body', () => {
  const land = new Land(), seam = bandBase(1);
  const put = (cx, cz, cy, detail) => land.put({ cx, cz, cy, detail, cells: [], geometry: {
    floors: new Float32Array(cy === 0 ? flat(0, 0, WIDTH, WIDTH, seam - 1) : []), boxes: new Float32Array(),
  } });
  for (const [cx, cz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    put(cx, cz, 1, true);
    put(cx, cz, 0, cx < 0 || cz < 0);
  }
  const walker = new Explorer(land, pose(-.15, seam + .2, -.15));
  simulate(walker, .75, {});
  assert.equal(walker.pending, true);
  assert.equal(walker.grounded, false);
  close(walker.footY, seam);
  put(0, 0, 0, true);
  simulate(walker, .75, {});
  assert.equal(walker.pending, false);
  assert.equal(walker.grounded, true);
  close(walker.footY, seam - 1);
});

test('the head cannot jump into an outline-only upper block', () => {
  const land = new Land(), seam = bandBase(1), floor = seam - 2.1;
  land.put({ cx: 0, cz: 0, cy: 0, detail: true, cells: [], geometry: {
    floors: new Float32Array(flat(0, 0, WIDTH, WIDTH, floor)), boxes: new Float32Array(),
  } });
  land.put({ cx: 0, cz: 0, cy: 1, detail: false, cells: [] });
  const body = new Explorer(land, pose(12, floor, 12));
  body.update(1 / 120, { ...idle, jump: true });
  let highest = body.footY;
  for (let i = 0; i < 80; i++) {
    body.update(1 / 120, idle);
    highest = Math.max(highest, body.footY);
  }
  close(highest, seam - 1.8, .001);
  assert.equal(body.grounded, true);
  close(body.footY, floor);
});

test('a riser needs detailed headroom in the upper block before it can be climbed', () => {
  const land = new Land(), seam = bandBase(1), floor = seam - 2, step = floor + .25;
  land.put({ cx: 0, cz: 0, cy: 0, detail: true, cells: [], geometry: {
    floors: new Float32Array([...flat(0, 0, 5, 16, floor), ...flat(5, 0, 16, 16, step)]),
    boxes: new Float32Array([5, floor - .28, 0, 16, step, 16]),
  } });
  const walker = new Explorer(land, pose(4.5, floor, 12, -Math.PI / 2));
  simulate(walker, .5, { forward: 1 });
  close(walker.x, 4.76, .002);
  close(walker.footY, floor);
  land.put({ cx: 0, cz: 0, cy: 1, detail: true, cells: [], geometry: {
    floors: new Float32Array(), boxes: new Float32Array(),
  } });
  simulate(walker, .5, { forward: 1 });
  assert.ok(walker.x > 5.5 && walker.grounded);
  close(walker.footY, step);
});

test('crossing an XZ boundary with head in a different band waits for both blocks', () => {
  const land = new Land(), seam = bandBase(0), foot = seam - .65;
  const put = (cx, cy, detail, boxes = []) => land.put({ cx, cz: 0, cy, detail, cells: [], geometry: {
    floors: new Float32Array(cy === -1 ? flat(0, 0, WIDTH, WIDTH, foot - cy * BAND_HEIGHT) : []),
    boxes: new Float32Array(boxes),
  } });
  put(-1, -1, true);
  put(-1, 0, true);
  put(0, -1, true);
  put(0, 0, false);
  const walker = new Explorer(land, pose(-.6, foot, 12, -Math.PI / 2));
  simulate(walker, .6, { forward: 1, run: true });
  close(walker.x, -.24, .002);
  close(walker.footY, foot, 1e-4);
  assert.ok(walker.grounded && !walker.recovered, 'outline never masquerades as headroom');
  put(0, 0, true, [0, seam, 0, .6, seam + .8, WIDTH]);
  simulate(walker, .4, { forward: 1 });
  close(walker.x, -.24, .002);
  put(0, 0, true);
  simulate(walker, .4, { forward: 1 });
  assert.ok(walker.x > 0 && walker.grounded && !walker.recovered);
});

test('packed collision bins transfer and preserve wide radius queries and multi-tile sweeps', () => {
  const chunk = geometry(new Land(), [...flat(8.33, 6, 9.5, 10, .2), ...flat(8.33, 8.33, 10, 10, .4)],
    [10, 0, 1, 11, 3, 25], -1, 0);
  assert.ok(chunk.floorBins instanceof Uint32Array && chunk.boxBins instanceof Uint32Array);
  const transfer = [chunk.floors, chunk.boxes, chunk.floorBins, chunk.boxBins].map(array => array.buffer);
  const copy = structuredClone(chunk, { transfer });
  assert.ok(transfer.every(buffer => buffer.byteLength === 0));
  const land = new Land();
  land.install(copy);
  assert.equal(land.floor(-WIDTH + 7.9, 7.9, 1, .40), undefined);
  close(land.floor(-WIDTH + 7.9, 7.9, 1, .55), .2);
  close(land.floor(-WIDTH + 7.9, 7.9, 1, .62), .4);
  close(land.trace(-WIDTH + 1, 7, 16, 15, 0, 1.8), (9 - .2399) / 16);
  close(land.trace(-WIDTH + 17, 22, -16, -15, 0, 1.8), (6 - .2399) / 16);
});

test('packed writer refuses overflow instead of wrapping a render vertex', () => {
  const writer = new MeshWriter(false, false, 1, true);
  assert.throws(() => writer.box(140, 0, 0, 141, 1, 1), /outside packed range/);
});

test('the palace mesh keeps its independent palette and lamp channels', () => {
  // Infinite Castle uses this constructor shape and writes its own palette/lamp metadata.
  const writer = new MeshWriter(true, true, 1, true);
  writer.materials = new Uint8Array(24).fill(25);
  writer.lamps.push(1, 2, 3, 1);
  writer.box(0, 0, 0, 2, 1, 2);
  writer.floor(0, 0, 2, 2, 1);
  writer.obstruction(0, 0, 0, 2, 1, 2);
  const mesh = writer.finish();
  assert.ok(mesh.position instanceof Int16Array && mesh.normal instanceof Int8Array && mesh.index instanceof Uint16Array);
  assert.ok(writer.materials.every(code => code === 25));
  assert.ok(mesh.ambient.every(value => value === 255));
  assert.deepEqual([...mesh.bounds], [0, 0, 0, 2, 1, 2]);
  assert.deepEqual([...mesh.floors], [0, 0, 2, 2, 1, 1, 0]);
  assert.deepEqual([...mesh.boxes], [0, 0, 0, 2, 1, 2]);
  assert.deepEqual([...mesh.lamps], [1, 2, 3, 1]);
  for (const field of ['light', 'material', 'instances', 'waterBounds']) assert.equal(Object.hasOwn(mesh, field), false);
});

const middle = WIDTH / 2;

for (const coarse of [false, true]) test(`predicts motion rather than camera direction (${coarse ? 'coarse' : 'desktop'})`, () => {
  const corner = districtJobs(-1, -1, coarse);
  assert.equal(corner[0].key, '-1,-1');
  for (const key of ['0,-1', '-1,0', '0,0']) assert.ok(corner.find(job => job.key === key)?.detail);
  assert.deepEqual(corner, districtJobs(-.5, -.5, coarse));
  const moving = districtJobs(WIDTH * .25, middle, coarse, { vx: 27, yaw: Math.PI / 2 });
  const reversing = districtJobs(WIDTH * .25, middle, coarse, { vx: -27, yaw: Math.PI / 2 });
  assert.equal(moving.find(job => job.key === '1,0').detail, true);
  assert.equal(reversing.find(job => job.key === '1,0').detail, false);
  const ahead = jobs => jobs.find(job => job.key === '1,0').distance;
  assert.ok(ahead(moving) + WIDTH * .2 < ahead(reversing));
});

test('all eight chunks at a three-axis join reserve collision detail before skyline work', () => {
  for (const coarse of [false, true]) {
    const jobs = districtJobs(-.12, -.12, coarse, { y: -8.4 - .04, vy: -2 });
    const keys = new Set(jobs.filter(j => j.detail && j.urgent).map(j => j.key));
    for (const x of [-1, 0]) for (const z of [-1, 0]) for (const cy of [-1, 0]) assert.ok(keys.has(coord(x, z, cy)));
    assert.equal(jobs.filter(j => j.detail).length, 8);
    assert.ok(jobs.length <= (coarse ? 39 : 51));
  }
});
