import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { drawingNames, directoryIllustration, registry } from '../../../src/lib/catalog-art/index.mjs';

const root = new URL('../../../', import.meta.url);
const readJson = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const readYaml = path => parse(readFileSync(new URL(path, root), 'utf8'));
const catalogs = {
  tools: readJson('src/data/site/tools.json'),
  games: readYaml('src/data/site/games.yml'),
  gyms: readYaml('src/data/site/gyms.yml'),
};
// The YAML parser also rejects duplicate keys that a JSON import would silently replace.
readYaml('src/data/site/directory_illustrations.json');
const assets = new URL('src/assets/catalog/', root);
assert(!existsSync(new URL('public/img/catalog/', root)), 'Keep all catalog art in the fingerprinted preview collection');
assert.deepEqual(new Set(Object.keys(registry)), new Set([...Object.keys(catalogs), 'articles']), 'Unknown directory');
const ids = Object.create(null);
const used = new Set(), previews = new Set(), drawings = new Set();
let count = 0;
for (const section of ['tools', 'games', 'gyms', 'articles']) {
  const entries = section === 'articles'
    ? readdirSync(new URL('src/content/articles/zh/', root)).filter(name => /\.mdx?$/.test(name))
        .map(name => ({ id: name.replace(/\.mdx?$/, '').toLowerCase() }))
    : catalogs[section][section];
  assert(Array.isArray(entries), `${section}: expected catalogue entries`);
  ids[section] = new Set(entries.map(item => item.id));
  assert.deepEqual(new Set(Object.keys(registry[section] ?? {})), ids[section],
    `${section}: every directory item must have exactly one visual; see scripts/site/catalog/README.md`);
  const seen = section === 'articles' ? new Set() : used;
  for (const { id } of entries) {
    const { motif, markup, preview } = directoryIllustration(section, id);
    const key = `${section}/${id}`;
    assert(!seen.has(motif), `${key}: visually distinct entries must not share a drawing`);
    seen.add(motif);
    count++;
    if (preview) {
      assert(!markup && !previews.has(preview), `${key}: provide one distinct preview`);
      previews.add(preview);
      const bytes = readFileSync(new URL(preview, assets));
      assert(bytes.length <= 40 * 1024, `${key}: preview exceeds 40 KiB`);
      // Extended WebP: the plate has transparent margins and no animation.
      assert.equal(bytes.toString('ascii', 8, 16), 'WEBPVP8X', key);
      assert.equal(bytes[20] & 0x12, 0x10, `${key}: static alpha required`);
      assert.equal(bytes.readUIntLE(24, 3) + 1, 400, key);
      assert.equal(bytes.readUIntLE(27, 3) + 1, 240, key);
      continue;
    }
    drawings.add(motif);
    assert(markup && !/<\/?(?:text|image|foreignObject|script|style)\b/i.test(markup),
      `${key}: illustration must be a local, text-free SVG fragment`);
    assert(!/\b(?:href|src)\s*=|url\s*\(|NaN|Infinity|undefined/i.test(markup), `${key}: invalid SVG value or asset`);
    const accents = markup.match(/class="catalog-illustration__accent(?:-stroke)?"/g) ?? [];
    assert(accents.length >= 1 && accents.length <= 2, `${key}: reserve accent ink for one focal region`);
  }
}
assert.deepEqual(drawings, new Set(drawingNames), 'No unused drawings');
assert.deepEqual(previews, new Set(readdirSync(assets)), 'No unused preview assets');
for (const id of ids.games) assert(!ids.tools.has(id), `Game ${id} must not also be registered as a Tool`);
for (const game of catalogs.games.games) assert(!Object.hasOwn(game, 'tool_id'), `Game ${game.id} must own a game_id, never a Tool identity`);
console.log(`Validated ${count} directory cards (${previews.size} local previews, ${drawings.size} distinct SVG drawings); Tool and Game IDs are disjoint.`);
