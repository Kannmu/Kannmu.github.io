import { createSaveStore } from './save.mjs';

const browser = () => ({
  wallNow: () => Date.now(), monotonicNow: () => performance.now(),
  requestFrame: callback => requestAnimationFrame(callback), cancelFrame: handle => cancelAnimationFrame(handle),
  document: globalThis.document, window: globalThis.window,
});

export function createIncrementalGame({
  id, version, createState, validate, migrations, advance, storage,
  tickMs = 100, autosaveMs = 15_000, maxOfflineSeconds = 8 * 3600, frameGapMs = 1000,
  onChange = () => {}, onSaveError = () => {}, platform = browser(),
}) {
  if (![createState, validate, advance, onChange, onSaveError].every(fn => typeof fn === 'function')
    || ![tickMs, autosaveMs, frameGapMs, maxOfflineSeconds].every(Number.isFinite)
    || tickMs <= 0 || autosaveMs <= 0 || frameGapMs < tickMs || maxOfflineSeconds < 0) {
    throw new TypeError('Invalid incremental engine configuration');
  }
  const store = createSaveStore({ id, version, validate, migrations, storage });
  const doc = platform.document;
  const win = platform.window;
  let state, lastMono, lastWall, nextSave;
  let started = false, suspended = false, disposed = false, frame;
  let pageHidden = false;

  function notify(reason, seconds = 0) { onChange({ state, reason, seconds }); }

  function simulate(seconds, offline) {
    const applied = offline ? Math.min(seconds, maxOfflineSeconds) : seconds;
    if (applied > 0) state = advance(state, applied, { offline });
    return applied;
  }

  function tick(force = false) {
    const now = platform.monotonicNow();
    const ms = Math.max(0, now - lastMono);
    if (!force && ms < tickMs) return;
    lastMono = now;
    lastWall = Math.max(lastWall, platform.wallNow());
    const offline = ms > frameGapMs;
    const seconds = simulate(ms / 1000, offline);
    if (seconds > 0) notify(offline ? 'offline' : 'tick', seconds);
  }

  function persist() {
    nextSave = platform.monotonicNow() + autosaveMs;
    const result = store.write(state, lastWall);
    if (!result.ok) onSaveError(result);
    return result;
  }

  function onFrame() {
    frame = undefined;
    if (!active()) return;
    tick();
    if (!active()) return;
    if (platform.monotonicNow() >= nextSave) save();
    schedule();
  }

  function active() { return started && !disposed && !suspended; }
  function schedule() {
    if (active() && frame === undefined) frame = platform.requestFrame(onFrame);
  }
  function cancel() {
    if (frame !== undefined) platform.cancelFrame(frame);
    frame = undefined;
  }

  function suspend() {
    if (!active()) return;
    cancel();
    tick(true);
    if (!active()) return;
    suspended = true;
    persist();
  }

  function wake() {
    if (!started || disposed || !suspended || doc.hidden || pageHidden) return;
    const now = platform.wallNow();
    const elapsed = Math.max(0, now - lastWall) / 1000;
    lastWall = Math.max(now, lastWall);
    lastMono = platform.monotonicNow();
    suspended = false;
    const seconds = simulate(elapsed, true);
    if (elapsed > 0) persist();
    if (seconds > 0) notify('offline', seconds);
    schedule();
  }

  function visibility() { if (doc.hidden) suspend(); else wake(); }
  function pagehide() { pageHidden = true; suspend(); }
  function pageshow() { pageHidden = false; wake(); }

  function start() {
    if (disposed) throw new Error('Incremental engine was disposed');
    if (started) return;
    const now = platform.wallNow();
    lastMono = platform.monotonicNow();
    nextSave = lastMono + autosaveMs;
    const loaded = store.load();
    state = (loaded.ok && loaded.state) || createState();
    const savedAt = loaded.ok ? loaded.savedAt ?? now : now;
    lastWall = Math.max(savedAt, now);
    const seconds = simulate(Math.max(0, now - savedAt) / 1000, true);
    started = true;
    suspended = doc.hidden;
    doc.addEventListener('visibilitychange', visibility);
    win.addEventListener('pagehide', pagehide);
    win.addEventListener('pageshow', pageshow);
    if (!loaded.ok) onSaveError(loaded);
    else if (loaded.migrated || now > savedAt) persist();
    notify('start', seconds);
    schedule();
  }

  function save() {
    if (!active()) return { ok: false, reason: 'inactive' };
    tick(true);
    return persist();
  }

  function replace(next, reason) {
    const now = platform.wallNow();
    const result = store.write(next, now, { replace: true });
    if (!result.ok) { onSaveError(result); return result; }
    state = next;
    lastWall = now;
    lastMono = platform.monotonicNow();
    nextSave = lastMono + autosaveMs;
    notify(reason);
    return result;
  }

  return Object.freeze({
    key: store.key, start, save,
    getState: () => state,
    act(reducer) {
      if (!active()) return false;
      tick(true); // Settle production at the old rate before a purchase.
      state = reducer(state);
      notify('action');
      return true;
    },
    exportSave() {
      if (!active()) return { ok: false, reason: 'inactive' };
      tick(true);
      return store.encode(state, lastWall);
    },
    importSave(text) {
      if (!active()) return { ok: false, reason: 'inactive' };
      const result = store.decode(text);
      return result.ok ? replace(result.state, 'import') : result;
    },
    reset() {
      if (!active()) return { ok: false, reason: 'inactive' };
      return replace(createState(), 'reset');
    },
    dispose() {
      if (disposed) return;
      if (started) {
        suspend();
        doc.removeEventListener('visibilitychange', visibility);
        win.removeEventListener('pagehide', pagehide);
        win.removeEventListener('pageshow', pageshow);
      }
      disposed = true;
    },
  });
}
