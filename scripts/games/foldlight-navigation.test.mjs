import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Explorer, Land, EYE } from '../../docs/games/foldlight/spatial.js';
import { DIRECTIONS, LEVEL, TILE, WIDTH, coord } from '../../docs/games/foldlight/grid.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const idle = { side: 0, forward: 0, turn: 0, tilt: 0, vertical: 0, run: false };
const close = (actual, expected, tolerance = 1e-5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be near ${expected}`);

const cell = (kind, x, y, z, ports = 0, rails = 0, dir = 0) => ({ kind, x, y, z, ports, rails, dir });
const flat = (x0, z0, x1, z1, y = 0) => [x0, z0, x1, z1, y, y, 0];
const geometry = (land, floors, boxes = [], cx = 0, cz = 0) =>
  land.put({ cx, cz, detail: true, cells: [], geometry: { floors: new Float32Array(floors), boxes: new Float32Array(boxes) } });
const pose = (x, height, z, yaw = 0) => ({ x, y: height + EYE, z, yaw, pitch: 0, fly: false });
const built = (land, cells, cx = 0, cz = 0) =>
  land.put({ cx, cz, detail: true, cells, geometry: buildGeometry({ cells, seed: 1, style: 0 }) });
const simulate = (explorer, seconds, input, hz = 60) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) explorer.update(1 / hz, { ...idle, ...input });
};

test('real geometry climbs and descends stairs, including basement approaches in all orientations', () => {
  for (const [dir, [dx, dz]] of DIRECTIONS.entries()) {
    const back = (dir + 2) & 3;
    const rails = 15 & ~(1 << dir) & ~(1 << back);
    const land = new Land(), lo = -2;
    built(land, [cell('court', 1 - dx, lo, 1 - dz, 1 << dir),
      cell('stair', 1, lo, 1, 1 << back, rails, dir), cell('landing', 1, lo + 1, 1, 1 << dir, rails, dir),
      cell('gallery', 1 + dx, lo + 1, 1 + dz, 1 << back)]);
    const yaw = Math.atan2(-dx, -dz), mid = TILE * 1.5;
    const a = new Explorer(land, pose(mid - dx * TILE, lo * LEVEL, mid - dz * TILE, yaw));
    simulate(a, 2.4, { forward: 1, run: true });
    close(a.y - EYE, (lo + 1) * LEVEL);
    close((a.x - mid) * dx + (a.z - mid) * dz, TILE, .5);
    a.stop();
    simulate(a, 2.4, { forward: -1, run: true });
    close(a.y - EYE, lo * LEVEL);
    close((a.x - mid) * dx + (a.z - mid) * dz, -TILE, .5);
  }
});

test('a real door blocks its jamb but permits passage at the aperture and local districts meet at raised levels', () => {
  const land = new Land();
  built(land, [cell('room', 1, 0, 1, 5), cell('street', 1, 0, 0, 4), cell('street', 1, 0, 2, 1)]);
  const doorway = new Explorer(land, pose(12, 0, 5, Math.PI));
  const jamb = new Explorer(land, pose(10.65, 0, 5, Math.PI));
  simulate(doorway, 2, { forward: 1 });
  simulate(jamb, 2, { forward: 1 });
  assert.ok(doorway.z > 12);
  assert.ok(jamb.z < 8.2);

  const high = 2 * LEVEL, seam = new Land();
  built(seam, [cell('terrace', 8, 2, 1, 2)], -1, -1);
  const walker = new Explorer(seam, pose(-2, high, -WIDTH + TILE * 1.5, -Math.PI / 2));
  simulate(walker, 1, { forward: 1 });
  close(walker.x, -.24, .002);
  assert.equal(seam.clear(-.12, high, walker.z), false, 'the body stops short of an unloaded district');
  seam.put({ cx: 0, cz: -1, detail: false, cells: [] });
  simulate(walker, .3, { forward: 1 });
  close(walker.x, -.24, .002);
  built(seam, [cell('terrace', 0, 2, 1, 8)], 0, -1);
  simulate(walker, 1, { forward: 1 });
  assert.ok(walker.x > 3);
  close(walker.y, high + EYE);
});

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

test('generated districts support walking across a real raised boundary', () => {
  const seed = 'sun-court';
  const home = generateDistrict(seed, -1, -1);
  const gate = home.gates.find(candidate => candidate.y === 2);
  assert.ok(gate, 'expected an elevated gate at the seeded district edge');
  const [dx, dz] = DIRECTIONS[gate.dir];
  const neighbor = generateDistrict(seed, home.cx + dx, home.cz + dz);
  const land = new Land();
  for (const district of [home, neighbor]) {
    land.put({ ...district, detail: true, geometry: buildGeometry(district) });
  }
  const x = home.cx * WIDTH + (gate.x + .5) * TILE;
  const z = home.cz * WIDTH + (gate.z + .5) * TILE;
  const explorer = new Explorer(land, pose(x, gate.y * LEVEL, z, Math.atan2(-dx, -dz)));
  simulate(explorer, 2, { forward: 1 });
  assert.equal(land.at(explorer.x, explorer.z).cx, neighbor.cx);
  assert.equal(land.at(explorer.x, explorer.z).cz, neighbor.cz);
  close(explorer.y, gate.y * LEVEL + EYE);
});

test('a saved foothold at an elevated district edge can be restored after its neighbor unloads', () => {
  const land = new Land(), seed = 'sun-court';
  const home = generateDistrict(seed, -1, -1);
  const gate = home.gates.find(candidate => candidate.y === 2);
  const [dx, dz] = DIRECTIONS[gate.dir];
  const neighbor = generateDistrict(seed, home.cx + dx, home.cz + dz);
  for (const district of [home, neighbor]) land.put({ ...district, detail: true, geometry: buildGeometry(district) });
  const y = gate.y * LEVEL, edge = TILE * .5 + .11;
  const x = home.cx * WIDTH + (gate.x + .5) * TILE + dx * edge;
  const z = home.cz * WIDTH + (gate.z + .5) * TILE + dz * edge;
  assert.ok(land.clear(x, y, z));
  land.drop(coord(home.cx, home.cz));
  assert.equal(land.clear(x, y, z), false);
  const anchor = land.insetLanding(x, y, z);
  assert.ok(anchor);
  assert.ok(Math.hypot(anchor.x - x, anchor.z - z) < .45);
  assert.equal(land.at(anchor.x, anchor.z).cx, neighbor.cx);
  assert.equal(land.at(anchor.x, anchor.z).cz, neighbor.cz);
  const body = new Explorer(land, anchor);
  assert.ok(body.grounded);
  close(body.footY, y);
});
test('landing cannot pass through roof slabs, pillars or a blocked lateral approach', () => {
  const real = new Land();
  built(real, [cell('room', 1, 0, 1)]);
  assert.equal(real.landing(12, 12, 9), null);
  assert.deepEqual(real.landing(12, 12, 2), { x: 12, y: EYE, z: 12 });

  const land = new Land();
  land.put({ cx: 0, cz: 0, detail: true, cells: [], geometry: {
    floors: new Float32Array([5, 3, 8, 5, 0, 0, 0]),
    boxes: new Float32Array([4.3, 0, 2, 4.5, 5, 6, 6.7, 0, 3.7, 7.3, 4, 4.3]),
  } });
  assert.equal(land.landing(4, 4, 3), null);
  assert.equal(land.landing(7, 4, 3), null);
  assert.ok(land.landing(7, 4, 5)); // Move laterally above the pillar, then land.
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

  const high = new Explorer(land, { ...pose(0, 10, 0), fly: true });
  const low = new Explorer(land, { ...pose(0, 10, 0), fly: true });
  for (const [explorer, hz] of [[high, 144], [low, 30]]) {
    simulate(explorer, 3, { forward: 1, turn: .45, tilt: .1, vertical: -1 }, hz);
    assert.ok(explorer.y < -2 * LEVEL + EYE);
    assert.equal(explorer.cameraY, explorer.y);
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

test('a fall past the deepest playable level recovers instead of standing on bedrock', () => {
  const land = new Land();
  built(land, [cell('terrace', 1, 0, 1, 0, 0)]);
  const walker = new Explorer(land, pose(12, 0, 12, -Math.PI / 2));
  const run = { ...idle, forward: 1, run: true };
  for (let i = 0; i < 180 && !walker.recovered; i++) walker.update(1 / 60, run);
  assert.equal(walker.recovered, true);
  assert.ok(walker.x < 16 && walker.grounded);
  close(walker.footY, 0);
});
