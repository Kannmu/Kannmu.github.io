import { copyText } from './browser-utils.mjs';

const linkMessages = {
  en: { copied: 'Link copied.', manual: 'Select and copy this link.' },
  zh: { copied: '已复制链接。', manual: '请选择并复制此链接。' },
};

// Supply a mounted role="status" and a hidden, named, readonly text field.
// `reveal` can be a wrapper containing the field. Reset when the copied view changes.
export function createCopyFeedback({ status, field, reveal = field, copied, manual, clearAfter = 0 }) {
  const doc = status.ownerDocument;
  const defaults = linkMessages[doc.documentElement.lang.toLowerCase().startsWith('zh') ? 'zh' : 'en'];
  copied ??= defaults.copied;
  manual ??= defaults.manual;
  let revision = 0;
  let timer;
  let copiedButton;
  let originalTitle;
  let lastAnnouncement = '';

  status.setAttribute('aria-atomic', 'true');

  function clearButton() {
    if (!copiedButton) return;
    copiedButton.removeAttribute('data-copied');
    if (originalTitle === null) copiedButton.removeAttribute('title');
    else if (originalTitle !== undefined) copiedButton.setAttribute('title', originalTitle);
    originalTitle = copiedButton = undefined;
  }

  function reset({ manualValue } = {}) {
    revision++;
    clearTimeout(timer);
    clearButton();
    if (manualValue !== undefined && !reveal.hidden) {
      field.value = manualValue;
      return;
    }
    reveal.hidden = true;
    field.value = '';
    delete status.dataset.copyState;
    status.textContent = '';
  }

  function report(state, message) {
    // Repeated text can be ignored by VoiceOver, even after clearing the region.
    lastAnnouncement = message === lastAnnouncement ? `${message}\u00a0` : message;
    status.dataset.copyState = state;
    status.textContent = lastAnnouncement;
  }

  async function copy(value, { button, updateTitle = false, retainManual = false } = {}) {
    const request = ++revision;
    const previousFocus = doc.activeElement;
    const text = String(value);
    clearTimeout(timer);
    clearButton();
    try {
      await copyText(text);
    } catch {
      if (request !== revision) return;
      field.value = text;
      reveal.hidden = false;
      report('manual', typeof manual === 'function' ? manual(text) : manual);
      // A late permission denial should not steal focus from another control.
      if (doc.activeElement === previousFocus) {
        field.focus();
        field.select();
      }
      return;
    }
    if (request !== revision) return;
    reset({ manualValue: retainManual ? text : undefined });
    const message = typeof copied === 'function' ? copied(text) : copied;
    report('copied', message);
    copiedButton = button;
    copiedButton?.setAttribute('data-copied', '');
    if (copiedButton && updateTitle) {
      originalTitle = copiedButton.getAttribute('title');
      copiedButton.setAttribute('title', message);
    }
    if (clearAfter > 0) timer = setTimeout(reset, clearAfter);
  }

  return { copy, reset };
}
