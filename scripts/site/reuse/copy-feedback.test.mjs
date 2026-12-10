import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCopyFeedback } from '../../../public/tools/shared/copy-feedback.mjs';

function fixture(t, options) {
  const writes = [];
  const doc = { documentElement: { lang: 'en' } };
  const node = () => ({
    ownerDocument: doc, dataset: {}, attributes: new Map(), textContent: '',
    getAttribute(name) { return this.attributes.get(name) ?? null; },
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); },
    focus() { doc.activeElement = this; },
  });
  const status = node(), first = node(), second = node();
  const field = Object.assign(node(), { value: '', select() { this.selected = this.value; } });
  const reveal = { hidden: true };
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText(text) {
      const attempt = Promise.withResolvers();
      writes.push({ text, ...attempt });
      return attempt.promise;
    },
  } });
  t.after(() => {
    if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor);
    else delete navigator.clipboard;
  });
  const feedback = createCopyFeedback({ status, field, reveal, ...options });
  return { writes, doc, status, first, second, field, reveal, ...feedback };
}

test('marks only the latest successful button, restarts its timer, and preserves focus', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { writes, doc, status, first, second, reveal, copy } = fixture(t, { clearAfter: 2400 });
  first.focus();
  let done = copy('first', { button: first });
  assert.equal(writes[0].text, 'first'); // The clipboard is called in the original activation task.
  writes[0].resolve();
  await done;
  assert.equal(doc.activeElement, first);
  assert.equal(status.textContent, 'Link copied.');
  assert.equal(first.attributes.get('data-copied'), '');
  assert.equal(reveal.hidden, true);

  t.mock.timers.tick(1000);
  second.focus();
  done = copy('second', { button: second });
  assert.equal(first.attributes.has('data-copied'), false);
  writes[1].resolve();
  await done;
  assert.equal(second.attributes.has('data-copied'), true);
  assert.equal(status.textContent, 'Link copied.\u00a0');
  t.mock.timers.tick(1400);
  assert.equal(second.attributes.has('data-copied'), true);
  t.mock.timers.tick(1000);
  assert.equal(second.attributes.has('data-copied'), false);
  assert.equal(status.textContent, '');
  assert.equal(doc.activeElement, second);
});

test('ignores stale requests and never takes focus after a late permission denial', async (t) => {
  const { writes, doc, status, first, second, field, reveal, copy, reset } = fixture(t);
  first.focus();
  const staleSuccess = copy('old', { button: first });
  const denied = copy('new', { button: first });
  second.focus();
  writes[1].reject(new Error('Denied'));
  await denied;
  assert.equal(reveal.hidden, false);
  assert.equal(field.value, 'new');
  assert.equal(status.dataset.copyState, 'manual');
  assert.equal(doc.activeElement, second);
  writes[0].resolve();
  await staleSuccess;
  assert.equal(first.attributes.has('data-copied'), false);
  assert.equal(field.value, 'new');

  const abandoned = copy('abandoned', { button: second });
  reset();
  writes[2].reject(new Error('Denied'));
  await abandoned;
  assert.equal(reveal.hidden, true);
  assert.equal(field.value, '');
  assert.equal(status.textContent, '');
  assert.equal(doc.activeElement, second);
});

test('reveals, focuses and selects the exact fallback text when focus stays on the trigger', async (t) => {
  const { writes, doc, status, first, field, reveal, copy, reset } = fixture(t);
  first.focus();
  const done = copy('Prompt\n第二行', { button: first });
  writes[0].reject(new Error('Denied'));
  await done;
  assert.equal(reveal.hidden, false);
  assert.equal(doc.activeElement, field);
  assert.equal(field.selected, 'Prompt\n第二行');
  assert.equal(status.attributes.get('aria-atomic'), 'true');
  reset({ manualValue: 'Updated prompt' });
  assert.equal(field.value, 'Updated prompt');
  assert.equal(reveal.hidden, false);
  reset();
  assert.equal(reveal.hidden, true);
  assert.equal(status.textContent, '');
});

test('localizes a temporary tooltip without changing the accessible name', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let locale = { copied: 'Copied link.', manual: 'Copy link manually.' };
  const { writes, doc, status, first, second, field, copy, reset } = fixture(t, {
    copied: () => locale.copied, manual: () => locale.manual, clearAfter: 2400,
  });
  first.setAttribute('title', 'Share link');
  first.setAttribute('aria-label', 'Share link');
  first.focus();
  const initial = copy('https://example.test/first', { button: first, updateTitle: true });
  writes[0].resolve();
  await initial;
  assert.equal(first.getAttribute('title'), locale.copied);
  assert.equal(first.getAttribute('aria-label'), 'Share link');
  const next = copy('https://example.test/second', { button: second, updateTitle: true });
  assert.equal(first.getAttribute('title'), 'Share link');
  writes[1].resolve();
  await next;
  assert.equal(second.getAttribute('title'), locale.copied);
  t.mock.timers.tick(2400);
  assert.equal(second.getAttribute('title'), null);
  assert.equal(status.textContent, '');
  locale = { copied: '已复制。', manual: '请手动复制。' };
  const fallback = copy('https://example.test/new', { button: first, updateTitle: true });
  writes[2].reject(new Error('Denied'));
  await fallback;
  assert.equal(status.textContent, locale.manual);
  assert.equal(first.getAttribute('title'), 'Share link');
  assert.equal(doc.activeElement, field);
  reset();
});

test('can keep a previously revealed report after successful copy without opening a new field', async t => {
  const { writes, doc, status, first, field, reveal, copy, reset } = fixture(t);
  first.focus();
  const initial = copy('Sample', { retainManual: true });
  writes[0].resolve();
  await initial;
  assert.equal(reveal.hidden, true);

  const denied = copy('Sample', { retainManual: true });
  writes[1].reject(new Error('Denied'));
  await denied;
  assert.equal(reveal.hidden, false);
  assert.equal(doc.activeElement, field);
  assert.equal(field.value, 'Sample');

  const retry = copy('Sample', { retainManual: true });
  writes[2].resolve();
  await retry;
  assert.equal(reveal.hidden, false);
  assert.equal(doc.activeElement, field);
  assert.equal(field.value, 'Sample');
  assert.equal(status.dataset.copyState, 'copied');
  reset();
  assert.equal(reveal.hidden, true);
});
