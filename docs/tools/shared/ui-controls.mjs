const defaultFocusable = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function isEditableTarget(target) {
  return Boolean(target?.isContentEditable || target?.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Bind a small, document-level keyboard contract without coupling callers to
 * a framework. `primary: true` means Ctrl on Windows/Linux or Cmd on macOS.
 */
export function bindGlobalShortcut(target, {
  key,
  primary = false,
  alt = false,
  shift = false,
  allowInEditable = false,
  onTrigger,
  signal,
} = {}) {
  if (!target?.addEventListener || typeof onTrigger !== 'function' || !key) return () => {};
  const expected = String(key).toLowerCase();
  const onKeydown = event => {
    if (event.defaultPrevented || String(event.key).toLowerCase() !== expected) return;
    if (primary ? !(event.ctrlKey || event.metaKey) : event.ctrlKey || event.metaKey) return;
    if (Boolean(event.altKey) !== Boolean(alt) || Boolean(event.shiftKey) !== Boolean(shift)) return;
    if (!allowInEditable && isEditableTarget(event.target)) return;
    event.preventDefault();
    onTrigger(event);
  };
  target.addEventListener('keydown', onKeydown, { signal });
  return () => target.removeEventListener('keydown', onKeydown);
}

export function focusableWithin(root, selector = defaultFocusable) {
  if (!root?.querySelectorAll) return [];
  return [...root.querySelectorAll(selector)].filter(node => {
    if (node.hidden || node.getAttribute('aria-hidden') === 'true') return false;
    if (node.closest('[hidden], [aria-hidden="true"]')) return false;
    return !node.disabled && node.getAttribute('aria-disabled') !== 'true';
  });
}

export function moveFocus(items, current, delta, { wrap = true } = {}) {
  const list = Array.from(items || []).filter(Boolean);
  if (!list.length) return null;
  const index = list.indexOf(current);
  let next = index < 0 ? (delta < 0 ? list.length - 1 : 0) : index + delta;
  if (wrap) next = (next + list.length) % list.length;
  else next = Math.min(Math.max(next, 0), list.length - 1);
  list[next]?.focus?.();
  return list[next] || null;
}
