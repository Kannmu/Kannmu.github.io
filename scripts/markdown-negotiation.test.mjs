import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { onRequest, htmlToMarkdown } from '../docs/functions/_middleware.js';

const html = `<!doctype html><html><head><title>Example</title><script>ignore()</script></head><body><nav>Navigation</nav><main><h1>Public tools</h1><p>Read <a href="/tools/">the catalog</a>.</p><pre><code>{"ok": true}</code></pre><ul><li>One</li><li>Two</li></ul></main><footer>Footer</footer></body></html>`;

function context(accept, response = new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })) {
  return {
    request: new Request('https://kannmu.top/tools/', { headers: accept ? { Accept: accept } : {} }),
    next: async () => response,
  };
}

test('Markdown conversion keeps headings, links, lists and code while removing shell chrome', () => {
  const markdown = htmlToMarkdown(html, 'https://kannmu.top');
  assert.match(markdown, /^# Public tools/m);
  assert.match(markdown, /\[the catalog\]\(https:\/\/kannmu\.top\/tools\/\)/);
  assert.match(markdown, /```\n\{"ok": true\}\n```/);
  assert.match(markdown, /^- One$/m);
  assert.doesNotMatch(markdown, /Navigation|Footer|ignore/);
});

test('text/markdown negotiation returns Markdown with token metadata and Vary', async () => {
  const response = await onRequest(context('text/markdown'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  assert.equal(response.headers.get('Vary'), 'Accept');
  assert.match(response.headers.get('X-Markdown-Tokens'), /^\d+$/);
  assert.equal(response.headers.get('Content-Signal'), 'ai-train=yes, search=yes, ai-input=yes');
  assert.match(response.headers.get('Link'), /rel="api-catalog"/);
  assert.match(await response.text(), /^# Public tools/m);
});

test('Markdown links and images are resolved against the requested page', async () => {
  const response = await onRequest(context('text/markdown', new Response(`
    <main><p><a href="#jump">Read</a> <a href="guide/">Guide</a>
    <a href="/archive/">Archive</a> <img src="cover.webp" alt="Cover"></p></main>
  `, { headers: { 'Content-Type': 'text/html' } })));
  const markdown = await response.text();
  for (const link of [
    '[Read](https://kannmu.top/tools/#jump)',
    '[Guide](https://kannmu.top/tools/guide/)',
    '[Archive](https://kannmu.top/archive/)',
    '![Cover](https://kannmu.top/tools/cover.webp)',
  ]) {
    assert.ok(markdown.includes(link), `Missing ${link} in ${markdown}`);
  }
});

test('HTML remains the default for browser navigation, wildcards and ties', async () => {
  const htmlAccepts = [
    undefined,
    'text/html',
    '*/*',
    'text/*',
    'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'text/html,text/markdown;q=0',
    'text/html,text/markdown;q=0.9',
    'text/markdown,text/html',
    'application/xhtml+xml,text/markdown;q=0.9',
    'text/html,text/markdown;q=invalid',
    'text/html,text/markdown;q=2',
  ];
  for (const accept of htmlAccepts) {
    const response = await onRequest(context(accept));
    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8', `Accept: ${accept}`);
    assert.equal(response.headers.get('Vary'), 'Accept');
    assert.match(response.headers.get('Content-Signal'), /ai-input=yes/);
    assert.equal(response.headers.get('X-Markdown-Tokens'), null);
    assert.match(await response.text(), /^<!doctype html>/i);
  }
});

test('explicit Markdown can take precedence over HTML and wildcard fallbacks', async () => {
  for (const accept of ['text/markdown,*/*', 'text/html;q=0.5,TEXT/MARKDOWN; q=0.9']) {
    const response = await onRequest(context(accept));
    assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=utf-8', `Accept: ${accept}`);
    assert.match(await response.text(), /^# Public tools/m);
  }
});

test('non-HTML responses pass through unchanged', async () => {
  const response = await onRequest(context('text/markdown', new Response('{"ok":true}', {
    headers: { 'Content-Type': 'application/json' },
  })));
  assert.equal(response.headers.get('Content-Type'), 'application/json');
  assert.equal(await response.text(), '{"ok":true}');
});

test('legacy portfolio, app locale, and article return 301 redirects without dropping parameters', async () => {
  const paths = [
    ['/Portfolio?ref=old', '/portfolio/?ref=old'],
    ['/zh/Portfolio/index.html?ref=old', '/zh/portfolio/?ref=old'],
    ['/tools/pholo/?lang=zh-CN&ref=old&ref=new', '/tools/pholo/zh/?ref=old&ref=new'],
    ['/2025/10/26/GenPlant/?ref=old', '/zh/2025/10/26/GenPlant/?ref=old'],
  ];
  for (const [source, target] of paths) {
    const response = await onRequest({
      request: new Request(`https://kannmu.top${source}`),
      env: { ASSETS: { fetch: async (url) => {
        assert.equal(url.pathname, '/redirects.json');
        return Response.json({ '/2025/10/26/GenPlant/': 'https://kannmu.top/zh/2025/10/26/GenPlant/' });
      } } },
      next: () => assert.fail('Legacy redirect must precede asset serving'),
    });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('Location'), `https://kannmu.top${target}`);
  }
});

test('retired game routes return 410 before the Pages asset cache is consulted', async () => {
  for (const [method, path] of [['GET', '/games/foldlight'], ['GET', '/games/foldlight/zh/guide/?seed=7'],
    ['GET', '/games/foldlight/app.js'], ['HEAD', '/games/foldlight/']]) {
    const response = await onRequest({
      request: new Request(`https://kannmu.top${path}`, { method }),
      next: () => assert.fail('Deleted content must not be served by the asset cache'),
    });
    assert.equal(response.status, 410);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(await response.text(), method === 'HEAD' ? '' : 'Gone');
  }
  for (const path of ['/games/strata-courts/', '/games/foldlight-example/']) {
    const response = await onRequest({ request: new Request(`https://kannmu.top${path}`),
      next: () => new Response('Current content') });
    assert.equal(await response.text(), 'Current content');
  }
});

test('the loader only imports the module when the browser exposes WebMCP', async () => {
  const template = await readFile(new URL('../docs/_includes/site-webmcp.html', import.meta.url), 'utf8');
  assert.match(template, /document\.modelContext/);
  assert.match(template, /navigator\.modelContext/);
  assert.match(template, /registerTool/);
});
