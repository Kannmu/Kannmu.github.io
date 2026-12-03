export function signedBox(x, y, z, hx, hy, hz) {
  const a = Math.abs(x) - hx, b = Math.abs(y) - hy, c = Math.abs(z) - hz;
  const farthest = Math.max(a, b, c);
  if (farthest <= 0) return farthest;
  const dx = Math.max(a, 0), dy = Math.max(b, 0), dz = Math.max(c, 0);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

// The exact primitive used to bake module shapes is also evaluated directly
// by camera collision. A lighting texel is too coarse to certify a doorway.
export function boxField(point, bounds) {
  const center = [0, 1, 2].map(k => (bounds[k] + bounds[k + 3]) * .5);
  const half = center.map((v, k) => v - bounds[k]);
  const delta = center.map((v, k) => point[k] - v);
  const distance = signedBox(...delta, ...half);
  if (distance > 1e-10) {
    return { distance, normal: delta.map((v, k) => Math.sign(v) * Math.max(Math.abs(v) - half[k], 0) / distance) };
  }
  let axis = 0;
  for (let k = 1; k < 3; k++) if (Math.abs(delta[k]) - half[k] > Math.abs(delta[axis]) - half[axis]) axis = k;
  const normal = [0, 0, 0];
  normal[axis] = delta[axis] < 0 ? -1 : 1;
  return { distance, normal };
}
