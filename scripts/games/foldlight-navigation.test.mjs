import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Explorer, Land, EYE } from '../../docs/games/foldlight/spatial.js';
import { BAND_HEIGHT, DIRECTIONS, LEVEL, TILE, WIDTH, bandBase, coord } from '../../docs/games/foldlight/grid.js';
import { buildGeometry } from '../../docs/games/foldlight/kit.js';
import { faceFrame } from '../../docs/games/foldlight/kit-shell.js';
import { MIN_Y, seedHash } from '../../docs/games/foldlight/world-grid.js';
import { coreSite } from '../../docs/games/foldlight/world-sky.js';
import { generateDistrict } from '../../docs/games/foldlight/world.js';

const idle = { side: 0, forward: 0, turn: 0, tilt: 0, run: false };
const close = (actual, expected, tolerance = 1e-5) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `expected ${actual} to be near ${expected}`);

const cell = (kind, x, y, z, ports = 0, rails = 0, dir = 0) => ({ kind, x, y, z, ports, rails, dir });
const flat = (x0, z0, x1, z1, y = 0) => [x0, z0, x1, z1, y, y, 0];
const geometry = (land, floors, boxes = [], cx = 0, cz = 0) =>
  land.put({ cx, cz, detail: true, cells: [], geometry: { floors: new Float32Array(floors), boxes: new Float32Array(boxes) } });
const pose = (x, height, z, yaw = 0) => ({ x, y: height + EYE, z, yaw, pitch: 0 });
const built = (land, cells, cx = 0, cz = 0) =>
  land.put({ cx, cz, detail: true, cells, geometry: buildGeometry({ cells, seed: 1, style: 0 }) });
const simulate = (explorer, seconds, input, hz = 60) => {
  for (let i = 0; i < Math.round(seconds * hz); i++) explorer.update(1 / hz, { ...idle, ...input });
};

const seed = 'sun-court';
const install = (land, district) => land.put({ ...district, detail: true, geometry: buildGeometry(district) });
const gateCenter = (home, gate, offset = 0) => {
  const [dx, dz] = DIRECTIONS[gate.dir];
  return [home.cx * WIDTH + (gate.x + .5) * TILE + dx * offset,
    home.cy * BAND_HEIGHT + gate.y * LEVEL,
    home.cz * WIDTH + (gate.z + .5) * TILE + dz * offset];
};

function generatedGate(cy) {
  const home = generateDistrict(seed, -1, -1, cy);
  const gate = home.gates.find(candidate => candidate.dir === 1);
  assert.ok(gate, `expected a generated east gate in band ${cy}`);
  const neighbor = generateDistrict(seed, home.cx + 1, home.cz, cy);
  assert.ok(neighbor.gates.some(other => other.dir === 3 && other.z === gate.z && other.y === gate.y));
  return { home, gate, neighbor };
}

function raisedGate() {
  const gate = { x: WIDTH / TILE - 1, y: 2, z: 1, dir: 1 };
  const district = (cx, x, dir) => ({ cx, cz: -1, cy: 0, seed,
    cells: [cell('terrace', x, gate.y, gate.z, 1 << dir)] });
  return { gate, home: district(-1, gate.x, gate.dir), neighbor: district(0, 0, 3) };
}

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

test('real collision supports walking across generated grade and buried gates and a raised boundary', () => {
  for (const { home, gate, neighbor } of [generatedGate(0), generatedGate(-1), raisedGate()]) {
    const [dx, dz] = DIRECTIONS[gate.dir];
    const land = new Land();
    for (const district of [home, neighbor]) install(land, district);
    const [x, y, z] = gateCenter(home, gate);
    const explorer = new Explorer(land, pose(x, y, z, Math.atan2(-dx, -dz)));
    assert.ok(explorer.grounded);
    simulate(explorer, 2, { forward: 1 });
    assert.equal(land.at(explorer.x, explorer.z, y).cx, neighbor.cx);
    assert.equal(land.at(explorer.x, explorer.z, y).cz, neighbor.cz);
    assert.ok(explorer.grounded && !explorer.recovered);
    close(explorer.y, y + EYE);
  }
});

test('a saved foothold at an elevated district edge can be restored after its neighbor unloads', () => {
  const land = new Land(), { home, neighbor, gate } = raisedGate();
  for (const district of [home, neighbor]) install(land, district);
  const [x, y, z] = gateCenter(home, gate, TILE * .5 + .11);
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

test('descending a generated switchback waits at a non-detailed vertical block and then resumes in place', () => {
  const sites = new Map(), word = seedHash(seed);
  for (let cx = 0; cx < 5; cx++) for (let cz = 0; cz < 5; cz++) {
    const site = coreSite(word, cx, cz);
    if (site && !sites.has(site.dir)) sites.set(site.dir, { cx, cz });
  }
  assert.ok(sites.size >= 2, 'exercise more than one generated orientation');
  for (const [cy, { cx, cz }] of [-1, 0].map((band, i) => [band, [...sites.values()][i]])) {
    const land = new Land(), seam = bandBase(cy);
    const upper = generateDistrict(seed, cx, cz, cy), lower = generateDistrict(seed, cx, cz, cy - 1);
    const core = upper.cells.find(({ kind, y }) => kind === 'core' && y === MIN_Y);
    assert.ok(core, 'the generated floor has a switchback landing at the band join');
    const frame = faceFrame(cx * WIDTH + core.x * TILE, cz * WIDTH + core.z * TILE, core.dir);
    const [dx, dz] = DIRECTIONS[core.dir], yaw = Math.atan2(dx, dz);
    const [x0, , z0] = frame(5.86, seam, 0);
    const depth = ({ x, z }) => (x0 - x) * dx + (z0 - z) * dz;
    const [x, , z] = frame(5.86, seam, 1.65);
    install(land, upper);
    land.put({ ...lower, detail: false });
    const walker = new Explorer(land, pose(x, seam, z, yaw));
    assert.ok(walker.grounded);
    simulate(walker, 1, { forward: 1 }, 120);
    assert.ok(depth(walker) > 2.46 && depth(walker) < 3.2, 'reached the stair opening, then stopped');
    close(walker.footY, seam);
    assert.equal(walker.grounded, false, 'unknown collision does not create a floor');
    assert.equal(walker.pending, true);
    const stoppedAt = depth(walker);
    simulate(walker, 1, { forward: 1 }, 120);
    close(depth(walker), stoppedAt);
    close(walker.footY, seam);

    install(land, lower);
    let crossed = false;
    for (let frame = 0; frame < 140; frame++) {
      walker.update(1 / 120, { ...idle, forward: Number(depth(walker) < 6.85) });
      assert.equal(walker.recovered, false, 'no checkpoint teleport');
      assert.ok(land.clear(walker.x, walker.footY, walker.z));
      crossed ||= land.at(walker.x, walker.z, walker.footY).cy === cy - 1;
    }
    assert.ok(crossed && walker.grounded && depth(walker) > 6.4);
    close(walker.footY, seam - LEVEL / 2);
  }
});

test('a spawn at a generated gate waits for its own detail instead of moving back to a loaded neighbor', () => {
  const { home, gate, neighbor: next } = generatedGate(-1);
  const [dx, dz] = DIRECTIONS[gate.dir];
  const [x, foot, z] = gateCenter(home, gate, TILE / 2 + .7);
  const land = new Land();
  install(land, home);
  const walker = new Explorer(land, pose(x, foot, z, Math.atan2(-dx, -dz)));
  simulate(walker, .5, { forward: 1 });
  land.put({ ...next, detail: false });
  simulate(walker, .5, { forward: 1 });
  assert.equal(walker.pending, true);
  close(walker.x, x);
  close(walker.z, z);
  close(walker.footY, foot);

  install(land, next);
  simulate(walker, .1, {});
  assert.equal(walker.pending, false);
  assert.equal(walker.grounded, true);
  close(walker.x, x);
  close(walker.z, z);
  close(walker.footY, foot);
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
