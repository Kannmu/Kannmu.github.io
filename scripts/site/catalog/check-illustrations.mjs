import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { drawingNames, directoryIllustration, projectArtworkSource, registry } from '../../../src/lib/catalog-art/index.mjs';

const root = new URL('../../../', import.meta.url);
const readJson = path => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const readYaml = path => parse(readFileSync(new URL(path, root), 'utf8'));
const catalogs = {
  tools: readJson('src/data/site/tools.json'),
  games: readYaml('src/data/site/games.yml'),
  gyms: readYaml('src/data/site/gyms.yml'),
};
const routes = readJson('src/data/routes.json');
function readArticles(lang) {
  const folder = new URL(`src/content/articles/${lang}/`, root);
  return readdirSync(folder).filter(name => /\.mdx?$/.test(name)).map(name => {
    const markdown = readFileSync(new URL(name, folder), 'utf8');
    const frontmatter = /^---\r?\n([\s\S]+?)\r?\n---(?:\r?\n|$)/.exec(markdown);
    assert(frontmatter, `${lang}/${name}: missing frontmatter`);
    const data = parse(frontmatter[1]);
    if (data.project_page) {
      const [, section, project] = data.project_page.split('/');
      const idField = { tools: 'tool_id', games: 'game_id', gyms: 'gym_id' }[section];
      assert(idField && routes[data.project_page]?.[idField] === project,
        `${lang}/${name}: project_page must identify the canonical project route`);
    }
    return { ...data, id: name.replace(/\.mdx?$/, '').toLowerCase() };
  });
}
const originals = readArticles('zh');
const editions = readArticles('en').filter(article => article.original_post);
const englishByOriginal = new Map(editions.map(article => [article.original_post, article]));
assert.equal(englishByOriginal.size, editions.length, 'An archived original must not have competing English editions');
const projectKey = page => page?.replace(/\/zh\/$/, '/');
for (const article of originals) {
  const { id, permalink, project_page } = article;
  assert.equal(permalink.split('/').filter(Boolean).at(-1)?.toLowerCase(), id, `${permalink}: archive ID must match the source filename`);
  const english = englishByOriginal.get(permalink);
  if (english) {
    assert.equal(projectKey(english.project_page), projectKey(project_page), `${permalink}: companion project differs across languages`);
  }
}
// The YAML parser also rejects duplicate keys that a JSON import would silently replace.
readYaml('src/data/site/directory_illustrations.json');
const assets = new URL('src/assets/catalog/', root);
assert(!existsSync(new URL('public/img/catalog/', root)), 'Keep all catalog art in the fingerprinted preview collection');
assert.deepEqual(new Set(Object.keys(registry)), new Set([...Object.keys(catalogs), 'articles']), 'Unknown directory');
const ids = Object.create(null);
const used = new Set(), previews = new Set(), drawings = new Set();
let count = 0, shared = 0;
for (const section of ['tools', 'games', 'gyms', 'articles']) {
  const entries = section === 'articles' ? originals : catalogs[section][section];
  assert(Array.isArray(entries), `${section}: expected catalogue entries`);
  ids[section] = new Set(entries.map(item => item.id));
  assert.equal(ids[section].size, entries.length, `${section}: duplicate directory ID`);
  assert.deepEqual(new Set(Object.keys(registry[section] ?? {})),
    new Set(entries.filter(({ project_page }) => section !== 'articles' || !projectArtworkSource(project_page)).map(({ id }) => id)),
    `${section}: register artwork only when the entry cannot reuse its project cover; see scripts/site/catalog/README.md`);
  const seen = section === 'articles' ? new Set() : used;
  for (const { id, project_page } of entries) {
    const key = `${section}/${id}`;
    const illustration = directoryIllustration(section, id, project_page);
    count++;
    const project = section === 'articles' && projectArtworkSource(project_page);
    if (project) {
      assert.deepEqual(illustration, directoryIllustration(project.section, project.id), `${key}: use the project artwork unchanged`);
      shared++;
      continue;
    }
    const { motif, markup, preview } = illustration;
    assert(!seen.has(motif), `${key}: visually distinct entries must not share a drawing`);
    seen.add(motif);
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
console.log(`Validated ${count} directory cards (${shared} reuse a project cover, ${previews.size} local previews, ${drawings.size} distinct SVG drawings); Tool and Game IDs are disjoint.`);
