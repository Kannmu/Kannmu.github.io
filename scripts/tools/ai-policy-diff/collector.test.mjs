import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDiff, downloadPublic, extractDocument, sha256, summarizeDiff } from './core.mjs';
import { applyObservation, showDataset, validateDataset } from './refresh.mjs';

const source = { root: ['article'], match: ['Privacy policy', 'Training'], minChars: 10 };
const doc = { id: 'sample-policy', providerId: 'sample', category: 'privacy', title: { en: 'Privacy', zh: '隐私' }, url: 'https://example.com/privacy', snapshotAt: null, sha256: null };
const time = '2026-11-29T14:40:00Z';

const html = `<main><article><header><h1>Privacy policy</h1></header>
<nav>Home and newest links</nav><p>Training uses <strong>consented</strong> data.</p>
<script>untrusted script</script><button>Copy</button><div hidden>popup</div>
<table><tr><th>Plan</th><th>Storage</th></tr><tr><td>Free</td><td>30 days</td></tr></table>
<footer>Updated 3 seconds ago</footer></article></main>`;
const normalized = 'Privacy policy\nTraining uses consented data.\nPlan | Storage\nFree | 30 days\n';

test('normalizes only document text and stable table structure', () => {
  assert.equal(extractDocument(html, source), normalized);
  assert.equal(extractDocument(html.replace('Training uses <strong>', '\nTraining  uses\u00a0<em>').replace('</strong>', '</em>').replace('3 seconds', '10 seconds'), source), normalized);
});

test('rejects challenge pages, partial bodies and unexpected article locales', () => {
  assert.throws(() => extractDocument(`<title>Just a moment...</title>${html}`, source), /challenge/);
  assert.throws(() => extractDocument('<article><h1>Privacy policy</h1></article>', source), /did not match/);
  assert.throws(() => extractDocument('{"article":{"title":"Privacy Policy","locale":"fr","body":"example"}}', { ...source, format: 'zendesk', articleTitle: 'Privacy Policy' }), /expected English/);
});

test('preserves Markdown code indentation and handles official JSON articles', () => {
  const markdown = '---\ntitle: Prompt\n---\n# System prompt\n\n```text\nDo not run scripts.\n  Indented text.\n```';
  assert.equal(extractDocument(markdown, { format: 'markdown', root: ['body'], match: ['System prompt'], minChars: 10 }), 'System prompt\nDo not run scripts.\n  Indented text.\n');
  assert.equal(extractDocument(JSON.stringify({ article: { locale: 'en-us', title: 'Privacy Policy', body: html } }), { ...source, format: 'zendesk', articleTitle: 'Privacy Policy' }), normalized);
});

test('rejects a wrong MIME and follows only explicitly approved HTTPS redirects', async () => {
  const primary = { url: 'https://example.com/start' };
  const redirect = (next) => new Response(null, { status: 302, headers: { Location: next } });
  const respond = (url) => url.pathname === '/start' ? redirect('https://docs.example.com/article') : new Response(html, { headers: { 'Content-Type': 'text/html' } });
  await assert.rejects(downloadPublic(primary, respond), /approved official hosts/);
  assert.equal(await downloadPublic({ ...primary, redirectHosts: ['docs.example.com'] }, respond), html);
  await assert.rejects(downloadPublic(primary, () => new Response('plain text')), /content type/);
  await assert.rejects(downloadPublic(primary, () => redirect('http://example.com/plain')), /approved official hosts/);
});

test('emits paired line numbers, red and green text, and faithful local summaries', () => {
  const diff = buildDiff('Heading\nDefault: opt out.\nFooter\n', 'Heading\nDefault: opt in.\nFooter\n');
  assert.deepEqual(diff.counts, { added: 1, removed: 1 });
  assert.deepEqual(diff.hunks[0].lines.slice(1, 3), [
    { type: 'remove', text: 'Default: opt out.', oldNumber: 2, newNumber: null },
    { type: 'add', text: 'Default: opt in.', oldNumber: null, newNumber: 2 },
  ]);
  assert.match(summarizeDiff(diff).en, /opt-outs/);
});

test('establishes baselines without events, leaves unchanged documents untouched and rejects truncated refreshes', async () => {
  const baseline = await applyObservation(doc, undefined, normalized, time);
  assert.equal(baseline.status, 'baseline');
  assert.equal(baseline.event, null);
  assert.deepEqual(await applyObservation(baseline.document, normalized, normalized, time), { status: 'unchanged' });
  await assert.rejects(applyObservation(baseline.document, normalized, 'Oops\n', time), /lost more than/);
  const formatted = normalized.replace('Training uses consented data.', 'Training uses\nconsented data.');
  assert.deepEqual(await applyObservation(baseline.document, normalized, formatted, time), { status: 'unchanged' });
  const edited = normalized.replace('consented', 'all');
  const change = await applyObservation(baseline.document, normalized, edited, time, () => null);
  assert.equal(change.event.summaryMethod, 'diff');
  assert.equal(change.event.kind, 'observed');
  assert.equal(change.event.beforeSha256, sha256(normalized));
  assert.equal(change.event.afterSha256, sha256(edited));
  const config = { providers: [{ id: 'sample', name: 'Sample' }], documents: [doc] };
  const dataset = showDataset(config, { documents: [change.document], events: [change.event] });
  assert.doesNotThrow(() => validateDataset(dataset, new Map([[doc.id, edited]])));
  assert.throws(() => validateDataset(dataset, new Map([[doc.id, normalized]])), /hash do not match/);
});
