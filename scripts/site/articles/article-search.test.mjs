import { readArchiveState, archiveStateUrl } from '../../../public/js/catalog-search.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildArticleSearch, findArticles, searchTerms } from '../../../public/js/article-search.mjs';

const chinese = {
  title: '用柔性电极追踪眼动和眨眼', subtitle: 'Paper reading', tags: '眼动追踪',
  url: '/2023/06/30/Eye-tracking/', note: '/2023/06/30/Eye-tracking/', lang: 'zh-CN'
};
const summary = {
  title: 'Eye Tracking with Flexible Electrodes', subtitle: 'A summary of the Chinese note.', topics: 'Eye tracking 眼动追踪',
  url: '/en/eye-tracking/', note: chinese.note, lang: 'en', summary: true
};
const originalOnly = {
  title: '脑机接口实验记录', tags: 'BCI', topics: 'Brain–computer interfaces 脑机接口',
  url: '/2024/09/06/BCI/', lang: 'zh-CN'
};
const index = buildArticleSearch([chinese, summary, originalOnly]);

test('full-width characters, dashes, casing and whitespace normalize', () => {
  assert.deepEqual(searchTerms('　Ｕｎｉｔｙ\tBrain—Computer　眼动 '), ['unity', 'brain-computer', '眼动']);
  assert.deepEqual(searchTerms('做Ｔ训练场和Unity2D界面'), ['做', 't', '训练场和', 'unity2d', '界面']);
  assert.deepEqual(searchTerms(' \t　'), []);
});

test('counterpart-only and mixed-language matches choose the requested edition once', () => {
  assert.deepEqual(findArticles(index, '柔性电极', 'en'), [summary]);
  assert.deepEqual(findArticles(index, 'flexible electrodes', 'zh-CN'), [chinese]);
  assert.deepEqual(findArticles(index, '眨眼 flexible', 'en'), [summary]);
  assert.equal(findArticles(index, '眼动追踪', 'en').length, 1);
});

test('translated topic keywords still find articles without a matching edition', () => {
  assert.deepEqual(findArticles(index, 'brain-computer interfaces', 'en'), [originalOnly]);
  assert.deepEqual(findArticles(index, 'unmatched', 'en'), []);
  assert.deepEqual(findArticles(index, '', 'zh-CN'), []);
});

test('title hits rank ahead of subtitle matches', () => {
  const exact = { title: 'Flexible', url: '/en/flexible/', lang: 'en' };
  const search = buildArticleSearch([{ title: 'Elsewhere', subtitle: 'Flexible', url: '/other/' }, summary, exact]);
  assert.deepEqual(findArticles(search, 'flexible', 'en').map((entry) => entry.url), [exact.url, summary.url, '/other/']);
});

test('archive reads old tag links, decodes query parameters once, and handles invalid values', () => {
  const tags = ['*', 'Eye tracking', 'Python'];
  const aliases = { 眼动追踪: 'Eye tracking' };
  const parse = (suffix) => readArchiveState(`https://kannmu.com/zh/archive/${suffix}`, tags, aliases);
  assert.deepEqual(parse('?tag=%E7%9C%BC%E5%8A%A8%E8%BF%BD%E8%B8%AA&q=unity%20Python'), { tag: 'Eye tracking', query: 'unity Python' });
  assert.deepEqual(parse('#tag-%E7%9C%BC%E5%8A%A8%E8%BF%BD%E8%B8%AA'), { tag: 'Eye tracking', query: '' });
  assert.deepEqual(parse('?tag=Python#tag-Eye%20tracking'), { tag: 'Python', query: '' });
  assert.deepEqual(parse('#tag-%E7'), { tag: '*', query: '' });
  assert.deepEqual(parse('?tag=__proto__'), { tag: '*', query: '' });
});

test('shareable filters retain unrelated parameters and year anchors', () => {
  const href = 'https://kannmu.com/zh/archive/?from=article#sp-arc-2025';
  const url = archiveStateUrl(href, { tag: 'Eye tracking', query: ' 眼动 Unity ' });
  assert.equal(url.searchParams.get('tag'), 'Eye tracking');
  assert.equal(url.searchParams.get('q'), '眼动 Unity');
  assert.equal(url.searchParams.get('from'), 'article');
  assert.equal(url.hash, '#sp-arc-2025');
  assert.equal(archiveStateUrl(url, { tag: '*', query: '' }).href, href);
  assert.equal(archiveStateUrl('https://kannmu.com/archive/#tag-Unity', { tag: 'Unity', query: '' }).href,
    'https://kannmu.com/archive/?tag=Unity');
});
