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

test('HTML remains the default and explicit q=0 declines Markdown', async () => {
  for (const accept of [undefined, 'text/html', 'text/html, text/markdown;q=0']) {
    const response = await onRequest(context(accept));
    assert.equal(response.headers.get('Content-Type'), 'text/html; charset=utf-8');
    assert.equal(response.headers.get('Vary'), 'Accept');
    assert.match(response.headers.get('Content-Signal'), /ai-input=yes/);
    assert.match(await response.text(), /<h1>Public tools<\/h1>/);
  }
});

test('non-HTML responses pass through unchanged', async () => {
  const response = await onRequest(context('text/markdown', new Response('{"ok":true}', {
    headers: { 'Content-Type': 'application/json' },
  })));
  assert.equal(response.headers.get('Content-Type'), 'application/json');
  assert.equal(await response.text(), '{"ok":true}');
});

test('the loader only imports the module when the browser exposes WebMCP', async () => {
  const template = await readFile(new URL('../docs/_includes/site-webmcp.html', import.meta.url), 'utf8');
  assert.match(template, /document\.modelContext/);
  assert.match(template, /navigator\.modelContext/);
  assert.match(template, /registerTool/);
});
