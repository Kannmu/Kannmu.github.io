// Import maps do not extend into module workers. Forward the host fingerprint.
const version = new URL(import.meta.url).search;
const modules = Promise.all(
  ['../shared/world-hash.mjs', './world.mjs', './stone.mjs', './light.mjs'].map((path) => import(path + version)),
);
self.onmessage = async ({ data: [i, j] }) => {
  try {
    const [{ mixUint32 }, { build }, { masonry }, { lattice }] = await modules;
    const stone = masonry(lattice());
    const tile = build(i, j, stone, mixUint32);
    const { verts, idx, visible } = stone.mesh();
    self.postMessage({ ...tile, verts, idx, visible }, [verts.buffer, idx.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
