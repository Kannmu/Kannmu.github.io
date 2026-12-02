import { WIDTH } from './grid.js';
import { POSITION_SCALE } from './kit-mesh.js';

// Four broad render cells balance culling against WebGL draw overhead. Reorder
// only triangles; all sections reference the same packed vertex and index VBOs.
const STRIDE = 8; // index offset, index count, min XYZ, max XYZ
const BATCH = 8_192;

export function* partitionGradeMesh(mesh) {
  const { position: p, index } = mesh;
  // Position, normal, AO, packed light and material all share the same vertex
  // IDs. We permute only triangle indices; instance batches retain ownership.
  const scale = p instanceof Int16Array ? POSITION_SCALE : 1;
  const split = WIDTH * scale / 2;
  if (index.length < 72_000) return mesh;
  const quadrants = new Uint8Array(index.length / 3), sizes = new Uint32Array(4);
  for (let i = 0, t = 0; i < index.length; i += 3, t++) {
    const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
    const q = Number(p[a] + p[b] + p[c] >= 3 * split) |
      (Number(p[a + 2] + p[b + 2] + p[c + 2] >= 3 * split) << 1);
    quadrants[t] = q;
    sizes[q] += 3;
    if ((t & (BATCH - 1)) === BATCH - 1) yield;
  }
  if (sizes.filter(Boolean).length < 2) return mesh;
  const sections = new Float32Array(STRIDE * sizes.filter(Boolean).length);
  const offsets = new Uint8Array(4), cursor = new Uint32Array(4);
  let offset = 0, s = 0;
  for (let q = 0; q < sizes.length; q++) {
    if (!sizes[q]) continue;
    offsets[q] = s;
    cursor[q] = offset;
    sections.set([offset, sizes[q], Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], s);
    s += STRIDE;
    offset += sizes[q];
  }
  const ordered = new index.constructor(index.length);
  for (let i = 0, t = 0; i < index.length; i += 3, t++) {
    const q = quadrants[t], o = offsets[q];
    for (let j = 0; j < 3; j++) {
      const id = index[i + j], a = id * 3;
      ordered[cursor[q]++] = id;
      for (let d = 0; d < 3; d++) {
        const v = p[a + d];
        if (v < sections[o + d + 2]) sections[o + d + 2] = v;
        if (v > sections[o + d + 5]) sections[o + d + 5] = v;
      }
    }
    if ((t & (BATCH - 1)) === BATCH - 1) yield;
  }
  for (let i = 0; i < sections.length; i += STRIDE) for (let d = 2; d < STRIDE; d++) sections[i + d] /= scale;
  mesh.index = ordered;
  mesh.sections = sections;
  return mesh;
}
