// Vertex pulling shares both the original indexed vertices and triangle lists
// across the entire resident city. Only the last page of a LOD needs padding.
export const SMALL = 16,
  LARGE = 64;

export function buffer(device, label, size, usage, data) {
  const b = device.createBuffer({
    label,
    size: Math.max(16, Math.ceil(size / 4) * 4),
    usage,
    mappedAtCreation: Boolean(data),
  });
  if (data) {
    new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    b.unmap();
  }
  return b;
}

export function makeAtlas(
  device,
  { vertices, indices, pages, lods, pageBounds, normalCones, occluderRanges, occluderPatches },
  modules
) {
  const costs = [],
    water = [];
  for (const { id, role } of modules) {
    const o = id * 12;
    costs[id] = [
      Math.max(lods[o + 2], lods[o + 6], lods[o + 10]),
      Math.max(lods[o + 1], lods[o + 5], lods[o + 9]),
    ];
    water[id] = role === 'water';
  }
  const upload = (label, a) => buffer(device, label, a.byteLength, GPUBufferUsage.STORAGE, a);
  const vtx = upload('Kit shared vertices', vertices);
  const idx = upload('Kit shared index atlas', indices);
  const page = upload('Kit meshlet descriptors', pages);
  const lod = upload('Kit LOD descriptors', lods);
  if (!pageBounds) {
    // Older baked archives omit bounds. Only this compatibility path reads positions.
    const xyz = new Float32Array(vertices.buffer, vertices.byteOffset, vertices.length);
    pageBounds = new Float32Array(pages.length * 4);
    for (let i = 0; i < pages.length / 2; i++) {
      const start = pages[i * 2],
        count = pages[i * 2 + 1],
        o = i * 8;
      pageBounds.set([Infinity, Infinity, Infinity, count / 3, -Infinity, -Infinity, -Infinity, 0], o);
      for (let j = start; j < start + count; j++) {
        const v = 4 * indices[j];
        for (let k = 0; k < 3; k++) {
          pageBounds[o + k] = Math.min(pageBounds[o + k], xyz[v + k]);
          pageBounds[o + k + 4] = Math.max(pageBounds[o + k + 4], xyz[v + k]);
        }
      }
    }
  }
  const bounds = upload('Conservative meshlet bounds', pageBounds);
  const cones = upload('Meshlet normal cones', normalCones ?? new Float32Array(pages.length * 2));
  const patchRanges = occluderRanges && upload('LOD occluder ranges', occluderRanges);
  const patches = occluderPatches && upload('Exact opaque occluder surfaces', occluderPatches);
  return {
    vtx,
    idx,
    page,
    lod,
    bounds,
    cones,
    patchRanges,
    patches,
    lodTable: lods,
    costs,
    water,
    destroy() {
      for (const b of [vtx, idx, page, lod, bounds, cones, patchRanges, patches]) b?.destroy();
    },
  };
}
