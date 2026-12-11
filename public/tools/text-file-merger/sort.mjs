// The grid stays still while choosing a slot; move the real card once on release.
export function bindCardDrag(list, move) {
  let drag = null;
  let marker = null;
  let frame = 0;

  function mark() {
    const { card, x, y } = drag;
    const grid = list.getBoundingClientRect();
    const items = Array.from(list.children);
    let nextMarker = null;
    let side;
    if (x >= grid.left - 10 && x <= grid.right + 10 && y >= grid.top - 10 && y <= grid.bottom + 10) {
      let distance = Infinity;
      for (const item of items) {
        const rect = item.getBoundingClientRect();
        const dx = Math.max(rect.left - x, 0, x - rect.right);
        const dy = Math.max(rect.top - y, 0, y - rect.bottom);
        const d = dx * dx + dy * dy;
        if (d >= distance) continue;
        distance = d;
        nextMarker = item;
        const oneColumn = rect.width > grid.width * .55;
        side = (oneColumn ? y < rect.top + rect.height / 2 : x < rect.left + rect.width / 2) ? 'before' : 'after';
      }
    }
    const ref = side === 'before' ? nextMarker : nextMarker?.nextElementSibling;
    if (!nextMarker || nextMarker === card || ref === card || ref === card.nextElementSibling) nextMarker = null;
    if (marker && marker !== nextMarker) delete marker.dataset.side;
    marker = nextMarker;
    if (marker) marker.dataset.side = side;
  }

  function tick(now) {
    const dt = Math.min(now - drag.lastFrame, 32);
    drag.lastFrame = now;
    const edge = 56;
    const push = drag.y < edge ? drag.y - edge : Math.max(0, drag.y - (window.innerHeight - edge));
    if (push) window.scrollBy(0, Math.sign(push) * Math.min(1, Math.abs(push) / edge) * dt * .7);
    if (drag.dirty || push) mark();
    drag.dirty = false;
    frame = requestAnimationFrame(tick);
  }

  function finish(commit) {
    if (!drag) return;
    const { handle, id, card } = drag;
    const target = marker;
    const before = target?.dataset.side === 'before' ? target : target?.nextElementSibling;
    drag = null;
    if (target) delete target.dataset.side;
    marker = null;
    cancelAnimationFrame(frame);
    card.classList.remove('dragging');
    document.documentElement.classList.remove('tm-dragging');
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    if (commit && target) move(card, before);
  }

  list.addEventListener('pointerdown', event => {
    if (drag || !event.isPrimary || event.button !== 0 || list.childElementCount < 2 || event.target.closest('button')) return;
    const card = event.target.closest('.tm-card');
    if (!card || (event.pointerType !== 'mouse' && !event.target.closest('.tm-handle'))) return;
    const handle = card.querySelector('.tm-handle');
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    drag = { card, handle, id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, active: false };
  });
  document.addEventListener('pointermove', event => {
    if (event.pointerId !== drag?.id) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.dirty = true;
    if (drag.active || Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < 4) return;
    drag.active = true;
    drag.card.classList.add('dragging');
    document.documentElement.classList.add('tm-dragging');
    drag.lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  });
  document.addEventListener('pointerup', event => {
    if (event.pointerId !== drag?.id) return;
    if (drag.active) {
      drag.x = event.clientX;
      drag.y = event.clientY;
      mark();
    }
    finish(true);
  });
  for (const type of ['pointercancel', 'lostpointercapture']) document.addEventListener(type, event => {
    if (event.pointerId === drag?.id) finish(false);
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') finish(false); });
  window.addEventListener('blur', () => finish(false));
}
