import { SIZE, FACE, OPPOSITE, cellIndex, tileId, tileTurn, rotateMask } from './world-native-grid.js';
import { FACE_SEALS } from './kit-seals.js';

// A certified face is completely closed across all three LODs. The traversal
// treats partial openings as connected so it cannot cull a narrow sight line.
const facesFor = (id, turn) => (FACE_SEALS[id] & 48) | rotateMask(FACE_SEALS[id] & 15, turn);
const pairBits = Uint16Array.from({ length: 64 }, (_, faces) => {
  let bits = 0, index = 0;
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++, index++) {
    if ((faces & (1 << a)) && (faces & (1 << b))) bits |= 1 << index;
  }
  return bits;
});
const volume = SIZE ** 3;
const faces = new Uint8Array(volume), neighbors = new Int16Array(volume * 6).fill(-1);
for (let y = 0; y < SIZE; y++) for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) {
  const i = cellIndex(x, y, z);
  for (let d = 0; d < 6; d++) {
    const [dx, dy, dz] = FACE[d], a = x + dx, b = y + dy, c = z + dz;
    if (a < 0 || a >= SIZE || b < 0 || b >= SIZE || c < 0 || c >= SIZE) faces[i] |= 1 << d;
    else neighbors[i * 6 + d] = cellIndex(a, b, c);
  }
}
const queue = new Uint16Array(volume), occupied = new Uint16Array(volume), visited = new Uint8Array(volume), sealed = new Uint8Array(volume);
export function summarizeDistrict(tiles) {
  const portalCells = new Uint8Array(volume), bounds = Uint8Array.of(SIZE, SIZE, SIZE, 0, 0, 0);
  let count = 0, connectivity = 0;
  visited.fill(0);sealed.fill(0);
  for (let i = 0; i < volume; i++) if (tiles[i]) {
    occupied[count++] = i;
    const x = i & 7, y = i >> 6, z = (i >> 3) & 7;
    bounds[0] = Math.min(bounds[0], x); bounds[3] = Math.max(bounds[3], x + 1);
    bounds[1] = Math.min(bounds[1], y); bounds[4] = Math.max(bounds[4], y + 1);
    bounds[2] = Math.min(bounds[2], z); bounds[5] = Math.max(bounds[5], z + 1);
    sealed[i] = facesFor(tileId(tiles[i]),tileTurn(tiles[i]));
    visited[i] = Number(sealed[i]===63);
  }
  if (!count) bounds.fill(0);
  for (let root = 0; root < volume; root++) if (!visited[root]) {
    let tail = 1, exits = 0;
    queue[0] = root; visited[root] = 1;
    for (let head = 0; head < tail; head++) {
      const i = queue[head]; exits |= faces[i] & ~sealed[i];
      for (let d = 0; d < 6; d++) {
        const j = neighbors[i * 6 + d];
        if (j >= 0 && !visited[j] && !(sealed[i] & 1<<d) && !(sealed[j] & 1<<OPPOSITE[d])) { visited[j] = 1; queue[tail++] = j; }
      }
    }
    for (let n = 0; n < tail; n++) portalCells[queue[n]] = exits;
    connectivity |= pairBits[exits];
  }
  return { indices: occupied.slice(0, count), bounds, portalCells, connectivity };
}
