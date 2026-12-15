import assert from 'node:assert/strict';
import { court, gate, world, crossing } from '../../../public/games/white-vault/world.mjs';
import { support, depth, trace, inStone, GROIN } from '../../../public/games/white-vault/field.mjs';

// Walk each flight in both directions, with the same foot disc as the camera.
// Endpoints are in world coordinates. The graph is not a collision oracle.
let paths = 0,
  halls = 0,
  bridges = 0,
  wet = 0,
  crossings = 0,
  plinths = 0,
  bathMouths = 0;
function check(i, j) {
  const h = court(i, j),
    f = world(h.x, h.z),
    north = court(i, j - 1),
    south = court(i, j + 1),
    east = court(i + 1, j);
  const { x, z, level: y, nave: a, width: w, length: b } = h;
  function follow(start, end, points, water = false) {
    for (let dir = 0; dir < 2; dir++) {
      let [u, v] = points[0],
        floor = start,
        immersed = false;
      for (const [U, V] of points.slice(1)) {
        const steps = Math.ceil(Math.hypot(U - u, V - v) / 0.1);
        for (let k = 1; k <= steps; k++) {
          const X = x + u + ((U - u) * k) / steps,
            Z = z + v + ((V - v) * k) / steps;
          const next = support(f, X, floor, Z);
          assert(
            next !== null && Math.abs(floor - next) < 0.206,
            `Blocked ${i},${j} from ${points} at ${X - x},${floor - y},${Z - z}`,
          );
          floor = next;
          immersed ||= depth(f, X, floor, Z) > 0.02;
        }
        u = U;
        v = V;
      }
      if (water) assert(immersed, `Dry bath ${i},${j}`);
      wet += Number(immersed);
      assert(Math.abs(floor - end) < 1e-5, `Wrong elevation ${i},${j}: ${floor} ≠ ${end}`);
      points.reverse();
      [start, end] = [end, start];
      paths++;
    }
  }
  const n = gate(north, h),
    s = gate(h, south),
    d = b - 1.61;
  follow(
    y,
    y,
    [
      [n, -b - 1.75],
      [n, -d],
      [0, -d],
      [0, d],
      [s, d],
      [s, b + 1.75],
    ],
    h.pool !== 5 || h.bridge,
  );
  follow(y, south.level, [
    [s, b - 0.2],
    [s, south.z - z - south.length + 0.2],
  ]);
  follow(y + (h.east ? 5.1 : 0), east.level + (east.west ? 5.1 : 0), [
    [w - 0.3, 0],
    [east.x - x - east.width + 0.3, 0],
  ]);
  // A side bath cuts through a barrel at right angles. Test both the
  // walking path and the transverse crown in each street leaving this hall.
  for (const block of f.blocks) {
    // Each square foot, including those at the edges of an immersion court,
    // needs bearing at all four corners. Test one millimetre below the bed.
    if (block[12] === 0.024 && Math.abs(block[5] - block[1] - 0.24) < 1e-6 &&
        Math.abs(block[8] + f.ox - x) < 45 && Math.abs(block[10] + f.oz - z) < 45) {
      for (const u of [block[0] + 0.001, block[4] - 0.001]) {
        for (const v of [block[2] + 0.001, block[6] - 0.001]) {
          const seat = [u + f.ox, block[1] - 0.001, v + f.oz];
          assert(inStone(f, seat), `Unsupported plinth ${i},${j} at ${seat}`);
        }
      }
      plinths++;
    }
    if (block[3] !== GROIN || block[7] === block[11]) continue;
    const X = f.ox + block[8],
      Z = f.oz + block[10],
      turn = block[7] < block[11];
    if (
      turn
        ? Math.abs(Z - z) > 0.001 || X < x + w || X > east.x - east.width
        : Math.abs(X - x - s) > 0.001 || Z < z + b || Z > south.z - south.length
    )
      continue;
    const floor = turn ? y + (h.east ? 5.1 : 0) : y;
    const crown = block[1] + Math.min(block[7], block[11]) - 0.05;
    const reach = Math.max(block[7], block[11]) + 4.6;
    let open = false;
    for (const dir of [-1, 1]) {
      const [u, v] = turn ? [0, dir] : [dir, 0];
      if (trace(f, [X, floor + 1.58, Z], [u, 0, v], reach, false)) continue;
      assert.equal(trace(f, [X, crown, Z], [u, 0, v], reach, false), null, `Clipped transverse arch at ${X},${Z}`);
      const U = X + reach * u,
        V = Z + reach * v;
      const bed = trace(f, [U, floor + 1, V], [0, -1, 0], 3, false);
      assert(bed, `No bath floor at ${U},${V}`);
      const footing = support(f, U, floor + 1 - bed.t, V);
      assert.notEqual(footing, null);
      follow(
        floor,
        footing,
        [
          [X - x, Z - z],
          [U - x, V - z],
        ],
        true,
      );
      open = true;
      bathMouths++;
    }
    assert(open, `Sealed bath at ${X},${Z}`);
  }
  for (const side of [-1, 1]) {
    const high = side > 0 ? h.east : h.west;
    // Sight through the crown from the nave into the barrel, rather than
    // checking only walking height, which misses a low-cut haunch.
    const across = (u, v, Y, Z) => trace(f, [x + side * u, y + Y, z + Z], [side, 0, 0], v - u, false);
    for (let k = 0; k < h.bays; k++) {
      assert.equal(
        across(a - 1.1, w - 0.1, h.spring + h.opening - 0.05, (k + 0.5) * h.bay - b),
        null,
        `Clipped arcade at ${i},${j} bay ${k} side ${side}`,
      );
    }
    assert.equal(across(a + 1.1, w - 0.1, (high ? 5.1 : 0) + 4.8, 0), null, `Clipped door at ${i},${j}`);
    const lane = side * (w - 1.6);
    if (!high)
      follow(y, y, [
        [side * (a - 0.84), 1.69],
        [lane, 1.69],
        [lane, 0],
        [side * (w + 1.75), 0],
      ]);
    if (h.loft)
      for (const sign of [-1, 1]) {
        if (!high && sign === side) continue;
        const landing = sign * d;
        follow(y, y + 5.1, [
          [0, landing],
          [lane, landing],
          [lane, 0],
          [high ? side * (w + 1.75) : lane, 0],
        ]);
      }
  }
  if (h.bridge) {
    follow(y + 5.1, y + 5.1, [
      [-w, 0],
      [w, 0],
    ]);
    bridges++;
  }
  const c = crossing(i, j);
  if (c) {
    const l = c.x - x,
      r = c.X - x,
      Z = c.z - z;
    follow(2.4, 2.4, [
      [l - 7, Z],
      [r + 7, Z],
    ]);
    for (const sign of [-1, 1]) {
      const side = Z + sign * (c.w - 1.8),
        pool = Z + sign * (c.w * 0.5);
      follow(
        2.4,
        2.4,
        [
          [l + 1.9, Z],
          [l + 1.9, side],
          [l + 15, side],
          [l + 15, pool],
          [r - 15, pool],
          [r - 15, side],
          [r - 1.9, side],
          [r - 1.9, Z],
        ],
        true,
      );
    }
    const arch = l + 3 + ((r - l - 6) / Math.ceil((r - l - 6) / 5.8)) * 0.5;
    follow(-1.5, -1.5, [
      [arch, Z - c.w + 4],
      [arch, Z + c.w - 4],
    ]);
    crossings++;
  }
  halls++;
}
const range = Number(process.argv[2] ?? 6);
for (let i = -range; i <= range; i++) for (let j = -range; j <= range; j++) check(i, j);
console.log({ halls, bridges, crossings, bathMouths, plinths, paths, wet });
