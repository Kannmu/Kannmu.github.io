export function pressure(sources, [x, y, z], energy = false) {
  let re = 0,
    im = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    ix = 0,
    iy = 0,
    iz = 0;
  for (let j = 0; j < sources.length; j++) {
    const a = sources[j],
      dx = x - a[0],
      dy = y - a[1],
      dz = z - a[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz),
      axial = dx * a[3] + dy * a[4] + dz * a[5];
    if (axial <= 0 || d < 2) continue;
    const factor = axial / d,
      amp = (a[8] * factor * factor * factor) / Math.max(d, 5),
      theta = d * a[6] + a[7];
    const r = amp * Math.cos(theta),
      i = amp * Math.sin(theta);
    re += r;
    im += i;
    if (energy) {
      rx += (r * dx) / d;
      ry += (r * dy) / d;
      rz += (r * dz) / d;
      ix += (i * dx) / d;
      iy += (i * dy) / d;
      iz += (i * dz) / d;
    }
  }
  return [re, im, re * re + im * im - 1.5 * (rx * rx + ry * ry + rz * rz + ix * ix + iy * iy + iz * iz)];
}
export function heat({ sources, energy, u, v, o, span }, W = 144, H = 100) {
  const data = [];
  let max = 0,
    low = Infinity,
    minIndex = 0;

  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = span * ((i + 0.5) / W - 0.5),
        y = (span * (H / 2 - j - 0.5)) / W;
      const p = o.map((q, k) => q + u[k] * x + v[k] * y);
      const [r, q, U] = pressure(sources, p, energy),
        m = energy ? U : Math.hypot(r, q);
      if (m < low) {
        low = m;
        minIndex = data.length;
      }
      max = Math.max(m, max);
      data.push([m, Math.atan2(q, r)]);
    }
  return { W, H, max, low, minIndex, data, energy };
}

// A standalone module: worker imports are not subject to the document import map.
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => self.postMessage(heat(data));
}
