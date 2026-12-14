const clamp = value => Math.max(-1, Math.min(1, value));
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyC', 'KeyM']);
const MOUSE_SENSITIVITY = .00225;
// Cursor recentering can masquerade as hundreds of counts in a single event.
const MAX_MOUSE_SAMPLE = 360;
const MAX_MOUSE_TURN = .48; // Radians per render frame, including coalesced input.
const idle = { side: 0, forward: 0, turn: 0, tilt: 0, run: false, jump: false, crouch: false };
const neutralPad = { ...idle, map: false, start: false };
const drives = p => p.side || p.forward || p.turn || p.tilt || p.run || p.crouch;
const standard = pad => pad?.connected && pad.mapping === 'standard';

function radial(x, y, dead) {
  const length = Math.hypot(x, y);
  if (length <= dead) return [0, 0];
  const scale = (Math.min(1, length) - dead) / ((1 - dead) * length);
  return [x * scale, y * scale];
}

function readPad({ axes, buttons }) {
  const [side, forward] = radial(axes[0] || 0, -axes[1] || 0, .18);
  const [turn, tilt] = radial(axes[2] || 0, -axes[3] || 0, .22);
  return { side, forward, turn, tilt,
    run: Boolean(buttons[10]?.pressed), jump: Boolean(buttons[0]?.pressed), crouch: Boolean(buttons[1]?.pressed),
    map: Boolean(buttons[3]?.pressed), start: Boolean(buttons[9]?.pressed) };
}

const padChanged = (a, b) => a.side !== b.side || a.forward !== b.forward ||
  a.turn !== b.turn || a.tilt !== b.tilt || a.run !== b.run || a.crouch !== b.crouch;

function nativePointerLockAllowed(win) {
  return win.navigator.webdriver !== true && !new URLSearchParams(win.location.search).has('no-pointer-lock');
}

// Native request/release lifecycle shared by game and tool surfaces. The caller owns focus,
// trusted activation, motion, and what an unexpected release (usually Esc) means.
export function createPointerLock(canvas, {
  signal, allowed = () => true, canHold = () => true, onChange, onError, retryRawOnAnyError = false, legacyTimeout = 0,
  unadjustedMovement = true,
} = {}) {
  const doc = canvas.ownerDocument, win = doc.defaultView;
  const locked = () => doc.pointerLockElement === canvas;
  let request, reported = false, releasing = false, destroyed = false, timedOut = false;

  function clearRequest() {
    if (request?.timer !== undefined) win.clearTimeout(request.timer);
    request = undefined;
  }
  function detachIfDone() {
    if (!destroyed || request || releasing || timedOut) return;
    doc.removeEventListener('pointerlockchange', sync);
    doc.removeEventListener('pointerlockerror', legacyError);
  }
  function release() {
    if (request) request.cancelled = true;
    if (releasing || (!locked() && !reported)) return;
    releasing = true;
    if (locked()) {
      clearRequest();
      timedOut = false;
      doc.exitPointerLock();
    }
  }
  function sync() {
    if (locked()) {
      if (releasing) return;
      if (destroyed || (timedOut && !request) || request?.cancelled || !canHold()) {
        release();
        return;
      }
      clearRequest();
      timedOut = false;
      if (!reported) {
        reported = true;
        onChange?.(true, false);
      }
    } else {
      const wasLocked = reported, deliberate = releasing;
      releasing = reported = false;
      if (wasLocked && !destroyed) onChange?.(false, deliberate);
      detachIfDone();
    }
  }
  function fail(attempt, error) {
    if (request !== attempt) return;
    clearRequest();
    if (!attempt.cancelled && !destroyed) onError?.(error);
    detachIfDone();
  }
  function tryLock(attempt, raw) {
    if (attempt.timer !== undefined) win.clearTimeout(attempt.timer);
    attempt.timer = undefined;
    if (!allowed() || typeof canvas.requestPointerLock !== 'function' || typeof doc.exitPointerLock !== 'function') {
      fail(attempt);
      return;
    }
    attempt.raw = raw;
    attempt.promised = false;
    const reject = (error, legacy = false) => {
      if (request !== attempt) return;
      // Void-returning implementations provide no reason on pointerlockerror.
      if (raw && !attempt.cancelled && (legacy || retryRawOnAnyError || error?.name === 'NotSupportedError')) tryLock(attempt, false);
      else fail(attempt, error);
    };
    attempt.reject = reject;
    try {
      const result = raw ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock();
      if (typeof result?.then === 'function') {
        attempt.promised = true;
        result.then(() => {
          if (request !== attempt) return;
          if (locked()) sync();
          else fail(attempt);
        }, reject);
      } else if (legacyTimeout > 0 && request === attempt && attempt.reject === reject) {
        attempt.timer = win.setTimeout(() => {
          if (request !== attempt || attempt.reject !== reject) return;
          if (locked()) { sync(); return; }
          // Some older implementations fail without dispatching a legacy event.
          // Drop the stuck attempt but reject a late, unsolicited acquisition.
          timedOut = true;
          fail(attempt);
        }, legacyTimeout);
      }
    } catch (error) { reject(error); }
  }
  function legacyError() {
    // Promise implementations can also emit this event; defer to their request-specific rejection.
    if (request && !request.promised) request.reject(undefined, true);
  }

  doc.addEventListener('pointerlockchange', sync);
  doc.addEventListener('pointerlockerror', legacyError);
  function destroy() {
    destroyed = true;
    release();
    detachIfDone();
  }
  if (signal?.aborted) destroy();
  else signal?.addEventListener('abort', destroy, { once: true });

  return {
    get locked() { return locked(); },
    get active() { return reported && locked() && !releasing; },
    get engaged() { return locked() || reported || releasing; },
    get busy() { return Boolean(request) || releasing || locked(); },
    request() {
      if (destroyed || this.busy || !canHold()) return;
      tryLock(request = { cancelled: false }, unadjustedMovement);
    },
    release,
  };
}

export function navigation(canvas, stick, { jump, crouch, sprint, rise, sink }, actions,
  { signal, capturePointerEnd = false, unadjustedMovement = true } = {}) {
  const doc = canvas.ownerDocument, win = doc.defaultView, knob = stick.firstElementChild;
  const listen = (target, type, fn, options) => target.addEventListener(type, fn, signal ? { ...options, signal } : options);
  const buttons = new Set([jump, crouch, sprint, rise, sink].filter(Boolean));
  const keys = new Set(), taps = new Map();
  let enabled = false, menuEnabled = false, pauseRequested = false;
  let inPage = true, foreground = doc.hasFocus();
  let joystick, drag, side = 0, forward = 0;
  let jumpPending = false, crouchOn = false, sprintOn = false;
  let mouseX = 0, mouseY = 0;
  let timer, controller, pad = neutralPad, padArmed = false;

  const available = () => inPage && !doc.hidden && foreground;
  const world = () => enabled && !pauseRequested && available();
  const lock = createPointerLock(canvas, {
    signal, allowed: () => nativePointerLockAllowed(win), canHold: world, retryRawOnAnyError: true, unadjustedMovement,
    onError: error => actions.lockError?.(error),
    onChange(locked, deliberate) {
      if (locked) {
        if (drag && drag.type !== 'touch') endDrag();
        actions.lock?.(true);
      } else {
        clear();
        actions.lock?.(false);
        if (!deliberate) requestPause();
      }
    },
  });
  const ownsMouse = () => lock.active;
  const focusScene = () => canvas.focus({ preventScroll: true });
  const focusInGame = () => doc.activeElement === canvas || buttons.has(doc.activeElement);
  const canPoll = () => available() && (world() || (!enabled && menuEnabled)) &&
    typeof win.navigator.getGamepads === 'function';
  const has = (first, second) => keys.has(first) || (second !== undefined && keys.has(second));

  function setPressed(button, value) {
    button?.setAttribute('aria-pressed', String(value));
    return value;
  }
  setPressed(crouch, false);
  setPressed(sprint, false);

  function queueJump() {
    if (jumpPending) return;
    jumpPending = true;
    actions.wake();
  }

  function capturePointer(owner, id) {
    // Capture can fail if the OS has already cancelled this pointer.
    try { owner.setPointerCapture?.(id); } catch { /* End events also bubble to the document. */ }
  }

  function releasePointer(owner, id) {
    try {
      if (owner.hasPointerCapture?.(id)) owner.releasePointerCapture(id);
    } catch { /* The browser may have already ended capture. */ }
  }

  function endJoystick() {
    const { id } = joystick;
    const moved = side || forward;
    joystick = undefined;
    side = forward = 0;
    stick.classList.remove('drag');
    knob.style.transform = '';
    releasePointer(canvas, id);
    return moved;
  }

  function endDrag() {
    const { id } = drag;
    drag = undefined;
    releasePointer(canvas, id);
  }

  function clear() {
    const active = side || forward || keys.size || jumpPending || crouchOn || sprintOn || drives(pad);
    keys.clear();
    mouseX = mouseY = 0;
    jumpPending = false;
    if (joystick) endJoystick();
    if (drag) endDrag();
    for (const [id, { button }] of taps) {
      taps.delete(id);
      if (typeof id === 'number') releasePointer(button, id);
    }
    if (crouchOn) crouchOn = setPressed(crouch, false);
    if (sprintOn) sprintOn = setPressed(sprint, false);
    pad = neutralPad;
    padArmed = false;
    if (active) actions.wake();
  }

  function cancel() {
    clear();
    lock.release();
    actions.cancel?.();
  }

  function requestPause() {
    if (!world()) return;
    // Only the root reopens input. Some browsers also dispatch Escape when unlocking.
    pauseRequested = true;
    clear();
    lock.release();
    actions.pause?.();
  }

  function capture() {
    if (!world() || lock.busy) return;
    focusScene();
    lock.request();
  }

  function flushLook() {
    if (!mouseX && !mouseY) return;
    const scale = Math.min(MOUSE_SENSITIVITY, MAX_MOUSE_TURN / Math.hypot(mouseX, mouseY));
    const dx = mouseX * scale, dy = mouseY * scale;
    mouseX = mouseY = 0;
    if (world() && ownsMouse()) actions.look(dx, dy);
  }

  function schedulePoll(delay = 0) {
    if (timer !== undefined) win.clearTimeout(timer);
    timer = canPoll() ? win.setTimeout(poll, delay) : undefined;
  }

  function poll() {
    timer = undefined;
    if (!canPoll()) return;
    let next;
    try {
      const pads = win.navigator.getGamepads();
      const current = pads[controller?.index];
      if (standard(current) && current.id === controller.id) next = current;
      else for (const candidate of pads) if (standard(candidate)) { next = candidate; break; }
    } catch { /* getGamepads can be blocked by Permissions Policy. */ }

    const before = pad;
    if (!next) {
      controller = undefined;
      pad = neutralPad;
      padArmed = false;
      if (drives(before)) actions.wake();
    } else {
      if (next.index !== controller?.index || next.id !== controller.id) {
        controller = { index: next.index, id: next.id };
        padArmed = false;
        pad = neutralPad;
      }
      if (!enabled) {
        // Observe release in the new context before accepting A or Start again.
        const confirm = next.buttons[0]?.pressed || next.buttons[9]?.pressed;
        if (!confirm) padArmed = true;
        else if (padArmed) {
          padArmed = false;
          actions.menu?.();
        }
      } else {
        const nextPad = readPad(next), previous = pad;
        if (!drives(nextPad) && !nextPad.map && !nextPad.jump && !nextPad.start) padArmed = true;
        if (padArmed) {
          pad = nextPad;
          if (pad.start && !previous.start) requestPause();
          else if (pad.map && !previous.map) actions.map?.();
          else if (pad.jump && !previous.jump) queueJump();
        }
        if (padChanged(before, pad)) actions.wake();
      }
    }
    // Idle controllers can wake input without keeping the scene's render loop alive.
    if (timer === undefined) schedulePoll(next ? (enabled ? (drives(pad) ? 16 : 32) : 80) : 180);
  }

  listen(doc, 'keydown', event => {
    if (!world() || event.defaultPrevented || event.isComposing || event.altKey) return;
    const { code } = event;
    const focused = focusInGame() || ownsMouse();
    if (event.ctrlKey || event.metaKey) {
      // A browser may reserve this combination before it reaches the page.
      if (focused && (code === 'KeyW' || event.key === 'w' || event.key === 'W')) event.preventDefault();
      return;
    }
    if (code === 'Escape') {
      // The browser owns Escape while locked; only pointerlockchange handles that exit.
      if (!event.repeat && !lock.engaged && doc.activeElement?.tagName !== 'SELECT') {
        event.preventDefault();
        requestPause();
      }
      return;
    }
    if (!focused) return;
    if (buttons.has(doc.activeElement) && code === 'Space') return;
    if ((code === 'KeyB' && actions.inspect) || (code === 'KeyV' && actions.compare)) {
      event.preventDefault();
      if (!event.repeat) {
        if (code === 'KeyB') actions.inspect(event.shiftKey);
        else actions.compare();
      }
      return;
    }
    if (!movement.has(code)) return;
    event.preventDefault();
    if (event.repeat || keys.has(code)) return;
    keys.add(code);
    if (code === 'KeyM') actions.map?.();
    else if (code === 'Space') queueJump();
    else actions.wake();
  }, { capture: true });
  listen(doc, 'keyup', event => {
    if (keys.delete(event.code) && movement.has(event.code)) actions.wake();
  });
  listen(doc, 'mousemove', event => {
    if (!world() || !ownsMouse() || event.sourceCapabilities?.firesTouchEvents) return;
    const { movementX: dx, movementY: dy } = event;
    const distance = Math.hypot(dx, dy);
    if (!Number.isFinite(distance) || distance === 0) return;
    const scale = Math.min(1, MAX_MOUSE_SAMPLE / distance);
    if (!mouseX && !mouseY) actions.wake();
    mouseX += dx * scale;
    mouseY += dy * scale;
  }, { passive: true });

  listen(canvas, 'pointerdown', event => {
    if (!world() || event.button !== 0) return;
    const type = event.pointerType, touch = type === 'touch';
    if (!touch && lock.locked) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    const bounds = touch ? canvas.getBoundingClientRect() : undefined;
    const move = touch && x - bounds.left < bounds.width * .46;
    if (touch) {
      actions.touch?.();
      event.preventDefault(); // Avoid compatibility mouse events on hybrid devices.
    }
    if (move ? joystick : drag) return;
    if (!touch || !focusInGame()) focusScene();
    if (move) {
      joystick = { id, x, y };
      stick.style.setProperty('--stick-x', `${x - bounds.left}px`);
      stick.style.setProperty('--stick-y', `${y - bounds.top}px`);
      stick.classList.add('drag');
    } else drag = { id, x, y, type };
    capturePointer(canvas, id);
  });
  listen(canvas, 'pointermove', event => {
    if (!world()) return;
    const { pointerId: id, clientX: x, clientY: y } = event;
    if (joystick?.id === id) {
      const dx = x - joystick.x, dy = y - joystick.y;
      const length = Math.hypot(dx, dy), scale = length ? Math.min(1, Math.max(0, (length - 6) / 37)) / length : 0;
      const nextSide = dx * scale, nextForward = -dy * scale;
      if (side === nextSide && forward === nextForward) return;
      side = nextSide;
      forward = nextForward;
      knob.style.transform = `translate(${side * 21}px, ${-forward * 21}px)`;
      actions.wake();
    } else if (drag?.id === id) {
      const dx = x - drag.x, dy = y - drag.y;
      drag.x = x;
      drag.y = y;
      const sensitivity = drag.type === 'touch' ? .0047 : .0034;
      if (dx || dy) {
        actions.look(dx * sensitivity, dy * sensitivity);
        actions.wake();
      }
    }
  });

  function endPointer(event) {
    const id = event.pointerId;
    if (drag?.id === id) endDrag();
    if (joystick?.id === id && endJoystick()) actions.wake();
    const tap = taps.get(id);
    if (!tap) return;
    taps.delete(id);
    releasePointer(tap.button, id);
    if (event.type !== 'pointerup' || !world()) return;
    const { left, right, top, bottom } = tap.button.getBoundingClientRect();
    if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) tap.activate();
  }
  // Strata handles pointer ends in capture; Castle historically handles them in bubble.
  for (const type of ['pointerup', 'pointercancel']) listen(doc, type, endPointer, { capture: capturePointerEnd });
  for (const element of [canvas, ...buttons]) {
    listen(element, 'lostpointercapture', endPointer);
  }

  for (const [button, activate] of [[jump, queueJump], [crouch, () => {
    crouchOn = setPressed(crouch, !crouchOn);
    actions.wake();
  }], [sprint, () => {
    sprintOn = setPressed(sprint, !sprintOn);
    actions.wake();
  }]]) {
    if (!button) continue;
    listen(button, 'pointerdown', event => {
      if (!world() || event.button !== 0) return;
      if (event.pointerType === 'touch') actions.touch?.();
      if (button === jump) queueJump();
      else {
        taps.set(event.pointerId, { button, activate });
        capturePointer(button, event.pointerId);
      }
    });
    listen(button, 'click', event => {
      // Non-primary fingers need not produce click; keep native keyboard/AT activation.
      if (world() && event.detail === 0) activate();
    });
  }

  listen(doc, 'focusin', () => {
    if (world() && !focusInGame()) cancel();
  });
  listen(doc, 'visibilitychange', () => { if (doc.hidden) cancel(); schedulePoll(); });
  listen(win, 'blur', () => { foreground = false; schedulePoll(); cancel(); });
  listen(win, 'focus', () => { foreground = true; schedulePoll(); });
  listen(win, 'pagehide', () => { inPage = false; schedulePoll(); cancel(); });
  listen(win, 'pageshow', () => { inPage = true; foreground = doc.hasFocus(); schedulePoll(); });
  listen(win, 'gamepadconnected', () => schedulePoll());
  listen(win, 'gamepaddisconnected', event => {
    if (event.gamepad.index === controller?.index) {
      const active = drives(pad);
      controller = undefined;
      pad = neutralPad;
      padArmed = false;
      if (active) actions.wake();
    }
    schedulePoll();
  });

  return {
    enable(value) {
      if (enabled === value && !pauseRequested) return;
      enabled = value;
      pauseRequested = false;
      if (enabled) clear();
      else cancel();
      schedulePoll();
    },
    menu(value) {
      if (menuEnabled === value) return;
      menuEnabled = value;
      if (!enabled) { padArmed = false; schedulePoll(); }
    },
    capture,
    flushLook,
    clear,
    cancel,
    axes() {
      if (!world()) return { ...idle };
      const jump = jumpPending;
      jumpPending = false;
      return {
        side: clamp(side + has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + pad.side),
        forward: clamp(forward + has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') + pad.forward),
        turn: clamp(has('KeyL') - has('KeyJ') + pad.turn),
        tilt: clamp(has('KeyI') - has('KeyK') + pad.tilt),
        run: sprintOn || has('ShiftLeft', 'ShiftRight') || pad.run,
        jump,
        crouch: crouchOn || keys.has('KeyC') || pad.crouch,
      };
    },
  };
}
