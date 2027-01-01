import assert from 'node:assert/strict';
import test from 'node:test';
import { createIncrementalGame } from '../public/games/shared/incremental/engine.mjs';
import { createSaveStore, MAX_SAVE_LENGTH } from '../public/games/shared/incremental/save.mjs';
import { formatNumber } from '../public/games/shared/incremental/format.mjs';
import { createAchievements } from '../public/games/shared/incremental/progress.mjs';

function memory() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, text) => data.set(key, text) };
}
function clock() {
  let mono = 0, wall = 10_000, id = 0;
  const frames = new Map();
  const document = Object.assign(new EventTarget(), { hidden: false });
  const window = new EventTarget();
  return {
    document, window,
    wallNow: () => wall, monotonicNow: () => mono,
    requestFrame(fn) { frames.set(++id, fn); return id; }, cancelFrame: id => frames.delete(id),
    frameCount: () => frames.size,
    elapse(ms, { active = ms, frame = true } = {}) {
      wall += ms;
      mono += active;
      if (!frame) return;
      const queued = [...frames.values()];
      frames.clear();
      for (const callback of queued) callback();
    },
    hide(hidden) { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); },
    page(type) { window.dispatchEvent(new Event(type)); },
  };
}
const valid = s => Number.isFinite(s.coins) && s.coins >= 0 && Number.isFinite(s.rate) && s.rate >= 0;
const defaults = { id: 'seed-mill', version: 1, validate: valid };
const seed = { coins: 0, rate: 1 };
function game({ storage = memory(), platform = clock(), ...options } = {}) {
  return { storage, platform, engine: createIncrementalGame({ ...defaults, storage, platform,
    createState: () => ({ ...seed }), advance: (s, t) => ({ ...s, coins: s.coins + t * s.rate }), ...options }) };
}
const load = storage => createSaveStore({ ...defaults, storage }).load();

// Time is fully deterministic: no sleep, real browser clock or global localStorage.
test('rAF batches foreground work, autosaves and settles the old rate before actions', () => {
  const { engine, platform, storage } = game({ autosaveMs: 300 });
  engine.start();
  engine.start();
  assert.equal(platform.frameCount(), 1);
  platform.elapse(50);
  assert.equal(engine.getState().coins, 0);
  engine.act(s => ({ ...s, rate: 2 }));
  assert.equal(engine.getState().coins, .05);
  platform.elapse(250);
  assert.equal(load(storage).state.coins, .55);
  engine.dispose();
  assert.equal(platform.frameCount(), 0);
  assert.throws(() => engine.start(), /disposed/);
});

test('reload, tab visibility and bfcache use one capped wall-time settlement per gap', () => {
  const seen = [];
  const { engine, platform, storage } = game({ maxOfflineSeconds: 3 });
  engine.start();
  platform.elapse(500, { frame: false });
  platform.hide(true);
  platform.page('pagehide');
  assert.equal(platform.frameCount(), 0);
  assert.equal(load(storage).state.coins, .5);
  assert.equal(engine.save().reason, 'inactive');
  assert.equal(engine.act(() => assert.fail()), false);
  platform.elapse(12_000, { active: 0 });
  platform.hide(false);
  assert.equal(engine.getState().coins, .5); // pageshow must clear the pagehide gate
  platform.page('pageshow');
  platform.page('pageshow');
  assert.equal(engine.getState().coins, 3.5);
  assert.equal(load(storage).savedAt, platform.wallNow());
  engine.dispose();
  platform.elapse(2000, { active: 0 });
  const next = game({ platform, storage, onChange: change => seen.push(change) }).engine;
  next.start();
  assert.equal(next.getState().coins, 5.5);
  assert.equal(seen[0].seconds, 2);
  assert.equal(load(storage).state.coins, 5.5);
  next.dispose();
});

test('background boot, wall-clock rollback and long foreground gaps do not double count', () => {
  const seen = [];
  const { engine, storage, platform } = game({ maxOfflineSeconds: 2, onChange: change => seen.push(change) });
  platform.hide(true);
  engine.start();
  assert.equal(platform.frameCount(), 0);
  platform.elapse(1500, { active: 0 });
  platform.hide(false);
  assert.equal(engine.getState().coins, 1.5);
  platform.elapse(4000);
  assert.equal(engine.getState().coins, 3.5);
  assert.equal(seen.at(-1).reason, 'offline');
  platform.hide(true);
  const savedAt = load(storage).savedAt;
  platform.elapse(-6000, { active: 0 });
  platform.hide(false);
  assert.equal(engine.getState().coins, 3.5);
  engine.save();
  assert.equal(load(storage).savedAt, savedAt);
  engine.dispose();
});

test('save validates migrations, game ID, versions, size and JSON-safe state', () => {
  const storage = memory();
  const old = createSaveStore({ ...defaults, storage });
  assert.equal(old.key, 'kannmu-games:seed-mill:save');
  assert.ok(old.write(seed, 45).ok);
  const updated = createSaveStore({ ...defaults, storage, version: 3, migrations: {
    1: s => ({ ...s, coins: s.coins + 2 }), 2: s => ({ ...s, coins: s.coins * 3 }),
  } });
  assert.deepEqual(updated.load(), { ok: true, state: { coins: 6, rate: 1 }, savedAt: 45, migrated: true });
  assert.equal(createSaveStore({ ...defaults, storage, version: 3 }).load().reason, 'migration');
  assert.equal(createSaveStore({ ...defaults, storage, version: 2, migrations: { 1: () => { throw new Error(); } } }).load().reason, 'migration');
  const text = updated.encode(seed, 45).text;
  assert.equal(old.decode(text).reason, 'future-version');
  assert.equal(updated.decode(text.replace('seed-mill', 'orbit-foundry')).reason, 'wrong-game');
  assert.equal(updated.decode('{broken').reason, 'invalid');
  assert.equal(updated.decode(text.replace('"rate":1', '"rate":-1')).reason, 'invalid-state');
  assert.equal(updated.decode(' '.repeat(MAX_SAVE_LENGTH + 1)).reason, 'too-large');
  assert.equal(updated.encode({ ...seed, extra: Infinity }, 0).reason, 'invalid-state');
  assert.equal(updated.encode({ ...seed, extra: 1n }, 0).reason, 'invalid-state');
  assert.equal(updated.encode({ ...seed, extra: 'x'.repeat(MAX_SAVE_LENGTH) }, 0).reason, 'too-large');
});

test('bad local data is preserved, imports rebase time, failed imports leave live state untouched', () => {
  const errors = [];
  const { engine, storage, platform } = game({ onSaveError: error => errors.push(error.reason) });
  storage.setItem(engine.key, '{broken');
  engine.start();
  engine.save();
  assert.deepEqual(errors, ['invalid', 'invalid']);
  assert.equal(storage.getItem(engine.key), '{broken');
  assert.equal(engine.importSave('broken').reason, 'invalid');
  assert.deepEqual(engine.getState(), seed);
  const archive = createSaveStore(defaults).encode({ coins: 9, rate: 3 }, 1).text;
  assert.ok(engine.importSave(archive).ok);
  assert.equal(engine.getState().coins, 9);
  assert.equal(load(storage).savedAt, platform.wallNow());
  platform.elapse(250);
  assert.equal(createSaveStore(defaults).decode(engine.exportSave().text).state.coins, 9.75);
  assert.equal(load(storage).state.coins, 9);
  assert.ok(engine.reset().ok);
  assert.deepEqual(load(storage).state, seed);
  engine.dispose();
});

test('stale tabs cannot autosave, import or reset over another writer', () => {
  const first = game();
  const other = game({ storage: first.storage }).engine;
  first.engine.start();
  other.start();
  first.engine.act(s => ({ ...s, coins: 12 }));
  assert.ok(first.engine.save().ok);
  assert.equal(other.save().reason, 'conflict');
  assert.equal(other.reset().reason, 'conflict');
  assert.equal(other.importSave(first.engine.exportSave().text).reason, 'conflict');
  assert.equal(load(first.storage).state.coins, 12);
});

test('storage outage falls back to memory without risking an unseen save on recovery', () => {
  const data = memory();
  const archive = createSaveStore({ ...defaults, storage: data });
  archive.write({ ...seed, coins: 55 }, 1);
  let blocked = true;
  const storage = { getItem(key) { if (blocked) throw new Error(); return data.getItem(key); }, setItem() { throw new Error(); } };
  const { engine } = game({ storage });
  engine.start();
  assert.equal(engine.save().reason, 'storage');
  blocked = false;
  assert.equal(engine.reset().reason, 'conflict');
  assert.equal(load(data).state.coins, 55);
  const writableRead = game({ storage: { getItem: () => null, setItem() { throw new Error('quota'); } } }).engine;
  writableRead.start();
  writableRead.act(s => ({ ...s, coins: 5 }));
  assert.equal(writableRead.reset().reason, 'storage');
  assert.equal(writableRead.getState().coins, 5);
});

test('formats compact thresholds, scientific notation, tiny signed values and BigInt', () => {
  const cases = [[0, '0'], [-0, '0'], [12.345, '12.35'], [999.999, '1K'], [-1500, '-1.5K'],
    [999_995, '1M'], [2e6, '2M'], [3e9, '3B'], [4.5e12, '4.5T'], [999_999_999_999_999n, '1e15'],
    [1.234e24, '1.23e24'], [10n ** 400n, '1e400'], [Number.MIN_VALUE, '5e-324'],
    [-0.00001234, '-1.23e-5'], [Number.MAX_VALUE, '1.8e308'], [NaN, '—'], [Infinity, '—']];
  for (const [value, expected] of cases) assert.equal(formatNumber(value), expected);
  assert.equal(formatNumber(1345, { locale: 'zh-CN', decimals: 1 }), '1.3K');
  assert.throws(() => formatNumber('123'), TypeError);
});

test('achievement timestamps are stable, including zero and unknown IDs from older saves', () => {
  const rules = createAchievements([{ id: 'first', test: s => s.coins >= 1 }, { id: 'second', test: s => s.coins >= 10 }]);
  const old = { retired: 50 };
  const result = rules.evaluate({ coins: 1 }, old, 0);
  assert.deepEqual(result, { unlocked: { retired: 50, first: 0 }, gained: ['first'] });
  assert.deepEqual(old, { retired: 50 });
  assert.equal(rules.evaluate({ coins: 2 }, result.unlocked, 12).unlocked, result.unlocked);
  assert.deepEqual(rules.list(result.unlocked), [{ id: 'first', unlockedAt: 0 }, { id: 'second', unlockedAt: null }]);
  assert.throws(() => createAchievements([{ id: 'x', test() {} }, { id: 'x', test() {} }]), TypeError);
});
