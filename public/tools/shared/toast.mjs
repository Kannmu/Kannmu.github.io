/** One reusable, replacement-based status toast for compact tool feedback. */
export function createToast(element, { duration = 2200 } = {}) {
  let timer = 0;
  const show = (content, { persistent = false, tone = 'neutral' } = {}) => {
    clearTimeout(timer);
    element.replaceChildren();
    if (content instanceof Node) element.append(content);
    else element.textContent = String(content ?? '');
    element.dataset.tone = tone;
    element.hidden = !content;
    if (content && !persistent) timer = setTimeout(() => { element.hidden = true; }, duration);
  };
  return { show, clear: () => show(''), destroy: () => { clearTimeout(timer); element.hidden = true; } };
}
