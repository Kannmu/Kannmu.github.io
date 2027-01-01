import assert from 'node:assert/strict';
import test from 'node:test';
import { articleExperience, experienceMarkup, experienceMarker, experienceProfile } from '../src/lib/article-experience.js';

import { articles, routes } from './article-experience-fixtures.mjs';

test('each eligible article edition carries exactly one body marker, after context and before more prose', () => {
  const enrolled = new Set();
  for (const article of articles) {
    const profile = experienceProfile(article.project_page);
    const marker = `<div ${experienceMarker}></div>`;
    const parts = article.body.split(marker);
    assert.equal(parts.length, profile ? 2 : 1, article.permalink);
    if (!profile) continue;
    const route = routes[article.project_page];
    const sibling = article.project_page.endsWith('/zh/') ? article.project_page.slice(0, -3) : `${article.project_page}zh/`;
    assert.equal(route.lang, article.lang, article.file);
    assert.equal(experienceProfile(sibling), profile, article.file);
    assert.ok(parts[0].trim() && /\n## /.test(parts[1]), article.file);
    enrolled.add(article.project_page);
  }
  assert.deepEqual([...enrolled].sort(), Object.keys(routes).filter(path => experienceProfile(path)).sort());
});

test('unapproved, legacy, gym and external routes are never accepted', () => {
  for (const route of ['/tools/t-sim/', '/tools/kannmu-stash/', '/games/skyloom/', '/tools/infinite-jazz/', '/tools/screen-recorder/', '/gyms/wfc-spatial/',
    '//kannmu.com/tools/calcflow/', 'https://kannmu.com/tools/calcflow/', '/tools/calcflow/foo/', '/tools/calcflow/?article-embed=1']) {
    assert.equal(Boolean(experienceProfile(route)), false, route);
  }
  const page = { project_page: '/tools/calcflow/', lang: 'zh-CN', url: '/article/' };
  assert.throws(() => articleExperience(page, { pages: [{ ...routes[page.project_page], url: page.project_page }] }), /Not a localized experience/);
});

test('fallback markup is escaped and only contains the canonical link, no preloaded iframe', () => {
  const markup = experienceMarkup({ url: '/tools/calcflow/zh/', profile: 'viewport', title: '<title>"', lang: 'zh-CN', shared: true });
  assert.match(markup, /href="\/tools\/calcflow\/zh\/"/);
  assert.match(markup, /data-src="\/tools\/calcflow\/zh\/\?article-embed=1"/);
  assert.match(markup, /data-title="体验: &lt;title&gt;&quot;"/);
  assert.match(markup, /与完整页面共用/);
  assert.doesNotMatch(markup, /<iframe\b|<title>|\sallowfullscreen|\sautoplay/i);
});
