// Two transferable arrays. Each node stores lo.xyz, hi.xyz, split axis and
// two child offsets. A negative axis denotes a half-open range of faces.
// Faces store one vertex and the two edges used for ray intersection.
export function rayIndex(triangles) {
  if (triangles.length % 9) throw RangeError('Expected xyz triples per triangle');
  const faces = new Float64Array(triangles.length),
    nodes = [];
  const indices = Array.from({ length: triangles.length / 9 }, (_, i) => i * 9);
  const center = (i, k) => triangles[i + k] + triangles[i + k + 3] + triangles[i + k + 6];
  let write = 0;
  function split(list, depth) {
    const node = nodes.length;
    nodes.push(Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity, -1, write, 0);
    // Split on centroid spread, not box size: a single long floor slab
    // must not force thousands of nearby triangles into a common leaf.
    let axis = 0,
      width = 0,
      mid = 0;
    for (let k = 0; k < 3; k++) {
      let l = Infinity,
        h = -Infinity;
      for (const i of list) {
        const x = triangles[i + k],
          y = triangles[i + k + 3],
          z = triangles[i + k + 6];
        nodes[node + k] = Math.min(nodes[node + k], x, y, z);
        nodes[node + 3 + k] = Math.max(nodes[node + 3 + k], x, y, z);
        l = Math.min(l, x + y + z);
        h = Math.max(h, x + y + z);
      }
      if (h - l > width) {
        width = h - l;
        axis = k;
        mid = (l + h) * 0.5;
      }
    }
    if (list.length > 8 && depth < 40 && width > 0) {
      const a = [],
        b = [];
      for (const i of list) (center(i, axis) < mid ? a : b).push(i);
      if (a.length && b.length) {
        nodes[node + 6] = axis;
        nodes[node + 7] = split(a, depth + 1);
        nodes[node + 8] = split(b, depth + 1);
        return node;
      }
    }
    for (const i of list) {
      for (let k = 0; k < 3; k++) {
        faces[write + k] = triangles[i + k];
        faces[write + 3 + k] = triangles[i + k + 3] - triangles[i + k];
        faces[write + 6 + k] = triangles[i + k + 6] - triangles[i + k];
      }
      write += 9;
    }
    nodes[node + 8] = write;
    return node;
  }
  split(indices, 0);
  return { nodes: Float64Array.from(nodes), faces };
}

// For a unit direction the parameter is a distance in the input units.
export function firstHit(index, origin, direction, limit = Infinity, near = 1e-5) {
  const [dx, dy, dz] = direction;
  const { nodes, faces: t } = index;
  let face = -1;
  function visit(node) {
    let start = near,
      end = limit;
    for (let i = 0; i < 3; i++) {
      const a = nodes[node + i] - origin[i],
        b = nodes[node + 3 + i] - origin[i],
        v = direction[i];
      if (v === 0) {
        if (a > 0 || b < 0) return;
        continue;
      }
      start = Math.max(start, (v > 0 ? a : b) / v);
      end = Math.min(end, (v > 0 ? b : a) / v);
      if (start > end) return;
    }
    const k = nodes[node + 6],
      left = nodes[node + 7],
      right = nodes[node + 8];
    if (k >= 0) {
      const positive = direction[k] > 0;
      visit(positive ? left : right);
      visit(positive ? right : left);
      return;
    }
    for (let i = left; i < right; i += 9) {
      const px = dy * t[i + 8] - dz * t[i + 7],
        py = dz * t[i + 6] - dx * t[i + 8],
        pz = dx * t[i + 7] - dy * t[i + 6];
      const det = t[i + 3] * px + t[i + 4] * py + t[i + 5] * pz;
      if (Math.abs(det) < 1e-12) continue;
      const x = origin[0] - t[i],
        y = origin[1] - t[i + 1],
        z = origin[2] - t[i + 2];
      const u = (x * px + y * py + z * pz) / det;
      if (u < -1e-9 || u > 1.000000001) continue;
      const qx = y * t[i + 5] - z * t[i + 4],
        qy = z * t[i + 3] - x * t[i + 5],
        qz = x * t[i + 4] - y * t[i + 3];
      const v = (dx * qx + dy * qy + dz * qz) / det;
      if (v < -1e-9 || u + v > 1.000000001) continue;
      const distance = (t[i + 6] * qx + t[i + 7] * qy + t[i + 8] * qz) / det;
      if (distance > near && distance < limit) {
        limit = distance;
        face = i;
      }
    }
  }
  visit(0);
  if (face < 0) return null;
  const [a, b, c, x, y, z] = t.subarray(face + 3, face + 9);
  const n = [b * z - c * y, c * x - a * z, a * y - b * x];
  const len = Math.hypot(...n) * (n[0] * dx + n[1] * dy + n[2] * dz > 0 ? -1 : 1);
  return { distance: limit, normal: n.map((v) => v / len) };
}
