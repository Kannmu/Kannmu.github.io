(() => {
  'use strict';
  // These full-screen dialogs fill the viewport, so their blank surface is not ::backdrop.
  for (const dialog of document.querySelectorAll('dialog[data-surface-dismiss]')) {
    let pressedOnSurface = false;
    dialog.addEventListener('pointerdown', (event) => {
      if (event.isPrimary) pressedOnSurface = event.button === 0 && event.target === dialog;
    });
    dialog.addEventListener('pointercancel', (event) => {
      if (event.isPrimary) pressedOnSurface = false;
    });
    dialog.addEventListener('click', (event) => {
      const dismiss = pressedOnSurface && event.detail > 0 && event.target === dialog &&
        document.elementFromPoint(event.clientX, event.clientY) === dialog;
      pressedOnSurface = false;
      if (dismiss) dialog.close();
    });
  }
})();
