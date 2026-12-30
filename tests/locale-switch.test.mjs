import test from 'node:test';
import assert from 'node:assert/strict';
import renderLocaleSwitchHtml from '../src/render/locale-switch.js';

const site = {
  lang: 'en',
  pages: [
    { game_id: 'kannmu-dial', lang: 'en', url: '/games/kannmu-dial/' },
    { game_id: 'kannmu-dial', lang: 'zh-CN', url: '/games/kannmu-dial/zh/' },
    { game_id: 'other-game', lang: 'zh-CN', url: '/games/other-game/zh/' },
  ],
};

test('game locale switch links to the matching translated route', () => {
  const control = renderLocaleSwitchHtml({
    page: { game_id: 'kannmu-dial', lang: 'en' },
    site,
  });
  assert.match(control, /href="\/games\/kannmu-dial\/zh\/"/);
  assert.match(control, /hreflang="zh-CN"/);
  assert.doesNotMatch(control, /other-game/);
  assert.equal(renderLocaleSwitchHtml({ page: { game_id: 'kannmu-dial', lang: 'zh-CN' }, site }).match(/class="locale-control/g)?.length, 1);
});
