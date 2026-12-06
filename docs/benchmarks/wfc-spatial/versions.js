// Load only the named, published ruleset. In particular, old traces never
// get normalized or scored using the current defaults.
const versions = {
  '1.0': [() => import('./v1/contract.js'), () => import('./v1/episode.js'),
    () => import('./v1/world.js'), () => import('./v1/render.js'), './spec/schema.json'],
  '2.0': [() => import('./v2/contract.js'), () => import('./v2/episode.js'),
    () => import('./v2/world.js'), () => import('./v2/render.js'), './spec/schema-v2.json']
};
const loaded = new Map();

export function loadVersion(version) {
  if (!Object.hasOwn(versions, version)) throw new TypeError('Unsupported WFC-Spatial version.');
  if (!loaded.has(version)) {
    const [contract, episode, world, render, schema] = versions[version];
    const spec = fetch(new URL(schema, import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Could not load the benchmark contract.');
      return response.json();
    });
    loaded.set(version, Promise.all([contract(), episode(), world(), render(), spec])
      .then(([rules, simulation, layout, graphics, description]) => ({
        ...rules, ...simulation, ...layout, ...graphics, defs: description.$defs
      })).catch(error => { loaded.delete(version); throw error; }));
  }
  return loaded.get(version);
}
