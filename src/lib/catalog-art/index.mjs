import registry from '../../data/site/directory_illustrations.json' with { type: 'json' };
import { functional } from './functional.mjs';
import { snapshots } from './snapshots.mjs';
import { symbols } from './symbols.mjs';

// One build-time resolver for both languages. Only trusted, authored fragments reach set:html.
const drawings = new Map();
for (const group of [functional, snapshots, symbols]) {
  for (const [name, markup] of Object.entries(group)) {
    if (drawings.has(name) || !/^[a-z0-9-]+$/.test(name)) throw new Error(`Invalid or duplicate catalog art: ${name}`);
    drawings.set(name, markup);
  }
}

export { registry };
export const drawingNames = [...drawings.keys()];
export function directoryIllustration(section, id) {
  const motif = registry[section]?.[id];
  if (typeof motif === 'string' && /^[a-z0-9-]+\.webp$/.test(motif)) return { motif, preview: motif };
  if (!drawings.has(motif)) throw new Error(`Missing ${section} directory illustration for ${id}`);
  return { motif, markup: drawings.get(motif) };
}
