import { PRESETS, synthesize } from './tactile-voices.mjs';

const key = 'kannmu-ui-sound-muted';
const buffers = new Map();
const active = new Set();
let context, sessionMuted = false;
function audio() {
  if (!context) { const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return null; context = new Audio({ latencyHint: 'interactive' }); }
  return context;
}
function bufferFor(material) {
  if (buffers.has(material)) return buffers.get(material);
  const target = audio(); if (!target) return null;
  const preset = PRESETS[material];
  const buffer = synthesize(target, preset, 0x7f4a7c15 ^ (Object.keys(PRESETS).indexOf(material) + 1), 1, 1);
  buffers.set(material, buffer); return buffer;
}
export function warmUISound(kind = 'button') {
  if (soundMuted()) return;
  try { bufferFor(materials[kind] ?? 'silicone'); } catch { /* Buffer warming is opportunistic. */ }
}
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
    const target = audio();
    if (!target) return;
    const material = materials[kind] ?? 'silicone';
    const preset = PRESETS[material], buffer = bufferFor(material);
    if (!buffer) return;
    if (target.state !== 'running') void target.resume().catch(() => {});
    const voice = target.createBufferSource(), gain = target.createGain();
    voice.buffer = buffer;
    gain.gain.value = preset.gain * (kind === 'step' ? .0975 : .182);
    voice.connect(gain).connect(target.destination);
    voice.onended = () => { active.delete(voice); voice.disconnect(); gain.disconnect(); };
    voice.start(); active.add(voice);
  } catch { /* Unavailable audio must never interrupt the control. */ }
}
