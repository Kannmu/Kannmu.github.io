import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindDialogDismiss } from '../../../public/tools/shared/dialog-events.mjs';

test('dialog closes by request, not by a click crossing the content boundary', () => {
  const dialog = new EventTarget(), button = new EventTarget(), controller = new AbortController();
  dialog.getBoundingClientRect = () => ({ left: 50, right: 400, top: 100, bottom: 600 });
  let requests = 0;
  bindDialogDismiss(dialog, () => { requests++; }, { button, signal: controller.signal });
  const send = (target, kind, x, y) => {
    const event = Object.assign(new Event(kind, { cancelable: true }), { clientX: x, clientY: y });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  send(dialog, 'pointerdown', 60, 200);
  assert.equal(send(dialog, 'click', 10, 10), false);
  send(dialog, 'pointerdown', 10, 10);
  assert.equal(send(dialog, 'click', 10, 10), true);
  send(dialog, 'pointerdown', 10, 10);
  send(dialog, 'pointercancel');
  assert.equal(send(dialog, 'click', 10, 10), false);
  assert.equal(send(button, 'click'), true);
  assert.equal(send(dialog, 'cancel'), true);
  assert.equal(requests, 3);
  controller.abort();
  assert.equal(send(dialog, 'cancel'), false);
  assert.equal(send(button, 'click'), false);
  assert.equal(requests, 3);
});
