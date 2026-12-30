import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'yaml';

const root = new URL('../../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const files = (path) => readdirSync(new URL(path, root));
const routes = JSON.parse(read('src/data/routes.json'));
const notes = new Map(files('src/data/site/project_notes/').map(file => [file.slice(0, -4), parse(read(`src/data/site/project_notes/${file}`))]));
const articles = new Map();
const sitemap = read('dist/sitemap.xml');

for (const locale of ['en', 'zh']) {
  for (const filename of files(`src/content/articles/${locale}/`)) {
    const source = read(`src/content/articles/${locale}/${filename}`);
    const [, frontMatter, body] = source.split(/^---\r?$/m);
    const article = parse(frontMatter);
    if (!article.project_page) continue;
    assert.ok(body.trim(), filename);
    assert.doesNotMatch(source.replace(/^---\r?$/gm, ''), /[\u2013\u2014]|--|[ \t]-[ \t]/u, filename);
    const key = `${article.project_page}:${article.lang}`;
    assert.ok(!articles.has(key), `Multiple articles for ${key}`);
    articles.set(key, article);
  }
}

for (const [id, locales] of notes) {
  test(`static companion content: ${id}`, () => {
    assert.deepEqual(Object.keys(locales).sort(), ['en', 'zh-CN']);
    const matches = [...articles.values()].filter(({ project_page }) => project_page.split('/')[2] === id);
    assert.equal(matches.length, 2);
    const [en, zh] = matches;
    assert.equal(en.lang, 'en');
    assert.equal(zh.lang, 'zh-CN');
    assert.equal(en.translation_key, zh.translation_key);
    assert.equal(en.original_post, zh.permalink);

    for (const { lang, project_page: project, permalink: article } of matches) {
      assert.ok(routes[project], project);
      assert.match(locales[lang], /^## /m);
      assert.doesNotMatch(locales[lang], /[\u2013\u2014]|--|[ \t]-[ \t]/u);
      const projectHtml = read(`dist${project}index.html`);
      const section = projectHtml.match(new RegExp(`<section[^>]+lang="${lang}"[^>]+data-project-notes="${id}"[^>]*>([\\s\\S]*?)</section>`, 'g'));
      assert.equal(section?.length, 1, project);
      assert.ok(section[0].includes(`href="${article}" data-companion-article`), project);
      assert.ok(read(`dist${article}index.html`).includes(`href="${project}" data-companion-project`), article);
      assert.ok(sitemap.includes(`${article}</loc>`), article);
    }
  });
}

test('every companion article has project prose', () => {
  for (const { project_page: project, lang } of articles.values()) assert.ok(notes.get(project.split('/')[2])?.[lang], project);
});
