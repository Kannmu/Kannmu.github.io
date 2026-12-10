import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindFileDrop, bindFilePicker } from '../../../public/tools/shared/file-intake.mjs';

function drag(zone, type, transfer) {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer: transfer });
  zone.dispatchEvent(event);
  return event.defaultPrevented;
}

function dropFixture(options) {
  const zone = Object.assign(new EventTarget(), { dataset: {} });
  const batches = [];
  bindFileDrop(zone, files => {
    assert.equal(zone.dataset.drag, undefined, 'clear the hover before processing');
    batches.push(files);
  }, options);
  return { zone, batches };
}

test('native picker triggers stay synchronous and dispatch a snapshot before repeat selection', () => {
  const controller = new AbortController();
  const first = new EventTarget();
  const more = new EventTarget();
  const input = new EventTarget();
  let clicks = 0;
  let value;
  const files = [];
  const photograph = { name: '山.webp', webkitRelativePath: 'album/山.webp' };
  Object.defineProperties(input, {
    click: { value: () => clicks++ },
    files: { get: () => files },
    value: { get: () => value, set: (next) => { value = next; files.length = 0; } },
  });
  const batches = [];
  bindFilePicker(input, (batch) => { assert.equal(input.value, ''); batches.push(batch); },
    { triggers: [first, more], signal: controller.signal });
  first.dispatchEvent(new Event('click'));
  more.dispatchEvent(new Event('click'));
  assert.equal(clicks, 2);
  input.dispatchEvent(new Event('change'));
  for (let i = 0; i < 2; i++) {
    value = 'C:\\fakepath\\山.webp';
    files.push(photograph);
    input.dispatchEvent(new Event('change'));
  }
  assert.deepEqual(batches, [[photograph], [photograph]]);
  assert.notStrictEqual(batches[0], batches[1]);
  assert.strictEqual(batches[0][0], photograph);
  controller.abort();
  more.dispatchEvent(new Event('click'));
  files.push(photograph);
  input.dispatchEvent(new Event('change'));
  assert.equal(clicks, 2);
  assert.equal(batches.length, 2);
});

test('handles only file drags and keeps state through nesting without reading protected FileList', () => {
  const { zone } = dropFixture({ activeValue: 'active', dropEffect: 'copy' });
  const files = { types: { 0: 'Files', length: 1 }, dropEffect: 'none', get files() { assert.fail('drag metadata is protected'); } };
  assert.equal(drag(zone, 'dragenter', null), false);
  assert.equal(drag(zone, 'dragover', { types: ['text/plain'] }), false);
  assert.equal(drag(zone, 'drop', { types: ['text/plain'], files: [] }), false);
  assert.equal(drag(zone, 'dragenter', files), true);
  assert.equal(drag(zone, 'dragenter', files), true);
  assert.equal(zone.dataset.drag, 'active');
  drag(zone, 'dragleave', null);
  assert.equal(zone.dataset.drag, 'active');
  assert.equal(drag(zone, 'dragover', files), true);
  assert.equal(files.dropEffect, 'copy');
  drag(zone, 'dragleave', null);
  drag(zone, 'dragleave', null);
  assert.equal(zone.dataset.drag, undefined);
  drag(zone, 'dragenter', files);
  assert.equal(zone.dataset.drag, 'active');
});

test('empty file drops reset hover and actual FileList wins when the types list is missing', () => {
  const { zone, batches } = dropFixture();
  const transfer = { types: ['Files'], files: [], dropEffect: 'move' };
  assert.equal(drag(zone, 'dragenter', transfer), true);
  assert.equal(zone.dataset.drag, '');
  assert.equal(drag(zone, 'dragover', transfer), true);
  assert.equal(transfer.dropEffect, 'move');
  assert.equal(drag(zone, 'drop', transfer), true);
  assert.equal(zone.dataset.drag, undefined);
  assert.equal(batches.length, 0);
  drag(zone, 'dragenter', transfer);
  assert.equal(drag(zone, 'drop', null), false);
  assert.equal(zone.dataset.drag, undefined);
  const file = { name: 'photo.jpg' };
  const list = [file];
  assert.equal(drag(zone, 'drop', { files: list }), true);
  list.length = 0;
  assert.deepEqual(batches, [[file]]);
});

test('abort clears the drop highlight and detaches events without processing late drops', () => {
  const controller = new AbortController();
  const { zone, batches } = dropFixture({ signal: controller.signal });
  const transfer = { types: ['Files'], files: [{ name: 'image.png' }] };
  drag(zone, 'dragenter', transfer);
  assert.equal(zone.dataset.drag, '');
  controller.abort();
  assert.equal(zone.dataset.drag, undefined);
  assert.equal(drag(zone, 'drop', transfer), false);
  assert.equal(drag(zone, 'dragenter', transfer), false);
  assert.equal(batches.length, 0);
  const alreadyAborted = dropFixture({ signal: controller.signal });
  assert.equal(drag(alreadyAborted.zone, 'drop', transfer), false);
});
