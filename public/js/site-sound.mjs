import { playUISound, setSoundMuted, soundMuted, warmUISound } from './ui-sound.mjs';

const toggle = '[data-site-sound]';
const selector = 'a[href],button,summary,input,select,[role="button"],[role="tab"],[role="switch"]';
// These workspaces already sonify gestures or use the microphone or audio output.
const ownsAudio = /^\/(?:tools|games)\/(?:tactile-field|kannmu-stash|spatial-soundfield|screen-recorder|umh-demo|umh-display|kannmu-world|kannmu-dial|kannmu-skylight)\//.test(location.pathname);
function control(event) {
  if (!event.isTrusted || document.hidden) return;
  const element = event.target?.closest?.(selector);
  if (!element || element.closest(':disabled,[aria-disabled="true"],[inert]')) return;
  if (ownsAudio && !element.closest('.kt-header,.kt-footer,.tool-guide')) return;
  return element;
}
function kindFor(el) {
  if (el.matches('input[type="range"]')) return 'step';
  if (el.matches('select,input[type="checkbox"],input[type="radio"],input[type="file"],input[type="color"]')) return 'select';
  if (el.matches('a[href]')) return el.hasAttribute('download') ? 'download' : 'navigate';
  if (el.matches('[data-directory-favorite],[data-favorite-remove]')) return 'favorite';
  if (el.matches('summary')) return el.parentElement.open ? 'close' : 'open';
  if (el.hasAttribute('aria-expanded')) return el.getAttribute('aria-expanded') === 'true' ? 'close' : 'open';
  if (el.matches('[aria-pressed],[role="switch"],[role="tab"]')) return 'toggle';
  return 'button';
}
window.addEventListener('pointerover', event => { const el = control(event); if (el) warmUISound(kindFor(el)); }, {passive:true});
window.addEventListener('focusin', event => { const el = control(event); if (el) warmUISound(kindFor(el)); }, {passive:true});
function sync() {
  for (const button of document.querySelectorAll(toggle)) {
    button.hidden = false;
    button.setAttribute('aria-pressed', String(!soundMuted()));
  }
}
sync();
window.addEventListener('storage', sync);
window.addEventListener('pageshow', sync);
window.addEventListener('uisoundchange', sync);
// Start navigation feedback while the current document is still audible.
let pressedLink;
window.addEventListener('pointerdown', event => {
  pressedLink = null;
  const el = control(event);
  if (el?.matches('a[href]') && event.pointerType === 'mouse' && event.button === 0) {
    pressedLink = el;
    playUISound(el.hasAttribute('download') ? 'download' : 'navigate');
  }
}, true);
window.addEventListener('pointerup', event => {
  const el = control(event);
  if (event.pointerType !== 'mouse' && el?.matches('a[href]') && event.button === 0) {
    pressedLink = el;
    playUISound(el.hasAttribute('download') ? 'download' : 'navigate');
  }
}, true);
window.addEventListener('click', event => {
  const el = control(event);
  if (!el) return;
  if (el.matches(toggle)) {
    setSoundMuted(!soundMuted());
    if (!soundMuted()) playUISound('toggle');
  } else if (el.matches('input:not([type="button"]):not([type="submit"]),select')) return;
  else if (el.matches('a')) {
    if (el !== pressedLink || !event.detail) playUISound(el.hasAttribute('download') ? 'download' : 'navigate');
  } else if (el.matches('[data-directory-favorite],[data-favorite-remove]')) playUISound('favorite');
  else if (el.matches('summary')) playUISound(el.parentElement.open ? 'close' : 'open');
  else if (el.hasAttribute('aria-expanded')) playUISound(el.getAttribute('aria-expanded') === 'true' ? 'close' : 'open');
  else if (el.matches('[aria-pressed],[role="switch"],[role="tab"]')) playUISound('toggle');
  else playUISound('button');
  pressedLink = null;
}, true);
window.addEventListener('change', event => {
  const el = control(event);
  if (el?.matches('select,input[type="file"],input[type="color"],input[type="date"]')) playUISound('select');
  else if (el?.matches('input[type="checkbox"],input[type="radio"]')) playUISound(el.checked ? 'toggle' : 'off');
}, true);
let lastTick = -Infinity;
window.addEventListener('input', event => {
  if (control(event)?.matches('input[type="range"]') && performance.now() - lastTick > 85) {
    lastTick = performance.now(); playUISound('step');
  }
}, true);
