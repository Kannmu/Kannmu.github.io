import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parse } from 'parse5';
import { experienceProfile } from '../src/lib/article-experience.js';
import { articles } from './article-experience-fixtures.mjs';

const built = process.env.KANNMU_EXPERIENCE_DIST || new URL('../dist/', import.meta.url);
const read = path => readFileSync(built instanceof URL ? new URL(`.${path}index.html`, built) : `${built}${path}index.html`, 'utf8');
function* walk(node) {
  if (node.tagName) yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}
const attr = (node, key) => node?.attrs?.find(a => a.name === key)?.value;
const id = (nodes, key) => nodes.find(node => attr(node, 'id') === key);

test('compiled article editions put an inert titled experience in the reading body', () => {
  for (const article of articles) {
    const profile = experienceProfile(article.project_page);
    const html = read(article.permalink);
    const nodes = [...walk(parse(html))];
    const experience = nodes.filter(node => attr(node, 'data-experience-profile') !== undefined);
    assert.equal(experience.length, profile ? 1 : 0, article.permalink);
    assert.doesNotMatch(html, /<div data-article-experience(?:=|>)/, article.permalink);
    if (!profile) continue;
    const [figure] = experience;
    assert.equal(figure.parentNode, id(nodes, 'rd-body'), article.permalink);
    assert.equal(attr(figure, 'data-tts-skip'), '', article.permalink);
    const children = [...walk(figure)];
    const slot = id(children, 'article-experience-slot');
    assert.equal(attr(slot, 'data-src'), `${article.project_page}?article-embed=1`);
    assert.ok(attr(slot, 'data-title'), article.permalink);
    assert.equal(attr(children.find(node => node.tagName === 'button'), 'hidden'), '');
    assert.equal(children.some(node => node.tagName === 'iframe'), false);
    assert.equal(attr(children.find(node => node.tagName === 'a'), 'href')?.split('?')[0], article.project_page);
    const project = read(article.project_page);
    assert.match(project, /frameElement.*data-article-experience-frame/);
    assert.match(project, /html\[data-article-frame\]/);
    if (project.includes('googlesyndication.com/pagead/js/adsbygoogle.js')) {
      assert.match(project, /<template data-experience-online><!--online-only--><script[^>]+googlesyndication\.com/);
    }
  }
});
