import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import home from '../../../src/render/site-content/home.js';
import { onRequest, htmlToMarkdown } from '../../../functions/_middleware.js';

const html = `<!doctype html><html><head><title>Example</title><script>ignore()</script></head><body><nav>Navigation</nav><main><h1>Public tools</h1><p>Read <a href="/tools/">the catalog</a>.</p><pre><code>{"ok": true}</code></pre><ul><li>One</li><li>Two</li></ul></main><footer>Footer</footer></body></html>`;

function context(accept, response = new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }), mode,
  { path = '/tools/', requestHeaders = {} } = {}) {
  const headers = new Headers(requestHeaders);
  if (accept) headers.set('Accept', accept);
  if (mode) headers.set('Sec-Fetch-Mode', mode);
  return {
    request: new Request(`https://kannmu.com${path}`, { headers }),
    next: async () => response,
  };
}

test('public HTML has a positive edge TTL without loosening browser revalidation', async () => {
  const browser = 'public, max-age=0, must-revalidate';
  for (const [accept, mode] of [['text/html,application/xhtml+xml', 'navigate'], ['*/*'], [undefined]]) {
    const response = await onRequest(context(accept, new Response(html, {
      headers: { 'Content-Type': 'text/html', 'Cache-Control': browser, Vary: 'Accept-Encoding' },
    }), mode));
    assert.equal(response.headers.get('Cache-Control'), browser);
    assert.equal(response.headers.get('CDN-Cache-Control'), 'public, max-age=300, stale-while-revalidate=600, stale-if-error=3600');
    assert.equal(await response.text(), html);
  }
});

test('no shared HTML TTL for variants, cookie/auth/range, locale queries, errors, or private responses', async () => {
  const cases = [
    { accept: 'text/html, TEXT/MARKDOWN;q=0' }, { accept: 'text/html, APPLICATION/JSON;q=0.2' },
    { accept: 'application/vnd.kannmu.offline-html', mode: 'navigate' },
    { path: '/tools/?lang=zh' }, { requestHeaders: { Cookie: 'test=yes' } },
    { requestHeaders: { Authorization: 'Bearer test' } }, { requestHeaders: { Range: 'bytes=0-1' } },
    { status: 404 }, { status: 504 }, { status: 206 },
    { headers: { 'Set-Cookie': 'test=yes' } }, { headers: { 'CF-Mitigated': 'challenge' } },
    { headers: { 'Cache-Control': 'private, max-age=60' } }, { headers: { 'Cache-Control': 'no-store' } },
    { headers: { 'Cache-Control': 'no-cache' } }, { headers: { 'Cache-Control': 'public, s-maxage=0' } },
    { headers: { 'Cloudflare-CDN-Cache-Control': 'no-store' } },
    { headers: { Vary: 'Cookie' } }, { headers: { Vary: 'Origin' } }, { headers: { Vary: '*' } },
  ];
  for (const entry of cases) {
    const response = await onRequest(context(entry.accept, new Response(html, {
      status: entry.status ?? 200, headers: { 'Content-Type': 'text/html', ...entry.headers },
    }), entry.mode, entry));
    assert.equal(response.headers.get('CDN-Cache-Control'), null, JSON.stringify(entry));
  }
});

test('Markdown conversion keeps headings, links, lists and code while removing shell chrome', () => {
  const markdown = htmlToMarkdown(html, 'https://kannmu.com');
  assert.match(markdown, /^# Public tools/m);
  assert.match(markdown, /\[the catalog\]\(https:\/\/kannmu\.com\/tools\/\)/);
  assert.match(markdown, /```\n\{"ok": true\}\n```/);
  assert.match(markdown, /^- One$/m);
  assert.doesNotMatch(markdown, /Navigation|Footer|ignore/);
});

test('MathML preserves only the original TeX in inline and display Markdown', () => {
  const source = `<main><p>Take <math><semantics><mi>duplicate</mi><annotation encoding="application/x-tex">x &lt; y</annotation></semantics></math> first.</p>
    <div class="katex-display"><math display="block"><semantics><mrow>duplicate</mrow><annotation encoding="application/x-tex">${String.raw`\frac{x}{y} \tag{1}`}</annotation></semantics></math></div></main>`;
  const markdown = htmlToMarkdown(source, 'https://kannmu.com');
  assert.equal(markdown, `Take $$x < y$$ first.\n\n$$\n${String.raw`\frac{x}{y} \tag{1}`}\n$$\n`);
});

test('text/markdown negotiation returns Markdown with token metadata and Vary', async () => {
  const response = await onRequest(context('text/markdown'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Content-Type'), 'text/markdown; charset=utf-8');
  assert.equal(response.headers.get('Vary'), 'accept, sec-fetch-mode');
  for (const header of ['Cache-Control', 'CDN-Cache-Control', 'Cloudflare-CDN-Cache-Control']) {
    assert.match(response.headers.get(header), /(?:^|,\s*)no-store(?:$|,)/);
  }
  assert.match(response.headers.get('X-Markdown-Tokens'), /^\d+$/);
  assert.equal(response.headers.get('Content-Signal'), 'ai-train=yes, search=yes, ai-input=yes');
  assert.match(response.headers.get('Link'), /rel="api-catalog"/);
  assert.match(await response.text(), /^# Public tools/m);
});

test('only an explicit offline fetch can get the unchanged HTML as a non-HTML response', async () => {
  const format = 'application/vnd.kannmu.offline-html';
  const archive = await onRequest(context(format, new Response(html, {
    headers: { 'Content-Type': 'text/html', ETag: 'online', 'Cache-Control': 'public' },
  }), 'same-origin'));
  assert.equal(archive.headers.get('Content-Type'), format);
  assert.equal(archive.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(archive.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(archive.headers.get('Vary'), 'accept, sec-fetch-mode');
  assert.equal(archive.headers.get('ETag'), null);
  assert.equal(await archive.text(), html);
  const browsing = await onRequest(context(format, undefined, 'navigate'));
  assert.equal(browsing.headers.get('Content-Type'), 'text/html; charset=utf-8');
  assert.equal(await browsing.text(), html);
  const missing = await onRequest(context(format, new Response('Missing', {
    status: 404, headers: { 'Content-Type': 'text/html' },
  })));
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('Content-Type'), 'text/html');
});

test('Markdown links and images are resolved against the requested page', async () => {
  const response = await onRequest(context('text/markdown', new Response(`
    <main><p><a href="#jump">Read</a> <a href="guide/">Guide</a>
    <a href="/archive/">Archive</a> <img src="cover.webp" alt="Cover"></p></main>
  `, { headers: { 'Content-Type': 'text/html' } })));
  const markdown = await response.text();
  for (const link of [
    '[Read](https://kannmu.com/tools/#jump)',
    '[Guide](https://kannmu.com/tools/guide/)',
    '[Archive](https://kannmu.com/archive/)',
    '![Cover](https://kannmu.com/tools/cover.webp)',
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
    assert.equal(response.headers.get('Vary'), 'accept, sec-fetch-mode');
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

test('browser navigation stays HTML even after Markdown on exactly the same URL', async () => {
  const convert = await onRequest(context('text/markdown'));
  assert.match(convert.headers.get('Content-Type'), /^text\/markdown/);
  assert.equal(convert.headers.get('Cache-Control'), 'private, no-store');
  for (const accept of ['text/markdown', 'text/markdown;q=1,text/html;q=0.1']) {
    const response = await onRequest(context(accept, new Response(html, {
      headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=60', Vary: 'Accept-Encoding, Accept' },
    }), 'navigate'));
    assert.equal(response.headers.get('Content-Type'), 'text/html');
    assert.equal(response.headers.get('Cache-Control'), 'public, max-age=60');
    assert.equal(response.headers.get('Vary'), 'accept-encoding, accept, sec-fetch-mode');
    assert.equal(response.headers.get('X-Markdown-Tokens'), null);
    assert.equal(await response.text(), html);
  }
});

test('agent HTML conversion keeps semantic rows, the lightweight table preview and machine links', async () => {
  const rows = Array.from({ length: 30 }, (_, i) => `<tr><th scope="row">Model ${i + 1}</th><td>A | B</td></tr>`).join('');
  const rich = `<head><link rel="alternate" type="application/json" title="Data summary" href="summary.json">
    <link rel="alternate" hreflang="zh-CN" href="zh/"></head><main>
    <noscript><style>#canvas { display: none }</style><div data-tool-fallback><h1>Tool</h1><p>Enter JSON, get text.</p></div></noscript>
    <table><thead><tr><th>Model</th><th>Provider</th></tr></thead><tbody>${rows}</tbody></table>
    <p role="status" hidden>No rows match</p></main>`;
  const output = htmlToMarkdown(rich, 'https://kannmu.com/tools/example/');
  assert.match(output, /# Tool\b[\s\S]*Enter JSON, get text\./);
  assert.match(output, /\| Model \| Provider \|\n\| --- \| --- \|\n\| Model 1 \| A \\\| B \|/);
  assert.match(output, /first 25 of 30/);
  assert.match(output, /\[Data summary\]\(https:\/\/kannmu\.com\/tools\/example\/summary\.json\)/);
  assert.doesNotMatch(output, /Model 26|No rows match|display: none/);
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
    ['/Portfolio.html?ref=old&src=legacy', '/portfolio/?ref=old&src=legacy'],
    ['/zh/Portfolio/index.html?ref=old', '/zh/portfolio/?ref=old'],
    ['/zh/portfolio.html?ref=old', '/zh/portfolio/?ref=old'],
    ['/tools/pholo/?lang=zh-CN&ref=old&ref=new', '/tools/pholo/zh/?ref=old&ref=new'],
    ['/2025/10/26/GenPlant/?ref=old', '/zh/2025/10/26/GenPlant/?ref=old'],
  ];
  for (const [source, target] of paths) {
    const response = await onRequest({
      request: new Request(`https://kannmu.com${source}`),
      env: { ASSETS: { fetch: async (url) => {
        assert.equal(url.pathname, '/redirects.json');
        return Response.json({ '/2025/10/26/GenPlant/': 'https://kannmu.com/zh/2025/10/26/GenPlant/' });
      } } },
      next: () => assert.fail('Legacy redirect must precede asset serving'),
    });
    assert.equal(response.status, 301);
    assert.equal(response.headers.get('Location'), `https://kannmu.com${target}`);
  }
});

test('retired pages and assets return 410 before the Pages asset cache is consulted', async () => {
  for (const [method, path] of [['GET', '/games/foldlight'], ['GET', '/games/foldlight/zh/guide/?seed=7'],
    ['GET', '/tools/kannmu-remote'], ['GET', '/tools/kannmu-remote/zh/'],
    ['HEAD', '/tools/kannmu-remote/'], ['GET', '/tools/kannmu-remote/style.css'],
    ['GET', '/games/foldlight/app.js'], ['HEAD', '/games/foldlight/'],
    ['GET', '/tools/infinite-radio/assets/retired-12345678.bin'], ['HEAD', '/tools/infinite-radio/studio.bin?v=old'],
    ['GET', '/tools/infinite-radio/studio.mp3'], ['GET', '/tools/infinite-radio/score.mjs']]) {
    const response = await onRequest({
      request: new Request(`https://kannmu.com${path}`, { method }),
      next: () => assert.fail('Deleted content must not be served by the asset cache'),
    });
    assert.equal(response.status, 410);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(await response.text(), method === 'HEAD' ? '' : 'Gone');
  }
  for (const path of ['/games/strata-courts/', '/games/foldlight-example/', '/tools/kannmu-remote-example/',
    '/tools/infinite-radio/assets/continuo-12345678.bin', '/tools/infinite-radio/assets/continuo-12345678.wasm',
    '/tools/infinite-radio/recordings/sample.bin', '/tools/infinite-radio/stream.mjs', '/tools/infinite-radio/zh/']) {
    const response = await onRequest({ request: new Request(`https://kannmu.com${path}`),
      next: () => new Response('Current content') });
    assert.equal(await response.text(), 'Current content');
  }
});

test('the loader only imports the module when the browser exposes WebMCP', async () => {
  const template = await readFile(new URL('../../../src/render/site-webmcp.js', import.meta.url), 'utf8');
  assert.match(template, /window\.toolManager/);
  assert.match(template, /document\.modelContext/);
  assert.doesNotMatch(template, /navigator\.modelContext/);
  assert.match(template, /registerTool/);
});

test('the bilingual homepage keeps its heading and six primary destinations in Markdown', () => {
  for (const [lang, title, prefix] of [['en', 'Kannmu', ''], ['zh-CN', '涵无', '/zh']]) {
    const markdown = htmlToMarkdown(home({ page: { lang } }), 'https://kannmu.com');
    assert.ok(markdown.startsWith(`# ${title}\n`), markdown);
    for (const section of ['tools', 'games', 'gyms', 'archive', 'portfolio', 'about']) {
      assert.ok(markdown.includes(`](https://kannmu.com${prefix}/${section}/)`), markdown);
    }
  }
});
