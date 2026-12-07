import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCopyFeedback } from '../../../docs/tools/shared/copy-feedback.mjs';

function fixture(t, options) {
  const writes = [];
  const doc = { documentElement: { lang: 'en' } };
  const node = () => ({
    ownerDocument: doc, dataset: {}, attributes: new Map(), textContent: '',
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
