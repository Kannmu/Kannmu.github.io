const clamp = value => Math.max(-1, Math.min(1, value));
const movement = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'KeyI', 'KeyJ', 'KeyK', 'KeyL', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyQ', 'KeyE', 'KeyC']);
const MOUSE_SENSITIVITY = .00225;
// Cursor recentering can masquerade as hundreds of counts in a single event.
const MAX_MOUSE_SAMPLE = 360;
const MAX_MOUSE_TURN = .48; // Radians per render frame, including coalesced input.
const viewKeys = new Set(['KeyV', 'KeyM']);
const idle = { side: 0, forward: 0, vertical: 0, turn: 0, tilt: 0, run: false, jump: false, crouch: false };
const neutralPad = { ...idle, view: false, start: false };
const drives = p => p.side || p.forward || p.vertical || p.turn || p.tilt || p.run || p.crouch;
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
  const trigger = i => Math.max(0, ((buttons[i]?.value ?? 0) - .12) / .88);
  return { side, forward, turn, tilt, vertical: trigger(7) - trigger(6),
    run: Boolean(buttons[10]?.pressed), jump: Boolean(buttons[0]?.pressed), crouch: Boolean(buttons[1]?.pressed),
    view: Boolean(buttons[3]?.pressed), start: Boolean(buttons[9]?.pressed) };
}

const padChanged = (a, b) => a.side !== b.side || a.forward !== b.forward || a.vertical !== b.vertical ||
  a.turn !== b.turn || a.tilt !== b.tilt || a.run !== b.run || a.crouch !== b.crouch;

export function navigation(canvas, stick, { jump, crouch, sprint, rise, sink }, actions) {
  const doc = canvas.ownerDocument, win = doc.defaultView, knob = stick.firstElementChild;
  const buttons = new Set([jump, crouch, sprint, rise, sink].filter(Boolean));
  const keys = new Set(), lifts = new Map(), taps = new Map();
  let enabled = false, menuEnabled = false, pauseRequested = false;
  let inPage = true, foreground = doc.hasFocus();
  let joystick, drag, side = 0, forward = 0;
  let jumpPending = false, crouchOn = false, sprintOn = false;
  let lockRequest, reportedLock = false, releasingLock = false;
  let mouseX = 0, mouseY = 0;
  let timer, controller, pad = neutralPad, padArmed = false;

  const available = () => inPage && !doc.hidden && foreground;
  const world = () => enabled && !pauseRequested && available();
  const locked = () => doc.pointerLockElement === canvas;
  const ownsMouse = () => locked() && !releasingLock;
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
    const active = side || forward || keys.size || lifts.size || jumpPending || crouchOn || sprintOn || drives(pad);
    keys.clear();
    mouseX = mouseY = 0;
    jumpPending = false;
    if (joystick) endJoystick();
    if (drag) endDrag();
    for (const presses of [lifts, taps]) for (const [id, { button }] of presses) {
      presses.delete(id);
      if (typeof id === 'number') releasePointer(button, id);
    }
    if (crouchOn) crouchOn = setPressed(crouch, false);
    if (sprintOn) sprintOn = setPressed(sprint, false);
    pad = neutralPad;
    padArmed = false;
    if (active) actions.wake();
  }

  function releaseLock() {
    if (lockRequest) lockRequest.cancelled = true;
    if (releasingLock || (!locked() && !reportedLock)) return;
    releasingLock = true;
    if (locked()) {
      lockRequest = undefined; // Acquisition completed before its change event was delivered.
      doc.exitPointerLock();
    }
  }

  function cancel() {
    clear();
    releaseLock();
    actions.cancel?.();
  }

  function requestPause() {
    if (!world()) return;
    // Only the root reopens input. Some browsers also dispatch Escape when unlocking.
    pauseRequested = true;
    clear();
    releaseLock();
    actions.pause?.();
  }

  function syncLock() {
    if (locked()) {
      if (releasingLock) return;
      if (lockRequest?.cancelled || !world()) {
        lockRequest = undefined;
        releaseLock();
        return;
      }
      lockRequest = undefined;
      if (drag && drag.type !== 'touch') endDrag();
      if (!reportedLock) {
        reportedLock = true;
        actions.lock?.(true);
      }
      return;
    }
    const wasLocked = reportedLock, deliberate = releasingLock;
    releasingLock = reportedLock = false;
    if (wasLocked) {
      clear();
      actions.lock?.(false);
      if (!deliberate) requestPause();
    }
  }

  function lockError(request) {
    if (!request || request !== lockRequest) return;
    lockRequest = undefined;
    if (!request.cancelled) actions.lockError?.();
  }

  function requestLock(request, raw) {
    request.raw = raw;
    request.promised = false;
    function reject(error) {
      if (request !== lockRequest) return;
      if (raw && error?.name === 'NotSupportedError' && !request.cancelled && world()) requestLock(request, false);
      else lockError(request);
    }
    try {
      const result = raw ? canvas.requestPointerLock({ unadjustedMovement: true }) : canvas.requestPointerLock();
      if (typeof result?.then === 'function') {
        request.promised = true;
        result.then(() => { if (request === lockRequest && locked()) syncLock(); }, reject);
      }
    } catch (error) { reject(error); }
  }

  function capture() {
    if (!world() || lockRequest || releasingLock || locked()) return;
    focusScene();
    if (typeof canvas.requestPointerLock !== 'function' || typeof doc.exitPointerLock !== 'function') {
      actions.lockError?.();
      return;
    }
    // Start from the trusted Start/Resume gesture. Raw input bypasses OS acceleration and cursor warps.
    const request = lockRequest = { cancelled: false };
    requestLock(request, true);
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
        if (!drives(nextPad) && !nextPad.view && !nextPad.jump && !nextPad.start) padArmed = true;
        if (padArmed) {
          pad = nextPad;
          if (pad.start && !previous.start) requestPause();
          else if (pad.view && !previous.view) actions.toggle();
          else if (pad.jump && !previous.jump) queueJump();
        }
        if (padChanged(before, pad)) actions.wake();
      }
    }
    // Idle controllers can wake input without keeping the scene's render loop alive.
    if (timer === undefined) schedulePoll(next ? (enabled ? (drives(pad) ? 16 : 32) : 80) : 180);
  }

  doc.addEventListener('keydown', event => {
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
      if (!event.repeat && !locked() && !reportedLock && !releasingLock &&
          doc.activeElement?.tagName !== 'SELECT') {
        event.preventDefault();
        requestPause();
      }
      return;
    }
    if (!focused) return;
    if (buttons.has(doc.activeElement) && code === 'Space') return;
    if (!movement.has(code) && !viewKeys.has(code)) return;
    event.preventDefault();
    if (event.repeat || keys.has(code)) return;
    keys.add(code);
    if (viewKeys.has(code)) actions.toggle();
    else if (code === 'Space') queueJump();
    else actions.wake();
  }, { capture: true });
  doc.addEventListener('keyup', event => {
    if (keys.delete(event.code) && movement.has(event.code)) actions.wake();
  });
  doc.addEventListener('pointerlockchange', syncLock);
  doc.addEventListener('pointerlockerror', () => {
    // Promise implementations can also emit this event; use their request-specific rejection.
    const request = lockRequest;
    if (!request || request.promised) return;
    if (request.raw && !request.cancelled && world()) requestLock(request, false);
    else lockError(request);
  });
  doc.addEventListener('mousemove', event => {
    if (!world() || !reportedLock || !ownsMouse() || event.sourceCapabilities?.firesTouchEvents) return;
    const { movementX: dx, movementY: dy } = event;
    const distance2 = dx * dx + dy * dy;
    if (!(distance2 > 0 && distance2 <= MAX_MOUSE_SAMPLE ** 2)) return;
    if (!mouseX && !mouseY) actions.wake();
    mouseX += dx;
    mouseY += dy;
  }, { passive: true });

  canvas.addEventListener('pointerdown', event => {
    if (!world() || event.button !== 0) return;
    const type = event.pointerType, touch = type === 'touch';
    if (!touch && locked()) return;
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
  canvas.addEventListener('pointermove', event => {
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
    const moved = joystick?.id === id && endJoystick();
    const lift = lifts.get(id);
    if (lift) {
      lifts.delete(id);
      releasePointer(lift.button, id);
    }
    if (moved || lift) actions.wake();
    const tap = taps.get(id);
    if (!tap) return;
    taps.delete(id);
    releasePointer(tap.button, id);
    if (event.type !== 'pointerup' || !world()) return;
    const { left, right, top, bottom } = tap.button.getBoundingClientRect();
    if (event.clientX >= left && event.clientX <= right && event.clientY >= top && event.clientY <= bottom) tap.activate();
  }
  for (const type of ['pointerup', 'pointercancel']) doc.addEventListener(type, endPointer, true);
  for (const element of [canvas, ...buttons]) {
    element.addEventListener('lostpointercapture', endPointer);
  }

  for (const [button, activate] of [[jump, queueJump], [crouch, () => {
    crouchOn = setPressed(crouch, !crouchOn);
    actions.wake();
  }], [sprint, () => {
    sprintOn = setPressed(sprint, !sprintOn);
    actions.wake();
  }]]) {
    if (!button) continue;
    button.addEventListener('pointerdown', event => {
      if (!world() || event.button !== 0) return;
      if (event.pointerType === 'touch') actions.touch?.();
      if (button === jump) queueJump();
      else {
        taps.set(event.pointerId, { button, activate });
        capturePointer(button, event.pointerId);
      }
    });
    button.addEventListener('click', event => {
      // Non-primary fingers need not produce click; keep native keyboard/AT activation.
      if (world() && event.detail === 0) activate();
    });
  }

  for (const [button, direction] of [[rise, 1], [sink, -1]]) {
    if (!button) continue;
    button.addEventListener('pointerdown', event => {
      if (!world() || event.button !== 0) return;
      if (event.pointerType === 'touch') actions.touch?.();
      event.preventDefault(); // Keep existing keyboard focus during a second touch.
      lifts.set(event.pointerId, { button, direction });
      capturePointer(button, event.pointerId);
      actions.wake();
    });
    button.addEventListener('keydown', event => {
      if (!world() || (event.code !== 'Space' && event.code !== 'Enter')) return;
      // Unlike native click activation, these controls need both press and release.
      event.preventDefault();
      if (event.repeat || lifts.has(button)) return;
      lifts.set(button, { button, direction, code: event.code });
      actions.wake();
    });
    button.addEventListener('keyup', event => {
      if (lifts.get(button)?.code !== event.code) return;
      event.preventDefault();
      if (lifts.delete(button)) actions.wake();
    });
    button.addEventListener('blur', () => { if (lifts.delete(button)) actions.wake(); });
  }

  doc.addEventListener('focusin', () => {
    if (world() && !focusInGame()) cancel();
  });
  doc.addEventListener('visibilitychange', () => { if (doc.hidden) cancel(); schedulePoll(); });
  win.addEventListener('blur', () => { foreground = false; schedulePoll(); cancel(); });
  win.addEventListener('focus', () => { foreground = true; schedulePoll(); });
  win.addEventListener('pagehide', () => { inPage = false; schedulePoll(); cancel(); });
  win.addEventListener('pageshow', () => { inPage = true; foreground = doc.hasFocus(); schedulePoll(); });
  win.addEventListener('gamepadconnected', () => schedulePoll());
  win.addEventListener('gamepaddisconnected', event => {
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
    axes(fly) {
      if (!world()) return { ...idle };
      const jump = jumpPending;
      jumpPending = false;
      let up = fly && has('KeyQ', 'Space'), down = fly && has('KeyE', 'KeyC');
      if (fly) for (const { direction } of lifts.values()) {
        if (direction > 0) up = true;
        else down = true;
      }
      return {
        side: clamp(side + has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + pad.side),
        forward: clamp(forward + has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') + pad.forward),
        vertical: fly ? clamp(Number(up) - Number(down) + pad.vertical) : 0,
        turn: clamp(has('KeyL') - has('KeyJ') + pad.turn),
        tilt: clamp(has('KeyI') - has('KeyK') + pad.tilt),
        run: sprintOn || has('ShiftLeft', 'ShiftRight') || pad.run,
        jump,
        crouch: crouchOn || keys.has('KeyC') || pad.crouch,
      };
    },
  };
}
