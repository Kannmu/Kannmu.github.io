// Delegate to the link, not its surrounding card: the bookmark stays still.
(() => {
  const fine = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let frame = 0;
  document.addEventListener('pointermove', event => {
    if (!fine.matches || event.pointerType === 'touch') return;
    cancelAnimationFrame(frame);
    const key = event.target.closest('.exhibit-key');
    if (!key) return;
    frame = requestAnimationFrame(() => {
      const box = key.getBoundingClientRect();
      if (!box.width || !box.height) return;
      key.style.setProperty('--aim-x', ((event.clientX - box.left) / box.width - .5).toFixed(3));
      key.style.setProperty('--aim-y', ((event.clientY - box.top) / box.height - .5).toFixed(3));
    });
  }, { passive: true });
})();
