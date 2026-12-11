/** Single replaceable toast, with an optional pausable action and a live region. */
export function createToast(element, { duration = 2100 } = {}) {
  element.classList.add('kt-toast');
  element.hidden = true;
  const message = element.ownerDocument.createElement('span');
  message.className = 'kt-toast-message'; message.setAttribute('aria-hidden', 'true');
  const live = element.ownerDocument.createElement('span');
  live.className = 'kt-toast-live'; live.setAttribute('role', 'status'); live.setAttribute('aria-atomic', 'true');
  element.before(live);
  const action = element.ownerDocument.createElement('button');
  action.type = 'button'; action.className = 'kt-toast-action';
  const progress = element.ownerDocument.createElement('span');
  progress.className = 'kt-toast-progress';
  progress.setAttribute('aria-hidden', 'true');
  element.replaceChildren(message, action, progress);
  const listeners = new AbortController();
  const signal = listeners.signal;
  let current, ends, left, timer, announcement, progressAnimation, hovering = false, focus = false;

  const remaining = () => !current ? 0 : timer === undefined ? left : Math.max(0, ends - performance.now());
  const clear = () => {
    clearTimeout(timer); timer = undefined;
    progressAnimation?.cancel(); progressAnimation = undefined;
    current = undefined;
    cancelAnimationFrame(announcement); live.textContent = '';
    element.hidden = true;
    element.setAttribute('aria-hidden', 'true');
    focus = hovering = false;
  };
  const pause = () => {
    if (!current?.action || timer === undefined) return;
    left = remaining(); clearTimeout(timer); timer = undefined;
    progressAnimation?.pause();
  };
  const resume = () => {
    if (!current || timer !== undefined || (current.action && (hovering || focus))) return;
    ends = performance.now() + left;
    timer = setTimeout(() => { const done = current.onExpire; clear(); done?.(); }, left);
    progressAnimation?.play();
  };
  const show = (text, options = {}) => {
    if (!text) { clear(); return; }
    const { action: choice, tone = 'neutral', duration: time = duration, total = time, onExpire } = options;
    clearTimeout(timer); timer = undefined;
    progressAnimation?.cancel(); progressAnimation = undefined;
    current = { action: choice, onExpire };
    left = time;
    message.textContent = text;
    if (live.parentNode !== element.parentNode) element.before(live);
    cancelAnimationFrame(announcement);
    announcement = requestAnimationFrame(() => {
      live.textContent = live.textContent === text ? `${text}\u00a0` : text;
    });
    element.dataset.tone = tone;
    element.hidden = false;
    element.removeAttribute('aria-hidden');
    if (choice?.name) action.dataset.action = choice.name; else delete action.dataset.action;
    action.hidden = !choice;
    action.textContent = choice?.label ?? '';
    progress.hidden = !choice;
    if (choice) {
      progress.style.transform = `scaleX(${time / total})`;
      progressAnimation = progress.animate([{ transform: `scaleX(${time / total})` }, { transform: 'scaleX(0)' }], { duration: time, fill: 'forwards' });
      progressAnimation.pause();
    }
    resume();
  };
  action.addEventListener('click', () => {
    const run = current?.action?.run;
    if (run) run();
  }, { signal });
  element.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') { hovering = true; pause(); } }, { signal });
  element.addEventListener('pointerleave', () => { hovering = false; resume(); }, { signal });
  element.addEventListener('focusin', () => { focus = true; pause(); }, { signal });
  element.addEventListener('focusout', event => { if (!element.contains(event.relatedTarget)) { focus = false; resume(); } }, { signal });
  const moveTo = parent => { if (parent && element.parentNode !== parent) parent.append(live, element); };
  return { show, clear, remaining, moveTo, destroy: () => { clear(); listeners.abort(); live.remove(); } };
}
