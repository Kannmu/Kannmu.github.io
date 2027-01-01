import { PRESETS, synthesize } from './tactile-voices.mjs';

const key = 'kannmu-ui-sound-muted';
const buffers = new Map();
const active = new Set();
const materials = {
  button: 'silicone', navigate: 'wood', open: 'ceramic', close: 'silicone-release',
  toggle: 'switch', off: 'switch-release', step: 'stone', favorite: 'glass', unfavorite: 'spring',
  copy: 'ceramic', paste: 'silicone-release', delete: 'wood', restore: 'spring', duplicate: 'silicone',
  download: 'metal', select: 'spring',
};
let context, activated = false, resuming, sequence = 0;

function audio() {
  if (!activated && !navigator.userActivation?.hasBeenActive) return null;
  if (!context) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    context = new Audio({ latencyHint: 'interactive' });
  }
  return context;
}

function ready(target) {
  return resuming ??= target.resume().finally(() => { resuming = undefined; });
}

function bufferFor(target, material) {
  if (buffers.has(material)) return buffers.get(material);
  const buffer = synthesize(target, PRESETS[material], 0x7f4a7c15 ^ (Object.keys(PRESETS).indexOf(material) + 1), 1, 1);
  buffers.set(material, buffer);
  return buffer;
}

export function soundMuted() {
  const button = document.querySelector('[data-site-sound]:not([hidden])');
  if (button) return button.getAttribute('aria-pressed') === 'false';
  try { return localStorage.getItem(key) === 'true'; } catch { return false; }
}

// Prime playback within a real gesture, so async clipboard/IndexedDB success
// can play even after transient activation has ended. Never unlock on hover.
function unlock(event) {
  if (document.documentElement.hasAttribute('data-article-frame')) return;
  if (context?.state === 'running' || resuming) return;
  if (event.type === 'pointerdown' && (event.pointerType !== 'mouse' || event.button !== 0)) return;
  if (!event.isTrusted || event.key === 'Escape' || soundMuted()) return;
  activated = true;
  try {
    const target = audio();
    if (target && target.state !== 'running') void ready(target).catch(() => {});
  } catch { /* Audio is optional. */ }
}
for (const type of ['pointerdown', 'pointerup', 'keydown', 'click']) window.addEventListener(type, unlock, { capture: true, passive: true });

export function warmUISound(kind = 'button') {
  if (context?.state !== 'running' || soundMuted()) return;
  try { bufferFor(context, materials[kind] ?? 'silicone'); } catch { /* Opportunistic. */ }
}

window.addEventListener('uisoundchange', () => {
  if (!soundMuted()) return;
  sequence++;
  for (const voice of active) try { voice.stop(); } catch { /* Already ended. */ }
});

export function playUISound(kind = 'copy') {
  if (soundMuted() || active.size >= 4) return;
  try {
    const target = audio();
    if (!target) return;
    const stamp = ++sequence;
    const material = materials[kind] ?? 'silicone';
    const play = () => {
      if (stamp !== sequence || soundMuted() || active.size >= 4) return;
      const voice = target.createBufferSource(), gain = target.createGain();
      voice.buffer = bufferFor(target, material);
      gain.gain.value = PRESETS[material].gain * (kind === 'step' ? .0975 : .16);
      voice.connect(gain).connect(target.destination);
      voice.onended = () => { active.delete(voice); voice.disconnect(); gain.disconnect(); };
      voice.start(); active.add(voice);
    };
    if (target.state === 'running') play();
    else void ready(target).then(play).catch(() => {});
  } catch { /* Unavailable audio must never interrupt the control. */ }
}
