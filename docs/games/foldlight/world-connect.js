import { VOLUME, adjacent, bit, coordinates, oppositeFace } from './world-grid.js';

export const WALK = 1 << 6;

export function circulation(root) {
  if (root < 0) return undefined;
  const possible = new Uint8Array(VOLUME), linked = new Uint8Array(VOLUME), required = new Uint8Array(VOLUME);
  const depth = new Int16Array(VOLUME), low = new Int16Array(VOLUME), end = new Int16Array(VOLUME);
  const pressure = new Uint16Array(VOLUME), parent = new Int16Array(VOLUME), order = new Int16Array(VOLUME);
  const pass = state => Boolean(state.flags & WALK), remaining = state => !pass(state);
  let initialized = false, previousIssue = null;

  return wave => {
    let changed = !initialized;
    for (const i of wave.changed) {
      const p = wave.possible(i), r = Number(Boolean(wave.certain(i) & WALK));
      if (possible[i] !== p || required[i] !== r) changed = true;
      possible[i] = p; required[i] = r;
    }
    // Rewinding an appearance-only choice can leave the optimistic graph
    // unchanged. A known impossible graph must still report its conflict.
    if (!changed) return previousIssue;
    initialized = true;
    previousIssue = null;
    linked.fill(0);
    for (let i = 0; i < VOLUME; i++) {
      const p = possible[i];
      if (!(p & WALK)) continue;
      for (let d = 0; d < 6; d++) {
        if (!(p & bit(d))) continue;
        const j = adjacent(i, d);
        if (j >= 0 && possible[j] & bit(oppositeFace[d])) linked[i] |= bit(d);
      }
    }

    depth.fill(-1);
    let clock = 0;
    function visit(i, previous) {
      const first = clock++;
      order[first] = i;
      parent[i] = previous;
      depth[i] = low[i] = first;
      let count = required[i];
      for (let d = 0; d < 6; d++) {
        if (!(linked[i] & bit(d))) continue;
        const j = adjacent(i, d);
        if (depth[j] < 0) { count += visit(j, i); low[i] = Math.min(low[i], low[j]); }
        else if (j !== previous) low[i] = Math.min(low[i], depth[j]);
      }
      pressure[i] = count;
      end[i] = clock;
      return count;
    }
    visit(root, -1);
    for (let i = 0; i < VOLUME; i++) {
      if (depth[i] >= 0 || !(possible[i] & WALK)) continue;
      if (required[i]) return previousIssue = { type: 'disconnected-circulation', cell: i };
      wave.restrict(i, remaining);
    }
    // Tarjan cut vertices: a required subtree must have a port facing at least
    // one of its members, and the same state must also lead back to the root.
    for (let n = 0; n < clock; n++) {
      const i = order[n], masks = [];
      if (wave.count(i) <= 1) continue;
      let rootSide = linked[i];
      for (let d = 0; d < 6; d++) {
        if (!(linked[i] & bit(d))) continue;
        const j = adjacent(i, d);
        if (parent[j] !== i || low[j] < depth[i]) continue;
        let branch = 0;
        for (let k = 0; k < 6; k++) {
          if (!(linked[i] & bit(k))) continue;
          const to = depth[adjacent(i, k)];
          if (to >= depth[j] && to < end[j]) branch |= bit(k);
        }
        rootSide &= ~branch;
        if (pressure[j]) masks.push(branch);
      }
      if (!masks.length) continue;
      if (i !== root) masks.push(rootSide);
      wave.restrict(i, state => pass(state) && masks.every(mask => state.flags & mask));
    }
    return null;
  };
}

export function auditCirculation(modules, root) {
  if (root < 0) return null;
  const seen = new Uint8Array(VOLUME), pending = [root];
  seen[root] = 1;
  for (let at = 0; at < pending.length; at++) {
    const i = pending[at];
    for (let d = 0; d < 6; d++) {
      if (!(modules[i].flags & bit(d))) continue;
      const j = adjacent(i, d);
      if (j >= 0 && !seen[j] && modules[j].flags & bit(oppositeFace[d])) { seen[j] = 1; pending.push(j); }
    }
  }
  const cell = modules.findIndex((state, i) => state.flags & WALK && !seen[i]);
  return cell < 0 ? null : { type: 'disconnected-circulation', cell: coordinates[cell] };
}
