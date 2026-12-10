import assert from 'node:assert/strict';
import test from 'node:test';
import { createDirectoryFavorites } from '../../../public/tools/shared/directory-favorites.mjs';

test('failed writes preserve additions and removals through cross-tab updates and retry', () => {
  const key = 'kannmu-directory-favorites';
  let data = ['tools:old'];
  let writable = false;
  const storage = {
    getItem: () => JSON.stringify(data),
    setItem(name, value) {
      assert.equal(name, key);
      if (!writable) throw new Error('Storage quota exceeded');
      data = JSON.parse(value);
    },
  };
  const events = new EventTarget();
  const store = createDirectoryFavorites({ storage, eventTarget: events });
  store.toggle('tools', 'old');
  store.toggle('tools', 'new');
  data.push('tools:other-tab');
  const announce = area => events.dispatchEvent(Object.assign(new Event('storage'), { key, storageArea: area }));
  announce({});
  assert.deepEqual(store.list('tools'), ['new']);
  announce(storage);
  assert.deepEqual(store.list('tools'), ['other-tab', 'new']);
  writable = true;
  store.toggle('games', 'castle');
  assert.deepEqual(data, ['tools:other-tab', 'tools:new', 'games:castle']);
  data = [];
  announce(storage);
  assert.deepEqual(store.list('tools'), []);
  store.destroy();
});
