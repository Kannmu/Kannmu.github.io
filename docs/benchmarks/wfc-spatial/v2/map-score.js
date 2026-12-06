import {PITCH, LEVEL} from './world.js';

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const exactAt = a => a.join(',');
const gridKey = a => `${Math.round(a[0] / PITCH)},${Math.round(a[1] / LEVEL)},${Math.round(a[2] / PITCH)}`;
const edgeKey = (a, b) => a < b ? `${a}|${b}` : `${b}|${a}`;
const attributesMatch = (a, b) => a.type === b.type && a.landmark === b.landmark;
const f1 = (matched, predicted, expected) => predicted + expected ? 2 * matched / (predicted + expected) : 1;

// Each room center occupies a unique grid slot. Nearby predictions can receive
// credit with a measured position error; identical-looking rooms are still
// separate slots. Repeated predictions never earn duplicate credit.
export function graphScore(expected, answer, tolerance = .6) {
  if (!answer) return {nodeF1: 0, edgeF1: 0, coordMae: null, exact: false};
  const real = new Map(expected.nodes.map(node => [gridKey(node.at), node]));
  function locate(at) {
    const key = gridKey(at), room = real.get(key);
    return room && distance(at, room.at) <= tolerance ? key : null;
  }
  const found = new Set(), exactNodes = new Set();
  const used = new Set(), unmatched = [], pairs = [];
  answer.nodes.forEach((node, index) => {
    const key = locate(node.at), room = real.get(key);
    if (room && attributesMatch(node, room)) {
      found.add(key);
      if (distance(node.at, room.at) <= 1e-6) exactNodes.add(key);
    }
    if (room) pairs.push({key, node, index, error: distance(node.at, room.at)});
    else unmatched.push(node);
  });
  let errorSum = 0;
  for (const {key, node, error} of pairs.sort((a, b) => a.error - b.error || a.index - b.index)) {
    if (used.has(key)) unmatched.push(node);
    else { used.add(key); errorSum += error; }
  }
  // When a prediction is too far to count as a recognized room, it can still
  // report a position error if a labelled or same-kind unmatched room exists.
  for (const node of unmatched) {
    let nearestKey, nearest = Infinity;
    for (const [key, room] of real) {
      if (used.has(key) || !attributesMatch(node, room)) continue;
      const error = distance(node.at, room.at);
      if (error < nearest) { nearestKey = key; nearest = error; }
    }
    if (nearestKey !== undefined) { used.add(nearestKey); errorSum += nearest; }
  }
  const wantedEdges = new Set(expected.edges.map(([a, b]) => edgeKey(gridKey(a), gridKey(b))));
  const wantedExact = new Set(expected.edges.map(([a, b]) => edgeKey(exactAt(a), exactAt(b))));
  const foundEdges = new Set(), exactEdges = new Set();
  for (const [a, b] of answer.edges) {
    const p = locate(a), q = locate(b);
    if (p !== null && q !== null) {
      const key = edgeKey(p, q);
      if (wantedEdges.has(key)) foundEdges.add(key);
    }
    const exactKey = edgeKey(exactAt(a), exactAt(b));
    if (wantedExact.has(exactKey)) exactEdges.add(exactKey);
  }
  return {
    nodeF1: f1(found.size, answer.nodes.length, real.size),
    edgeF1: f1(foundEdges.size, answer.edges.length, wantedEdges.size),
    coordMae: used.size ? errorSum / used.size : null,
    exact: exactNodes.size === real.size && answer.nodes.length === real.size &&
      exactEdges.size === wantedExact.size && answer.edges.length === wantedExact.size
  };
}
