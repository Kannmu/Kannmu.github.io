const key = 'kannmu-ui-sound-muted';
let context;
export function soundMuted() { try { return localStorage.getItem(key) === 'true'; } catch { return true; } }
export function setSoundMuted(muted) { try { localStorage.setItem(key, String(Boolean(muted))); } catch { /* Session-only fallback. */ } }
export function playUISound(kind = 'copy') {
  if (soundMuted()) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume().catch(() => {});
    const now = context.currentTime, oscillator = context.createOscillator(), gain = context.createGain();
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(kind === 'delete' ? 220 : kind === 'favorite' ? 680 : 520, now);
    if (kind === 'favorite') oscillator.frequency.exponentialRampToValueAtTime(900, now + .07);
    gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(.03, now + .012); gain.gain.exponentialRampToValueAtTime(.0001, now + .11);
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(now); oscillator.stop(now + .12);
  } catch { /* Audio is optional and never interrupts the action. */ }
}
