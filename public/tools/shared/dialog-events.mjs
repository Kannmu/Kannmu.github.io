// Treat the close button, Escape and a deliberate backdrop click alike, so a
// dialog can save or confirm changes before it closes.
export function bindDialogDismiss(dialog, dismiss, { button, signal } = {}) {
  let outside = false;
  const backdrop = event => {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  };
  const handle = event => { event.preventDefault(); dismiss(); };
  dialog.addEventListener('pointerdown', event => { outside = backdrop(event); }, { signal });
  dialog.addEventListener('pointercancel', () => { outside = false; }, { signal });
  dialog.addEventListener('click', event => {
    if (outside && backdrop(event)) handle(event);
    outside = false;
  }, { signal });
  dialog.addEventListener('cancel', handle, { signal });
  button?.addEventListener('click', handle, { signal });
}
