import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';

const read = path => readFileSync(path, 'utf8');
const html = path => read(`dist${path}index.html`);
const base = '/games/paint-moon/';
const catalog = JSON.parse(read('dist/games/catalog.json')).games.find(game => game.id === 'paint-moon');
const versions = parse(read('src/data/site.yml')).asset_versions;
const article = lang => read(`src/content/articles/${lang}/paint-moon.md`);

test('paint-moon: canonical routes, cards, project notes, guides and articles point back in both locales', () => {
  assert.equal(catalog.group, 'incremental');
  assert.equal(catalog.subgroup, 'idle');
  assert.ok(!existsSync(`dist${base}README.md`));
  for (const lang of ['en', 'zh']) {
    const zh = lang === 'zh';
    const game = base + (zh ? 'zh/' : '');
    const directory = zh ? '/zh/games/' : '/games/';
    const [, metadata, body] = article(lang).split(/^---\r?$/m);
    const { project_page, permalink, translation_key } = parse(metadata);
    assert.equal(project_page, game);
    assert.equal(translation_key, 'paint-moon');
    assert.doesNotMatch(body, /[\u2013\u2014]|--|[ \t]-[ \t]/u);
    assert.ok(html(directory).includes(`href="${game}"`));
    assert.ok(html(game).includes(`href="${directory}"`));
    assert.ok(html(game).includes(`href="/games/incremental/${zh ? 'zh/' : ''}"`));
    assert.ok(html(game).includes(`href="${game}guide/"`));
    assert.ok(html(game + 'guide/').includes(`href="${game}"`));
    assert.ok(html(game).includes(`href="${permalink}" data-companion-article`));
    assert.ok(html(permalink).includes(`href="${game}" data-companion-project`));
    assert.ok(read('dist/sitemap.xml').includes(`${permalink}</loc>`));
    assert.ok(html(game).includes(`${base}app.mjs?v=${versions.paint_moon_runtime}`));
    assert.ok(html(game).includes(`/games/shared/incremental/ui.css?v=${versions.incremental_ui_css}`));
  }
});
