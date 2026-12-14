// Import maps do not extend into module workers. Forward the host fingerprint.
const version = new URL(import.meta.url).search;
const modules = Promise.all(
  ['../shared/world-hash.mjs', './world.mjs', './stone.mjs', './light.mjs', '../shared/ray-index.mjs'].map(
    (path) => import(path + version),
  ),
);
self.onmessage = async ({ data: [i, j] }) => {
  try {
    const [{ mixUint32 }, { build, elevation }, { masonry }, { lattice }, { rayIndex }] = await modules;
    const grid = lattice(elevation(i, j));
    const stone = masonry(grid);
    const tile = build(i, j, stone, mixUint32);
    for (const { dx, dz } of tile.cuts) {
      const dy = elevation(i + dx, j + dz) - tile.base;
      const border = masonry({
        occluder(...quad) {
          // Include potential blockers across a boundary in the solar projection.
          if (quad.some(([x, y, z]) => 64 + dx * x + dz * z < 32 + 0.4 * (y + dy + 4)))
            stone.caps.push(quad.map(([x, y, z]) => [x + 64 * dx, y + dy, z + 64 * dz]));
        },
        fill(x, X, y, Y, z, Z, v) {
          grid.fill(x + dx * 64, X + dx * 64, y + dy, Y + dy, z + dz * 64, Z + dz * 64, v);
        },
      });
      build(i + dx, j + dz, border, mixUint32);
    }
    tile.boundary = rayIndex(stone.boundaries());
    const { verts, idx, visible } = stone.mesh();
    self.postMessage({ ...tile, verts, idx, visible }, [
      verts.buffer,
      idx.buffer,
      tile.boundary.nodes.buffer,
      tile.boundary.faces.buffer,
    ]);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
