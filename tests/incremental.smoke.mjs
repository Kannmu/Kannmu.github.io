import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'parse5';

const read = (path, root = '../dist/') => readFileSync(new URL(root + path, import.meta.url), 'utf8');
const launchIds = ['ladder-moon', 'desert-forest', 'paint-moon'];
const origin = 'https://kannmu.com';
const en = '/games/';
const zh = '/zh/games/';
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
const tree = node => [node, ...(node.childNodes ?? []).flatMap(tree)];
const text = node => tree(node).filter(n => n.nodeName === '#text').map(n => n.value).join('');
const page = path => tree(parse(read(`${path.slice(1)}index.html`)));

test('All games includes localized incremental cards, playable links and guides in both languages', () => {
  const catalog = JSON.parse(read('games/catalog.json'));
  assert.ok(catalog.groups.some(g => g.id === 'incremental' && g.subgroups.some(s => s.id === 'idle')));
  const games = catalog.games.filter(g => g.group === 'incremental');
  for (const id of launchIds) assert.ok(games.some(g => g.id === id && g.subgroup === 'idle'), id);

  for (const [route, other, lang] of [[en, zh, 'en'], [zh, en, 'zh-CN']]) {
    const nodes = page(route);
    assert.equal(attr(nodes.find(n => n.tagName === 'html'), 'lang'), lang);
    assert.equal(attr(nodes.find(n => attr(n, 'rel') === 'canonical'), 'href'), origin + route);
    assert.deepEqual(Object.fromEntries(nodes.filter(n => attr(n, 'hreflang') && attr(n, 'rel') === 'alternate')
      .map(n => [attr(n, 'hreflang'), attr(n, 'href')])), { en: origin + en, 'zh-CN': origin + zh, 'x-default': origin + en });
    assert.ok(nodes.some(n => attr(n, 'data-site-language') !== undefined && attr(n, 'href') === other));
    assert.ok(!nodes.some(n => attr(n, 'href')?.startsWith('/games/incremental/')));
    const directory = tree(nodes.find(n => attr(n, 'data-toolbox') === 'games'));
    const cards = directory.filter(n => attr(n, 'data-tool-card') !== undefined);
    assert.deepEqual(cards.map(n => attr(n, 'id')).sort(), catalog.games.map(g => `game-${g.id}`).sort());
    for (const game of games) {
      const elements = tree(cards.find(n => attr(n, 'id') === `game-${game.id}`));
      assert.ok(elements.some(n => attr(n, 'data-directory-favorite') === game.id));
      const link = elements.find(n => n.tagName === 'a');
      const href = attr(link, 'href');
      assert.equal(origin + href, game.localized_urls[lang] ?? game.url);
      const play = page(href);
      const name = text(play.find(n => n.tagName === 'h1')).trim();
      assert.equal(attr(link, 'aria-label'), name);
      assert.equal(text(elements.find(n => n.tagName === 'h3')), name);
      assert.ok(elements.some(n => n.tagName === 'img' && attr(n, 'srcset')), game.id);
      assert.ok(play.some(n => n.tagName === 'a' && attr(n, 'href') === route));
      const guide = `${href}guide/`;
      assert.ok(play.some(n => n.tagName === 'a' && attr(n, 'href') === guide));
      assert.ok(page(guide).some(n => n.tagName === 'a' && attr(n, 'href') === href));
    }
    assert.ok(!nodes.some(n => (attr(n, 'src') ?? attr(n, 'href'))?.startsWith('/games/shared/incremental/')),
      'All games does not load the incremental runtime or stylesheet');
  }
  for (const file of ['engine.mjs', 'save.mjs', 'progress.mjs', 'format.mjs', 'ui.mjs', 'ui.css']) {
    const path = `games/shared/incremental/${file}`;
    assert.equal(read(path), read(`public/${path}`, '../'));
  }
});
