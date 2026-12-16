import { mixUint32 } from '../shared/world-hash.mjs';

// The renderer still consumes exact stone primitives. This layer describes the
// air between them, so generation, streaming, lighting and acoustics share one
// topological source of truth. Coordinates are deliberately hierarchical and
// deterministic. A portal is owned by its lower lexicographic cell, which makes
// adjacent streaming windows agree on their boundary.
const CELL = 70;
const LEVEL = 5.1;
const hash = (x, y, z, salt) => {
  let h = mixUint32((x * 0x9e3779b1) ^ (y * 0x85ebca6b) ^ (z * 0xc2b2ae35) ^ salt);
  h = mixUint32(h ^ (h >>> 16));
  return h / 0x100000000;
};
const id = (x, y, z) => `${x}:${y}:${z}`;

function shape(x, y, z) {
  const a = hash(x, y, z, 17), b = hash(x, y, z, 31);
  return {
    id: id(x, y, z),
    x,
    y,
    z,
    center: [x * CELL, y * LEVEL, z * CELL],
    size: [18 + 18 * a, 12 + 24 * b, 22 + 26 * hash(x, y, z, 43)],
    height: 7.2 + 10.5 * hash(x, y, z, 53),
    daylight: 0.08 + 0.84 * hash(x, y, z, 67),
    water: hash(x, y, z, 79) > 0.7,
  };
}

function portal(from, to, kind, salt) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    dz = to.z - from.z;
  const t = hash(Math.min(from.x, to.x), Math.min(from.y, to.y), Math.min(from.z, to.z), salt);
  return {
    id: `${from.id}>${to.id}`,
    from: from.id,
    to: to.id,
    axis: Math.abs(dy) > Math.abs(dx) + Math.abs(dz) ? 'vertical' : Math.abs(dx) > Math.abs(dz) ? 'x' : 'z',
    kind,
    width: kind === 'stair' ? 2.8 + 2.2 * t : 3.2 + 5.8 * t,
    height: kind === 'stair' ? 2.4 + 1.4 * t : 3.4 + 4.5 * t,
    rise: dy * LEVEL,
    bend: (t - 0.5) * 0.7,
  };
}

export function createPortalGraph(centerX, centerZ, radius = 2) {
  const cx = Math.round(centerX / CELL), cz = Math.round(centerZ / CELL);
  const nodes = [], byId = new Map(), portals = [];
  for (let z = cz - radius; z <= cz + radius; z++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      const floors = 1 + (hash(x, 0, z, 101) > 0.57 ? 1 : 0) + (hash(x, 0, z, 103) > 0.91 ? 1 : 0);
      for (let y = -1; y < floors; y++) {
        const node = shape(x, y, z);
        nodes.push(node);
        byId.set(node.id, node);
      }
    }
  }
  const add = (a, b, kind, salt) => {
    if (!a || !b) return;
    portals.push(portal(a, b, kind, salt));
  };
  for (const node of nodes) {
    const east = byId.get(id(node.x + 1, node.y, node.z));
    const north = byId.get(id(node.x, node.y, node.z + 1));
    const above = byId.get(id(node.x, node.y + 1, node.z));
    if (east && hash(node.x, node.y, node.z, 113) > 0.12) add(node, east, 'arch', 127);
    if (north && hash(node.x, node.y, node.z, 131) > 0.17) add(node, north, 'arch', 149);
    if (above) add(node, above, 'stair', 157);
  }
  // A small number of long diagonals create three-dimensional loops and keep
  // the graph from collapsing into a regular room lattice.
  for (const node of nodes) {
    const diagonal = byId.get(id(node.x + 1, node.y + 1, node.z + (node.x & 1 ? 1 : -1)));
    if (diagonal && hash(node.x, node.y, node.z, 163) > 0.82) add(node, diagonal, 'bridge', 179);
  }
  return { center: [cx, cz], radius, cellSize: CELL, levelHeight: LEVEL, nodes, portals };
}

export function validatePortalGraph(graph) {
  const ids = new Set(graph.nodes.map((node) => node.id));
  const degree = new Map(graph.nodes.map((node) => [node.id, 0]));
  for (const edge of graph.portals) {
    if (!ids.has(edge.from) || !ids.has(edge.to) || edge.width <= 0 || edge.height <= 0) return false;
    degree.set(edge.from, degree.get(edge.from) + 1);
    degree.set(edge.to, degree.get(edge.to) + 1);
  }
  return graph.nodes.every((node) => degree.get(node.id) >= 1);
}

export function graphLighting(graph) {
  const values = new Map(graph.nodes.map((node) => [node.id, node.daylight]));
  for (let pass = 0; pass < 3; pass++) {
    const next = new Map(values);
    for (const node of graph.nodes) {
      let sum = values.get(node.id), count = 1;
      for (const edge of graph.portals) {
        const other = edge.from === node.id ? edge.to : edge.to === node.id ? edge.from : null;
        if (!other) continue;
        sum += values.get(other) * (edge.kind === 'stair' ? 0.12 : 0.2);
        count += edge.kind === 'stair' ? 0.12 : 0.2;
      }
      next.set(node.id, Math.min(1, sum / count));
    }
    values.clear();
    for (const [key, value] of next) values.set(key, value);
  }
  return values;
}
