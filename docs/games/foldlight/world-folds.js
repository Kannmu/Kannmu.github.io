import { SIZE, K, adjacent, bit, coordinates, opposite } from './world-grid.js';

export const interior = i => i >= 0 && coordinates[i].x > 0 && coordinates[i].x < SIZE - 1 &&
  coordinates[i].z > 0 && coordinates[i].z < SIZE - 1;

// Two parallel flights describe a family of folds, not prebuilt rooms.
// Their upper path keeps the footprint below it free.
export function foldRoutes(cells, tile, random) {
  const reserved = new Set();
  const roots = new Set([...cells.keys()].filter(interior));
  const free = i => interior(i) && !cells.has(i) && !reserved.has(i);
  function choose(single = false, first) {
    const forms = [];
    for (const root of roots) for (let d = 0; d < 4; d++) {
      const step = adjacent(root, d);
      if (!free(step)) continue;
      const top = adjacent(step, d);
      if (!free(top)) continue;
      if (single) { forms.push({ root, d, step, path: [top] }); continue; }
      const side = (d + 1) & 3;
      const path = [top];
      let end = root, foot = step, plot = top;
      for (let width = 1; width <= 3; width++) {
        end = adjacent(end, side);
        foot = adjacent(foot, side);
        plot = adjacent(plot, side);
        if (!free(plot)) break;
        path.push(plot);
        if (free(foot) && roots.has(end)) forms.push({ root, d, step, path: path.slice(), side, end, foot });
      }
    }
    const different = first && forms.filter(form => (form.d & 1) !== (first.d & 1));
    const pool = different?.length ? different : forms;
    return pool[Math.floor(random() * pool.length)];
  }
  function install({ root, d, step, path, side, end, foot }, optional) {
    const up = i => adjacent(i, 4);
    const fold = i => Object.assign(tile(i), { optional, fold: true });
    const flight = (approach, tread, summit) => {
      tile(approach)[optional ? 'extra' : 'ports'] |= bit(d);
      Object.assign(fold(tread), { kind: K.stair, dir: d, ports: bit(opposite(d)) });
      Object.assign(fold(up(tread)), { kind: K.landing, dir: d, ports: bit(d) });
      fold(up(summit)).ports |= bit(opposite(d));
    };
    for (const i of path) reserved.add(i);
    flight(root, step, path[0]);
    if (end === undefined) return;
    flight(end, foot, path.at(-1));
    for (let j = 1; j < path.length; j++) {
      fold(up(path[j - 1])).ports |= bit(side);
      fold(up(path[j])).ports |= bit(opposite(side));
    }
  }
  const first = choose() ?? choose(true);
  if (first) {
    install(first, false);
    // Both flights and the upper path are a single WFC choice: each upper
    // port implies the next tile and a landing implies its stair underneath.
    const second = choose(false, first);
    if (second) install(second, true);
  }
  return reserved;
}

export function offerCrosslinks(roots, cells, random) {
  const candidates = [];
  for (const i of roots) for (const d of [1, 2]) {
    const a = cells.get(i), j = adjacent(i, d), b = cells.get(j);
    if (b && !b.fold && !(a.ports & bit(d))) candidates.push([i, j, d]);
  }
  for (let left = 5; candidates.length && left > 0;) {
    const n = Math.floor(random() * candidates.length);
    const [i, j, d] = candidates[n];
    candidates[n] = candidates.at(-1);
    candidates.pop();
    const a = cells.get(i), b = cells.get(j);
    // Keep the fold graph sparse; each crosslink claims one optional socket per endpoint.
    if (a.extra || b.extra) continue;
    a.extra |= bit(d);
    b.extra |= bit(opposite(d));
    left--;
  }
}
