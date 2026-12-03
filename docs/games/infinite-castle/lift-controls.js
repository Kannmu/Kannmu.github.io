const upKeys = new Set(['KeyQ', 'Space']);
const downKeys = new Set(['KeyE', 'KeyC']);

export function liftControls(canvas, rise, sink, active, { wake, signal }) {
  const keys = new Map(), pointers = new Map(), held = new Map();
  const doc = canvas.ownerDocument;
  doc.addEventListener('keydown', event => {
    if (!active() || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        doc.activeElement !== canvas && doc.pointerLockElement !== canvas) return;
    const dir = upKeys.has(event.code) ? 1 : downKeys.has(event.code) ? -1 : 0;
    if (!dir) return;
    event.preventDefault();
    if (event.repeat) return;
    keys.set(event.code, dir);
    wake();
  }, { capture: true, signal });
  doc.addEventListener('keyup', event => { if (keys.delete(event.code)) wake(); }, { signal });

  function endPointer(event) {
    if (pointers.delete(event.pointerId)) wake();
  }
  for (const [button, dir] of [[rise, 1], [sink, -1]]) {
    button.addEventListener('pointerdown', event => {
      if (!active() || event.button !== 0) return;
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch { /* The document handles release. */ }
      pointers.set(event.pointerId, { button, dir });
      wake();
    }, { signal });
    button.addEventListener('lostpointercapture', endPointer, { signal });
    button.addEventListener('keydown', event => {
      if (!active() || !['Space', 'Enter'].includes(event.code)) return;
      event.preventDefault();
      if (event.repeat) return;
      held.set(button, dir);
      wake();
    }, { signal });
    button.addEventListener('keyup', event => {
      if (['Space', 'Enter'].includes(event.code) && held.delete(button)) wake();
    }, { signal });
    button.addEventListener('blur', () => { if (held.delete(button)) wake(); }, { signal });
  }
  for (const type of ['pointerup', 'pointercancel']) doc.addEventListener(type, endPointer, { capture: true, signal });

  return {
    axis() {
      const directions = [...keys.values(), ...held.values(), ...Array.from(pointers.values(), value => value.dir)];
      return Number(directions.includes(1)) - Number(directions.includes(-1));
    },
    clear() {
      keys.clear();
      held.clear();
      for (const [id, { button }] of pointers) {
        pointers.delete(id);
        if (button.hasPointerCapture?.(id)) button.releasePointerCapture(id);
      }
    },
  };
}
