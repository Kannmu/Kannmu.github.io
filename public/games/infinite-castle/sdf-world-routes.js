import { FACE, SIDE, isWalkPort, stateOf } from './sdf-lattice.js';

const SIDE2 = SIDE * SIDE, COUNT = SIDE2 * SIDE, stride = [1, SIDE, SIDE2];
export const cellCoordinates = i => [i % SIDE, Math.floor(i / SIDE) % SIDE, Math.floor(i / SIDE2)];
const allCoordinates = Array.from({ length: COUNT }, (_, i) => cellCoordinates(i));

// Read navigation from the collapsed graph. A structural bearing or an open
// well never links the two floors for walking; only its paired stair does.
export function walkComponents(chunk) {
  const ports = Array.from(chunk, word => stateOf(word).ports);
  const visited = new Uint8Array(ports.length), components = [];
  for (let i = 0; i < ports.length; i++) {
    if (visited[i] || !ports[i].some(isWalkPort)) continue;
    const cells = [i], levels = new Set(), exits = [];
    let stairs = 0, forks = 0;
    visited[i] = 1;
    for (let n = 0; n < cells.length; n++) {
      const j = cells[n], cell = allCoordinates[j];
      let degree = 0;
      levels.add(cell[1]);
      for (let f = 0; f < FACE.length; f++) {
        const label = ports[j][f];
        if (!isWalkPort(label, f)) continue;
        const axis = f >> 1, step = FACE[f][axis], next = cell[axis] + step;
        if (next < 0 || next >= SIDE) {
          exits.push([j, f, label]);
          degree++;
          continue;
        }
        const k = j + step * stride[axis];
        if (ports[k][f ^ 1] !== label) continue;
        degree++;
        if (f === 2) stairs++;
        if (!visited[k]) { visited[k] = 1; cells.push(k); }
      }
      if (degree > 2) forks++;
    }
    components.push({ cells, levels: levels.size, exits, stairs, forks });
  }
  return components;
}
