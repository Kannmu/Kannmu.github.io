const dragThreshold = 5;

function surfaceGeometry(surface) {
  const { left, top } = surface.getBoundingClientRect();
  const viewportLeft = left + surface.clientLeft;
  const viewportTop = top + surface.clientTop;
  return {
    left: viewportLeft,
    top: viewportTop,
    right: viewportLeft + surface.clientWidth,
    bottom: viewportTop + surface.clientHeight,
    originX: viewportLeft - surface.scrollLeft,
    originY: viewportTop - surface.scrollTop,
  };
}

const clamp = (value, start, end) => Math.max(start, Math.min(end, value));

/** Adds mouse marquee selection to a positioned surface with an overlay in its padding box.
 * Each gesture starts after the drag threshold, reports the initial hit set and
 * any changes to it (as read-only arrays), and ends once. The caller owns
 * selection state and may restore it on cancellation.
 */
export function bindMarqueeSelection(surface, { overlay, items, onStart, onChange, onEnd, signal }) {
  const view = surface.ownerDocument.defaultView;
  let gesture;
  let frame = null;
  let suppressClickFor;

  function finish(cancelled) {
    if (!gesture) return;
    const { pointerId, active, tracking } = gesture;
    gesture = undefined;
    tracking.abort();
    if (frame !== null) view.cancelAnimationFrame(frame);
    frame = null;
    if (surface.hasPointerCapture(pointerId)) surface.releasePointerCapture(pointerId);
    surface.classList.remove('kt-marquee-pending', 'kt-marquee-active');
    overlay.hidden = true;
    if (active) onEnd({ cancelled });
  }

  function cancel() {
    finish(true);
  }

  function update(paint) {
    const area = surfaceGeometry(surface);
    const startX = area.originX + gesture.anchorX;
    const startY = area.originY + gesture.anchorY;
    const endX = clamp(gesture.clientX, area.left, area.right);
    const endY = clamp(gesture.clientY, area.top, area.bottom);
    const left = Math.min(startX, endX);
    const right = Math.max(startX, endX);
    const top = Math.min(startY, endY);
    const bottom = Math.max(startY, endY);
    const hits = [];
    for (const item of items()) {
      const rect = item.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.left < right && rect.right > left &&
          rect.top < bottom && rect.bottom > top) hits.push(item);
    }
    if (paint) {
      const x = clamp(left, area.left, area.right);
      const y = clamp(top, area.top, area.bottom);
      overlay.style.transform = `translate(${x - area.originX}px, ${y - area.originY}px)`;
      overlay.style.width = `${clamp(right, area.left, area.right) - x}px`;
      overlay.style.height = `${clamp(bottom, area.top, area.bottom) - y}px`;
      overlay.hidden = false;
    }
    const previous = gesture.hits;
    if (!previous || hits.length !== previous.length || hits.some((item, index) => item !== previous[index])) {
      gesture.hits = hits;
      onChange(hits);
    }
  }

  function schedule() {
    if (!gesture?.active || frame !== null) return;
    frame = view.requestAnimationFrame(() => {
      frame = null;
      update(true);
    });
  }

  function record(event, capture) {
    gesture.clientX = event.clientX;
    gesture.clientY = event.clientY;
    if (gesture.active) return;
    const { down } = gesture;
    if (Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY) < dragThreshold) return;
    gesture.active = true;
    suppressClickFor = event.pointerId;
    if (capture) {
      // Capturing on pointerdown would retarget an ordinary button click to the surface.
      try {
        surface.setPointerCapture(event.pointerId);
      } catch (error) {
        if (error.name !== 'NotFoundError') throw error;
      }
    }
    surface.classList.add('kt-marquee-active');
    onStart(down);
  }

  function move(event) {
    if (event.pointerId !== gesture?.pointerId) return;
    if (!(event.buttons & 1)) {
      cancel();
      return;
    }
    record(event, true);
    schedule();
  }

  function end(event) {
    if (event.pointerId !== gesture?.pointerId) return;
    record(event, false);
    // A release can arrive before the queued frame or carry a newer position.
    if (gesture?.active) update(false);
    finish(false);
  }

  function pointerLost(event) {
    if (event.pointerId === gesture?.pointerId) cancel();
  }

  function escape(event) {
    if (event.key !== 'Escape') return;
    if (gesture?.active) event.preventDefault();
    cancel();
  }

  function begin(event) {
    if (gesture || !event.isPrimary || event.pointerType !== 'mouse' || event.button !== 0 ||
        event.target.closest?.('[data-marquee-ignore]')) return;
    const { originX, originY } = surfaceGeometry(surface);
    const tracking = new AbortController();
    gesture = {
      down: event,
      pointerId: event.pointerId,
      anchorX: event.clientX - originX,
      anchorY: event.clientY - originY,
      active: false,
      tracking,
    };
    surface.classList.add('kt-marquee-pending');
    const capture = { capture: true, signal: tracking.signal };
    view.addEventListener('pointermove', move, capture);
    view.addEventListener('pointerup', end, capture);
    view.addEventListener('pointercancel', pointerLost, capture);
    view.addEventListener('lostpointercapture', pointerLost, capture);
    view.addEventListener('keydown', escape, capture);
    view.addEventListener('scroll', schedule, { ...capture, passive: true });
    view.addEventListener('resize', schedule, { signal: tracking.signal });
    view.addEventListener('blur', cancel, { signal: tracking.signal });
    surface.addEventListener('dragstart', (event) => event.preventDefault(), capture);
  }

  // Keep suppression through Escape/blur until the original click or a new mouse press.
  view.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button === 0) suppressClickFor = undefined;
  }, { capture: true, signal });
  view.addEventListener('click', (event) => {
    if (suppressClickFor === undefined || event.detail === 0 ||
        (event.pointerType && (event.pointerType !== 'mouse' || event.pointerId !== suppressClickFor))) return;
    suppressClickFor = undefined;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, signal });
  surface.addEventListener('pointerdown', begin, { signal });
  signal?.addEventListener('abort', cancel, { once: true });
  return { cancel };
}
