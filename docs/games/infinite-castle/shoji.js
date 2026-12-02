export const SHOJI = 2;
export const LEAF = { half: 0.47, height: 2.21, thick: 0.055, travel: 1.05 };

export function leafOffset(dir, open) {
  const slide = LEAF.travel * open;
  return [
    [slide, 0],
    [0, slide],
    [-slide, 0],
    [0, -slide],
  ][dir & 3];
}

export function leafBox(x, y, z, dir, open = 0) {
  const [dx, dz] = leafOffset(dir, open);
  const w = dir & 1 ? LEAF.thick : LEAF.half,
    d = dir & 1 ? LEAF.half : LEAF.thick;
  return [x + dx - w, y, z + dz - d, x + dx + w, y + LEAF.height, z + dz + d];
}
