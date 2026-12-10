import { PRESETS, synthesize } from './tactile-voices.mjs';

const key = 'kannmu-ui-sound-muted';
const buffers = new Map();
const active = new Set();
let context, sessionMuted = false;
const materials = {
  button: 'silicone', navigate: 'wood', open: 'ceramic', close: 'silicone-release',
  toggle: 'switch', off: 'switch-release', step: 'stone', favorite: 'glass',
  copy: 'ceramic', paste: 'wood', delete: 'stone', download: 'metal', select: 'spring',
};
export function soundMuted() {
  try { return localStorage.getItem(key) === 'true'; } catch { return sessionMuted; }
}
export function setSoundMuted(muted) {
  sessionMuted = Boolean(muted);
  try { localStorage.setItem(key, String(sessionMuted)); } catch { /* In-memory preference. */ }
  if (muted) for (const voice of active) voice.stop();
  window.dispatchEvent(new Event('uisoundchange'));
}
export function playUISound(kind = 'copy') {
  if (soundMuted() || active.size >= 4) return;
  try {
    context ??= new (window.AudioContext || window.webkitAudioContext)({latencyHint: 'interactive'});
    if (context.state !== 'running') void context.resume().catch(() => {});
    const material = materials[kind] ?? 'silicone';
    const preset = PRESETS[material];
    if (!buffers.has(material)) buffers.set(material, synthesize(context, preset, 0x7f4a7c15 ^ (Object.keys(PRESETS).indexOf(material) + 1), 1, 1));
    const voice = context.createBufferSource(), gain = context.createGain();
    voice.buffer = buffers.get(material);
    gain.gain.value = preset.gain * (kind === 'step' ? .075 : .14);
    voice.connect(gain).connect(context.destination);
    voice.onended = () => { active.delete(voice); voice.disconnect(); gain.disconnect(); };
    voice.start(); active.add(voice);
  } catch { /* Unavailable audio must never interrupt the control. */ }
}
