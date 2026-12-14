import assert from 'node:assert/strict';
import { build } from '../../../public/games/white-vault/world.mjs';
import { masonry } from '../../../public/games/white-vault/stone.mjs';
import { mixUint32 } from '../../../public/games/shared/world-hash.mjs';
import { support } from '../../../public/games/white-vault/walk.mjs';

// Flood all walkable elevations, keeping the overpass separate from the pool
// below. Every accepted link must work in reverse, including stair treads.
function connected(tile) {
  const { solids, cuts } = tile;
  const scale = 6,
    n = 64 * scale;
  const visited = new Set(),
    queue = [];
  const id = (x, z, h) => (x + n * z) * 1024 + Math.round(h * 32);
  const gates = cuts.map(({ dx, dz, end, sill }) => [
    Math.round((32 + dx * 31 + end * Math.abs(dz)) * scale),
    Math.round((32 + dz * 31 + end * Math.abs(dx)) * scale),
    sill,
  ]);
  function push(x, z, h) {
    const key = id(x, z, h);
    if (visited.has(key)) return;
    visited.add(key);
    queue.push(x, z, h);
  }
  push(...gates[0]);
  for (let k = 0; k < queue.length; k += 3) {
    const x = queue[k],
      z = queue[k + 1],
      h = queue[k + 2];
    function move(x, z) {
      if (x < 1 || x >= n || z < 1 || z >= n || visited.has(id(x, z, h))) return;
      const y = support(solids, x / scale - 32, z / scale - 32, h);
      if (y >= h - 0.251) push(x, z, y);
    }
    move(x - 1, z);
    move(x + 1, z);
    move(x, z - 1);
    move(x, z + 1);
  }
  const here = (x, z, y) => visited.has(id(Math.round((32 + x) * scale), Math.round((32 + z) * scale), y));
  for (const { sx, sz, C, y, floor } of tile.courts) {
    const [x, z] = tile.flip ? [sz, sx] : [sx, sz];
    assert(here(x * C, z * C, floor ?? y), `Court ${tile.i},${tile.j} ${sx},${sz}`);
  }
  for (const [x, z, h] of gates) assert(visited.has(id(x, z, h)), `Gate ${tile.i},${tile.j} ${x},${z}`);
  for (const { x, X, z, Z, level } of tile.pools)
    assert(
      queue.some(
        (h, k) =>
          k % 3 === 2 &&
          h < level &&
          queue[k - 2] > (32 + x) * scale &&
          queue[k - 2] < (32 + X) * scale &&
          queue[k - 1] > (32 + z) * scale &&
          queue[k - 1] < (32 + Z) * scale,
      ),
      `Water ${tile.i},${tile.j}`,
    );
}
const make = (i, j) => build(i, j, masonry(), mixUint32);
const size = Number(process.argv[2] || 10);
let count = 0,
  courts = 0,
  arches = 0;
for (let i = -size; i <= size; i++)
  for (let j = -size; j <= size; j++) {
    const tile = make(i, j);
    for (const { dx, dz, end, w, height, sill, bays } of tile.cuts) {
      const neighbor = make(i + dx, j + dz);
      const opposite = neighbor.cuts.find((c) => c.dx === -dx && c.dz === -dz);
      assert.deepEqual(
        [end, w, height, bays, tile.base + sill],
        [opposite.end, opposite.w, opposite.height, opposite.bays, neighbor.base + opposite.sill],
      );
      arches += bays;
    }
    connected(tile);
    count++;
    courts += tile.courts.length;
  }
console.log({ count, courts, arches });
