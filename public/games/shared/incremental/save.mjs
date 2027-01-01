import { gameStorageKey } from '../game-storage.mjs';

export const MAX_SAVE_LENGTH = 256 * 1024;
const format = 'kannmu-incremental';
const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;
const timestamp = value => Number.isSafeInteger(value) && value >= 0;
const fail = reason => ({ ok: false, reason });

export function createSaveStore({ id, version, validate, migrations = {}, storage }) {
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || !timestamp(version) || version < 1 || typeof validate !== 'function') {
    throw new TypeError('A game ID, positive schema version and state validator are required');
  }
  const key = gameStorageKey(id, 'save');
  const backend = () => storage ?? globalThis.localStorage;
  let observed;
  let protectedReason;

  function valid(state) {
    try { return record(state) && validate(state) === true; }
    catch { return false; }
  }

  function decode(text) {
    if (typeof text !== 'string') return fail('invalid');
    if (text.length > MAX_SAVE_LENGTH) return fail('too-large');
    let data;
    try { data = JSON.parse(text); }
    catch { return fail('invalid'); }
    if (!record(data) || data.format !== format) return fail('invalid');
    if (data.game !== id) return fail('wrong-game');
    if (!timestamp(data.version) || data.version < 1 || !timestamp(data.savedAt) || !record(data.state)) return fail('invalid');
    if (data.version > version) return fail('future-version');
    let state = data.state;
    for (let v = data.version; v < version; v++) {
      if (!Object.hasOwn(migrations, v) || typeof migrations[v] !== 'function') return fail('migration');
      try { state = migrations[v](state); }
      catch { return fail('migration'); }
      if (!record(state)) return fail('migration');
    }
    return valid(state) ? { ok: true, state, savedAt: data.savedAt, migrated: data.version !== version } : fail('invalid-state');
  }

  function encode(state, savedAt) {
    if (!valid(state) || !timestamp(savedAt)) return fail('invalid-state');
    let text;
    try {
      text = JSON.stringify({ format, game: id, version, savedAt, state }, (_, value) => {
        if (value === null || ['boolean', 'string'].includes(typeof value) || Number.isFinite(value)
          || Array.isArray(value) || record(value)) return value;
        throw new TypeError('Save state must be JSON data');
      });
    } catch { return fail('invalid-state'); }
    if (text.length > MAX_SAVE_LENGTH) return fail('too-large');
    return valid(JSON.parse(text).state) ? { ok: true, text } : fail('invalid-state');
  }

  function load() {
    try { observed = backend().getItem(key); }
    catch { return fail('storage'); }
    const result = observed === null ? { ok: true, state: null } : decode(observed);
    protectedReason = result.ok ? undefined : result.reason;
    return result;
  }

  // Best-effort stale-tab guard. localStorage has no atomic compare-and-swap.
  function write(state, savedAt, { replace = false } = {}) {
    if (protectedReason && !replace) return fail(protectedReason);
    const result = encode(state, savedAt);
    if (!result.ok) return result;
    try {
      const target = backend();
      // If the initial read failed, retry only on an empty key. Never replace an unseen save.
      if (target.getItem(key) !== (observed ?? null)) return fail('conflict');
      target.setItem(key, result.text);
    } catch { return fail('storage'); }
    observed = result.text;
    protectedReason = undefined;
    return { ok: true };
  }

  return Object.freeze({ key, load, encode, decode, write });
}
