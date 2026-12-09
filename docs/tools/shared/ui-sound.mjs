const key = 'kannmu-ui-sound-muted';
const channelName = 'kannmu-ui-sound';
let context;
let muted = readMuted();
let channel;

function readMuted() {
  try { return globalThis.localStorage?.getItem(key) === 'true'; }
  catch { return false; }
}

function ensureChannel() {
  if (channel || typeof globalThis.BroadcastChannel !== 'function') return channel;
  try {
    channel = new globalThis.BroadcastChannel(channelName);
    channel.addEventListener('message', event => {
      if (event.data?.type !== 'muted') return;
      applyMuted(event.data.value, { persist: false, broadcast: false });
    });
  } catch { channel = null; }
  return channel;
}

function notify() {
  try {
    globalThis.dispatchEvent?.(new CustomEvent('kannmu:ui-sound', {
      detail: Object.freeze({ muted }),
    }));
  } catch { /* Custom events are optional in non-browser runtimes. */ }
}

function applyMuted(value, { persist = true, broadcast = true } = {}) {
  const next = Boolean(value);
  const changed = muted !== next;
  muted = next;
  if (persist) {
    try { globalThis.localStorage?.setItem(key, String(next)); }
    catch { /* Session-only fallback when storage is unavailable. */ }
  }
  if (broadcast) {
    ensureChannel()?.postMessage({ type: 'muted', value: next });
  }
  if (changed) notify();
  return muted;
}

function applyExternal(value) {
  const next = Boolean(value);
  if (muted === next) return;
  muted = next;
  notify();
}

if (typeof globalThis.addEventListener === 'function') {
  globalThis.addEventListener('storage', event => {
    if (event.key === key) applyExternal(event.newValue === 'true');
    else if (event.key === null) applyExternal(false);
  });
}

export function soundMuted() { return muted; }

export function setSoundMuted(value) {
  return applyMuted(value);
}

export function playUISound(kind = 'copy') {
  if (soundMuted()) return false;
  try {
    context ??= new globalThis.AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const frequency = kind === 'delete' ? 220 : kind === 'favorite' ? 680 : kind === 'toggle' ? 460 : kind === 'click' ? 410 : 520;
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, now);
    if (kind === 'favorite') oscillator.frequency.exponentialRampToValueAtTime(900, now + .07);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.03, now + .012);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .11);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(now);
    oscillator.stop(now + .12);
    return true;
  } catch { /* Audio is optional and never interrupts the action. */
    return false;
  }
}

function isDisabled(control) {
  return control.disabled || control.getAttribute('aria-disabled') === 'true';
}

function inScope(root, control) {
  return root === globalThis.document || root.contains(control);
}

/**
 * Bind the shared site mute controls. `aria-pressed=true` means sounds are on.
 * The state is persisted under the historical key and mirrored to other tabs.
 */
export function bindSoundToggles(root = globalThis.document, { selector = '[data-site-sound-toggle]' } = {}) {
  if (!root?.querySelectorAll) return () => {};
  const toggles = [...root.querySelectorAll(selector)];
  const bound = [];
  const update = () => {
    for (const toggle of toggles) {
      toggle.hidden = false;
      toggle.setAttribute('aria-pressed', String(!soundMuted()));
      toggle.dataset.soundMuted = String(soundMuted());
    }
  };
  const onClick = event => {
    const toggle = event.currentTarget;
    if (isDisabled(toggle)) return;
    const nextMuted = !soundMuted();
    setSoundMuted(nextMuted);
    if (!nextMuted) playUISound('toggle');
  };
  for (const toggle of toggles) {
    if (toggle.dataset.uiSoundToggleBound === 'true') continue;
    toggle.dataset.uiSoundToggleBound = 'true';
    toggle.addEventListener('click', onClick);
    bound.push(toggle);
  }
  update();
  const onChange = () => update();
  globalThis.addEventListener?.('kannmu:ui-sound', onChange);
  return () => {
    for (const toggle of bound) {
      toggle.removeEventListener('click', onClick);
      delete toggle.dataset.uiSoundToggleBound;
    }
    globalThis.removeEventListener?.('kannmu:ui-sound', onChange);
  };
}

/**
 * Add a small mechanical feedback sound to ordinary controls by delegation.
 * Use `data-ui-sound="off"` on a control (or ancestor) to opt out; controls
 * with their own explicit sound should opt out to avoid duplicate feedback.
 */
export function bindMechanicalClickSounds(root = globalThis.document, {
  selector = 'button:not([disabled]), [role="button"], summary, a[href]',
} = {}) {
  if (!root?.addEventListener) return () => {};
  const onClick = event => {
    if (event.defaultPrevented) return;
    const target = event.target?.closest?.(selector);
    if (!target || !inScope(root, target) || isDisabled(target) || target.closest('[data-ui-sound="off"]')) return;
    if (target.matches('[data-site-sound-toggle]')) return;
    playUISound(target.dataset.uiSound || 'click');
  };
  root.addEventListener('click', onClick);
  return () => root.removeEventListener('click', onClick);
}

if (typeof globalThis.document !== 'undefined') ensureChannel();
