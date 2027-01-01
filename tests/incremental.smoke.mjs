import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'parse5';

const read = (path, root = '../dist/') => readFileSync(new URL(root + path, import.meta.url), 'utf8');
const slots = JSON.parse(read('src/data/site/incremental_games.json', '../'));
const origin = 'https://kannmu.com';
const en = '/games/incremental/';
const zh = `${en}zh/`;
const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
const tree = node => [node, ...(node.childNodes ?? []).flatMap(tree)];
const text = node => tree(node).filter(n => n.nodeName === '#text').map(n => n.value).join('');
const page = path => tree(parse(read(`${path.slice(1)}index.html`)));

test('both incremental indexes are linked from Games and publish static bilingual previews', () => {
  assert.equal(slots.length, 3);
  assert.equal(new Set(slots.map(s => s.id)).size, 3);
  const catalog = JSON.parse(read('games/catalog.json'));
  assert.ok(catalog.groups.some(g => g.id === 'incremental' && g.subgroups.some(s => s.id === 'idle')));
  for (const slot of slots) assert.ok(!catalog.games.some(g => g.id === slot.id), `unreleased: ${slot.id}`);

  for (const [route, other, back, lang, title] of [[en, zh, '/games/', 'en', 'Incremental Games'], [zh, en, '/zh/games/', 'zh-CN', '增量游戏']]) {
    assert.ok(page(back).some(n => n.tagName === 'a' && attr(n, 'href') === route && text(n).trim() === title));
    const nodes = page(route);
    assert.equal(attr(nodes.find(n => n.tagName === 'html'), 'lang'), lang);
    assert.equal(attr(nodes.find(n => attr(n, 'rel') === 'canonical'), 'href'), origin + route);
    assert.deepEqual(Object.fromEntries(nodes.filter(n => attr(n, 'hreflang') && attr(n, 'rel') === 'alternate')
      .map(n => [attr(n, 'hreflang'), attr(n, 'href')])), { en: origin + en, 'zh-CN': origin + zh, 'x-default': origin + en });
    assert.ok(nodes.some(n => attr(n, 'data-site-language') !== undefined && attr(n, 'href') === other));
    assert.ok(nodes.some(n => attr(n, 'class') === 'inc-button' && attr(n, 'href') === back));
    assert.equal(text(nodes.find(n => n.tagName === 'h1')), title);
    const cards = nodes.filter(n => attr(n, 'data-incremental-slot') !== undefined);
    assert.deepEqual(cards.map(n => attr(n, 'data-incremental-slot')), slots.map(s => s.id));
    for (const [index, card] of cards.entries()) {
      const elements = tree(card);
      const slot = slots[index][lang];
      assert.equal(text(elements.find(n => n.tagName === 'h2')), slot.name);
      assert.equal(text(elements.find(n => n.tagName === 'p')), slot.description);
      assert.ok(elements.some(n => n.tagName === 'svg' && attr(n, 'aria-hidden') === 'true'));
      assert.ok(!elements.some(n => ['a', 'button'].includes(n.tagName)), 'No fake playable controls');
    }
    assert.ok(!nodes.some(n => attr(n, 'src')?.startsWith('/games/shared/incremental/')), 'Landing page does not load the engine');
  }
  for (const file of ['engine.mjs', 'save.mjs', 'progress.mjs', 'format.mjs', 'ui.mjs', 'ui.css']) {
    const path = `games/shared/incremental/${file}`;
    assert.equal(read(path), read(`public/${path}`, '../'));
  }
});
