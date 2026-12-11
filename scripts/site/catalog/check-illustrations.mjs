import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { catalogMotifs, directoryIllustration, directoryIllustrationRegistry } from '../../../src/lib/directory-illustrations.mjs';

const root = new URL('../../../', import.meta.url);
const readJson = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const readYaml = path => parse(readFileSync(new URL(path, root), 'utf8'));
const catalogs = {
  tools: readJson('src/data/site/tools.json'),
  games: readYaml('src/data/site/games.yml'),
  gyms: readYaml('src/data/site/gyms.yml'),
};
const motifSet = new Set(catalogMotifs);
const registry = directoryIllustrationRegistry();
const ids = Object.create(null);
let count = 0;
for (const section of ['tools', 'games', 'gyms']) {
  const entries = catalogs[section][section];
  assert(Array.isArray(entries), `${section}: expected catalogue entries`);
  const listed = new Set(entries.map(item => item.id));
  assert.deepEqual(new Set(Object.keys(registry[section] ?? {})), listed,
    `${section}: every directory item must have exactly one vector motif`);
  ids[section] = listed;
  for (const item of entries) {
    const { motif, markup } = directoryIllustration(section, item.id);
    assert(motifSet.has(motif), `${section}/${item.id}: unknown motif ${motif}`);
    assert(markup && !/<\/?(?:text|image|foreignObject|script|style)\b/i.test(markup),
      `${section}/${item.id}: illustration must be a local, text-free SVG fragment`);
    assert(!/\b(?:href|src)\s*=|url\s*\(/i.test(markup),
      `${section}/${item.id}: illustrations cannot reference external assets`);
    count++;
  }
}
for (const id of ids.games) assert(!ids.tools.has(id), `Game ${id} must not also be registered as a Tool`);
for (const game of catalogs.games.games) assert(!Object.hasOwn(game, 'tool_id'), `Game ${game.id} must own a game_id, never a Tool identity`);
console.log(`Validated ${count} shared SVG directory motifs; Tool and Game IDs are disjoint.`);
