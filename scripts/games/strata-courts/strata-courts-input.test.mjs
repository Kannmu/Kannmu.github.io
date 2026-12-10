import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPointerLock, navigation } from '../../../public/games/shared/navigation.js';
import { navigation as legacyCastleNavigation } from '../../../public/games/infinite-castle/navigation.js';
import { navigation as legacyStrataNavigation } from '../../../public/games/strata-courts/navigation.js';

const idle = { side: 0, forward: 0, turn: 0, tilt: 0, run: false, jump: false, crouch: false };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function send(target, type, data = {}) {
  const event = Object.assign(new Event(type, { cancelable: true }), data);
  target.dispatchEvent(event);
  return event;
}

function fixture({ url = 'https://kannmu.com/games/strata-courts/', webdriver, castle = false,
  diagnostics = false, signal, legacy = false } = {}) {
  const win = new EventTarget(), doc = new EventTarget(), timers = new Map(), pads = [];
  const listenerCapture = new Map();
  const addEventListener = doc.addEventListener.bind(doc);
  doc.addEventListener = (type, listener, options) => {
    listenerCapture.set(type, Boolean(options === true || options?.capture));
    addEventListener(type, listener, options);
  };
  let nextTimer = 0, exits = 0;
  win.setTimeout = (fn, delay) => { timers.set(++nextTimer, { fn, delay }); return nextTimer; };
  win.clearTimeout = id => timers.delete(id);
  win.location = new URL(url);
  win.navigator = { webdriver, getGamepads: () => pads };
  doc.defaultView = win;
  doc.body = doc.activeElement = {};
  doc.hasFocus = () => true;
  doc.exitPointerLock = () => { exits++; }; // Browser dispatch is asynchronous.
  const locks = () => exits;
  function element(tagName = 'BUTTON') {
    const el = new EventTarget(), classes = new Set(), captures = new Set(), attributes = new Map();
    el.tagName = tagName;
    el.ownerDocument = doc;
    el.style = { setProperty(name, value) { this[name] = value; }, transform: '' };
    el.classList = { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name) };
    el.getBoundingClientRect = () => ({ top: 0, bottom: 200, left: 0, right: 400 });
    el.setAttribute = (name, value) => attributes.set(name, value);
    el.getAttribute = name => attributes.get(name);
    el.focus = () => {
      if (doc.activeElement === el) return;
      const previous = doc.activeElement;
      doc.activeElement = el;
      if (previous instanceof EventTarget) send(previous, 'blur');
      send(doc, 'focusin');
    };
    el.setPointerCapture = id => captures.add(id);
    el.hasPointerCapture = id => captures.has(id);
    el.releasePointerCapture = id => { captures.delete(id); send(el, 'lostpointercapture', { pointerId: id }); };
    return el;
  }
  const canvas = element('CANVAS'), stick = element('DIV'), field = element('SELECT'), hud = element();
  stick.firstElementChild = element('SPAN');
  canvas.getBoundingClientRect = () => ({ left: 10, top: 20, width: 400 });
  const buttons = Object.fromEntries((castle ? ['jump', 'crouch', 'sprint', 'rise', 'sink'] : ['jump', 'crouch', 'sprint'])
    .map(key => [key, element()]));
  const history = { wakes: 0, toggles: 0, locks: [], errors: 0, looks: [], pauses: 0, menus: 0, touches: 0, cancels: 0,
    inspections: [], comparisons: 0 };
  const hooks = {};
  const buildNavigation = !legacy ? navigation : castle ? legacyCastleNavigation : legacyStrataNavigation;
  const input = buildNavigation(canvas, stick, buttons, {
    wake: () => history.wakes++, map: () => { history.toggles++; hooks.toggle?.(); },
    look: (...delta) => history.looks.push(delta), lock: state => history.locks.push(state),
    lockError: () => history.errors++, touch: () => history.touches++, cancel: () => history.cancels++,
    pause: () => { history.pauses++; hooks.pause?.(); }, menu: () => { history.menus++; hooks.menu?.(); },
    ...(diagnostics ? { inspect: reverse => history.inspections.push(reverse), compare: () => history.comparisons++ } : {}),
  }, { signal, ...(!castle && !legacy ? { capturePointerEnd: true } : {}) });
  function poll() {
    assert.equal(timers.size, 1);
    const [id, { fn }] = timers.entries().next().value;
    timers.delete(id);
    fn();
  }
  const delay = () => timers.values().next().value?.delay;
  const key = (code, type = 'keydown', data, target = doc) => {
    const event = send(target, type, { code, ...data });
    if (target !== doc) doc.dispatchEvent(event);
    return event;
  };
  const pointer = (target, type, pointerId, clientX, clientY, pointerType = 'touch') => {
    const data = { pointerId, button: 0, clientX, clientY, pointerType, isPrimary: pointerId === 1 };
    if (type === 'pointerup' || type === 'pointercancel') send(doc, type, data);
    return send(target, type, data);
  };
  const setLock = (value, signal = true) => {
    doc.pointerLockElement = value ? canvas : null;
    if (signal) send(doc, 'pointerlockchange');
  };
  return { win, doc, canvas, stick, field, hud, buttons, history, hooks, timers, pads, input, poll, delay, key, pointer, locks, setLock,
    listenerCapture };
}

function standardPad(index = 0) {
  return { index, id: `Controller ${index}`, mapping: 'standard', connected: true,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
}

test('Strata runs inspection and compare only once per keypress while preserving pointer-end capture', () => {
  for (const legacy of [false, true]) {
    const { canvas, input, key, history, listenerCapture } = fixture({ diagnostics: true, legacy });
    assert.equal(listenerCapture.get('pointerup'), true);
    assert.equal(listenerCapture.get('pointercancel'), true);
    input.enable(true);
    assert.equal(key('KeyB').defaultPrevented, false, 'unfocused controls do not intercept shortcuts');
    canvas.focus();
    assert.equal(key('KeyB', 'keydown', { shiftKey: false }).defaultPrevented, true);
    assert.equal(key('KeyB', 'keydown', { shiftKey: true }).defaultPrevented, true);
    assert.equal(key('KeyB', 'keydown', { repeat: true }).defaultPrevented, true);
    assert.equal(key('KeyV').defaultPrevented, true);
    assert.equal(key('KeyV', 'keydown', { repeat: true }).defaultPrevented, true);
    assert.deepEqual(history.inspections, [false, true]);
    assert.equal(history.comparisons, 1);
  }
});

test('Castle preserves native lift-button activation, bubble cleanup and abortable listeners', () => {
  for (const legacy of [false, true]) {
    const controller = new AbortController();
    const { buttons, input, key, listenerCapture } = fixture({ castle: true, signal: controller.signal, legacy });
    assert.equal(listenerCapture.get('pointerup'), false);
    assert.equal(listenerCapture.get('pointercancel'), false);
    input.enable(true);
    for (const button of [buttons.rise, buttons.sink]) {
      button.focus();
      assert.equal(key('Space', 'keydown', {}, button).defaultPrevented, false);
      assert.equal(key('KeyW').defaultPrevented, true);
      assert.deepEqual(input.axes(), { ...idle, forward: 1 });
      key('KeyW', 'keyup');
      for (const code of ['KeyB', 'KeyV']) assert.equal(key(code).defaultPrevented, false);
    }
    controller.abort();
    assert.equal(key('KeyW').defaultPrevented, false);
    assert.deepEqual(input.axes(), idle);
    input.enable(false);
  }
});

test('keyboard aliases, first-person movement and exact-once jump and map edges', () => {
  const { canvas, field, input, key, history } = fixture();
  input.enable(true);
  assert.equal(key('ArrowRight').defaultPrevented, false);
  canvas.focus();
  assert.equal(key('ArrowRight').defaultPrevented, true);
  key('ArrowUp'); key('KeyW'); key('KeyL'); key('KeyI'); key('ShiftLeft');
  key('Space'); key('Space', 'keydown', { repeat: true });
  assert.deepEqual(input.axes(), { ...idle, side: 1, forward: 1, turn: 1, tilt: 1, run: true, jump: true });
  assert.equal(input.axes().jump, false);
  for (const code of ['KeyQ', 'KeyE', 'KeyV']) assert.equal(key(code).defaultPrevented, false);
  key('KeyM'); key('KeyM'); key('KeyM', 'keydown', { repeat: true });
  assert.equal(history.toggles, 1);
  field.focus();
  assert.deepEqual(input.axes(), idle);
  assert.equal(key('Escape').defaultPrevented, false, 'let the native select handle Escape');
  assert.equal(history.pauses, 0);
  canvas.focus();
  key('KeyW', 'keydown', { repeat: true });
  assert.deepEqual(input.axes(), idle);
});

test('C and W crouch-walk while close-tab shortcuts are intercepted only in focused play', () => {
  const { canvas, field, input, key } = fixture();
  const closeTab = { ctrlKey: true, key: 'w' };
  assert.equal(key('KeyW', 'keydown', closeTab).defaultPrevented, false);
  input.enable(true);
  field.focus();
  assert.equal(key('KeyW', 'keydown', closeTab).defaultPrevented, false);
  canvas.focus();
  assert.equal(key('ControlLeft', 'keydown', { ctrlKey: true }).defaultPrevented, false);
  assert.equal(key('KeyW', 'keydown', closeTab).defaultPrevented, true);
  assert.equal(key('KeyW', 'keydown', { ...closeTab, repeat: true }).defaultPrevented, true);
  assert.equal(key('KeyR', 'keydown', { ctrlKey: true }).defaultPrevented, false);
  assert.deepEqual(input.axes(), idle);
  key('ControlLeft', 'keyup'); key('KeyC'); key('KeyW');
  assert.deepEqual(input.axes(), { ...idle, crouch: true, forward: 1 });
  key('KeyC', 'keyup'); key('KeyW', 'keyup');
  assert.deepEqual(input.axes(), idle);
  input.enable(false);
  assert.equal(key('KeyW', 'keydown', closeTab).defaultPrevented, false);
});

test('unlocked Escape pauses from the HUD once and consumes held or queued input', () => {
  const { input, key, canvas, hud, history } = fixture();
  input.enable(true);
  canvas.focus();
  key('Space');
  hud.focus();
  assert.equal(key('Escape').defaultPrevented, true);
  key('Escape', 'keydown', { repeat: true });
  assert.equal(history.pauses, 1);
  assert.deepEqual(input.axes(), idle);
  input.enable(false); input.enable(true); canvas.focus();
  key('Space', 'keydown', { repeat: true });
  assert.equal(input.axes().jump, false);
});

test('local debug origins request raw mouse input like a published page', () => {
  for (const url of ['http://127.0.0.1/', 'http://127.0.0.2/', 'http://[::1]/',
    'http://localhost:44198/', 'http://games.localhost./', 'file:///site/index.html']) {
    const { canvas, input } = fixture({ url });
    const calls = [];
    canvas.requestPointerLock = options => { calls.push(options); };
    input.enable(true);
    input.capture();
    assert.deepEqual(calls, [{ unadjustedMovement: true }], url);
  }
});

test('automation and the explicit opt-out keep native pointer lock off', () => {
  const modes = [
    ['automated public site', { webdriver: true }],
    ['explicit opt-out', { url: 'https://kannmu.com/games/strata-courts/?seed=sun-court&no-pointer-lock' }],
  ];
  for (const [mode, options] of modes) {
    const { input, key, doc, canvas, history, pointer } = fixture(options);
    const requests = [];
    canvas.requestPointerLock = options => requests.push(options);
    input.enable(true);
    input.capture();
    assert.equal(doc.activeElement, canvas, mode);
    key('KeyW');
    assert.equal(input.axes().forward, 1, mode);
    pointer(canvas, 'pointerdown', 1, 10, 10, 'mouse');
    pointer(canvas, 'pointermove', 1, 20, 15, 'mouse');
    assert.equal(history.looks.length, 1, mode);
    assert.equal(key('Escape').defaultPrevented, true, mode);
    input.enable(true); input.capture();
    assert.deepEqual(requests, [], mode);
  }
});

test('legacy Pointer Lock acquires synchronously and browser Escape only pauses on unlock', () => {
  const { input, key, doc, canvas, history, locks, setLock } = fixture();
  input.enable(true);
  let requests = 0;
  canvas.requestPointerLock = () => { requests++; };
  input.capture(); input.capture();
  assert.equal(requests, 1);
  assert.equal(doc.activeElement, canvas);
  setLock(true);
  input.capture();
  assert.equal(requests, 1, 'capture is not a toggle');
  assert.deepEqual(history.locks, [true]);
  send(doc, 'mousemove', { movementX: 20, movementY: -10, buttons: 0 });
  input.flushLook();
  close(history.looks[0][0], .045); close(history.looks[0][1], -.0225);
  key('KeyW');
  input.clear();
  assert.equal(doc.pointerLockElement, canvas);
  assert.equal(locks(), 0);
  key('Space');
  assert.equal(key('Escape').defaultPrevented, false);
  assert.equal(history.pauses, 0);
  setLock(false);
  key('Escape', 'keydown', { repeat: true });
  assert.equal(history.pauses, 1);
  assert.deepEqual(history.locks, [true, false]);
  assert.deepEqual(input.axes(), idle);
});

test('Promise rejection, legacy error and unsupported APIs report once; free drag works with a pad', async () => {
  const { doc, canvas, input, history, pointer, pads, poll } = fixture();
  input.enable(true);
  pads[0] = standardPad(); poll();
  input.capture();
  assert.equal(history.errors, 1);
  canvas.requestPointerLock = () => Promise.reject(new Error('denied'));
  input.capture();
  send(doc, 'pointerlockerror');
  await Promise.resolve();
  send(doc, 'pointerlockerror');
  await Promise.resolve();
  assert.equal(history.errors, 2);
  const legacyRequests = [];
  canvas.requestPointerLock = options => { legacyRequests.push(options); };
  input.capture();
  send(doc, 'pointerlockerror'); send(doc, 'pointerlockerror'); send(doc, 'pointerlockerror');
  assert.deepEqual(legacyRequests, [{ unadjustedMovement: true }, undefined]);
  assert.equal(history.errors, 3);
  pointer(canvas, 'pointermove', 2, 10, 10, 'mouse');
  assert.equal(history.looks.length, 0);
  pointer(canvas, 'pointerdown', 2, 10, 10, 'mouse');
  pointer(canvas, 'pointermove', 2, 20, 15, 'mouse');
  close(history.looks[0][0], .034); close(history.looks[0][1], .017);
  canvas.releasePointerCapture(2);
  pointer(canvas, 'pointermove', 2, 25, 16, 'mouse');
  assert.equal(history.looks.length, 1);
});

test('raw pointer lock retries standard lock on unsupported platforms and keeps one lock lifecycle', async () => {
  const { input, canvas, doc, history, setLock } = fixture();
  const requests = [];
  const unsupported = new DOMException('Raw input permission denied', 'NotAllowedError');
  canvas.requestPointerLock = options => {
    requests.push(options);
    if (options) return Promise.reject(unsupported);
    setLock(true, false);
    return Promise.resolve();
  };
  input.enable(true);
  input.capture();
  assert.deepEqual(requests, [{ unadjustedMovement: true }]);
  send(doc, 'pointerlockerror');
  await Promise.resolve();
  send(doc, 'pointerlockerror');
  await Promise.resolve();
  send(doc, 'pointerlockchange');
  assert.deepEqual(requests, [{ unadjustedMovement: true }, undefined]);
  assert.deepEqual(history.locks, [true]);
  assert.equal(history.errors, 0);

  setLock(false);
  input.enable(true);
  input.capture();
  input.cancel();
  await Promise.resolve();
  assert.deepEqual(requests, [{ unadjustedMovement: true }, undefined, { unadjustedMovement: true }]);
  assert.equal(history.errors, 0);
});

test('the explicit opt-out is checked again before an asynchronous fallback', async () => {
  const { input, canvas, win } = fixture();
  const requests = [];
  canvas.requestPointerLock = options => {
    requests.push(options);
    return Promise.reject(new DOMException('Raw mouse input is unavailable', 'NotSupportedError'));
  };
  input.enable(true);
  input.capture();
  win.location.search = '?no-pointer-lock';
  await Promise.resolve();
  assert.deepEqual(requests, [{ unadjustedMovement: true }]);
});

test('locked look caps fast samples without losing direction and clears pending motion on unlock', () => {
  const { input, doc, history, setLock } = fixture();
  const move = (movementX, movementY) => send(doc, 'mousemove', { movementX, movementY, buttons: 0 });
  input.enable(true);
  setLock(true, false);
  move(30, -20);
  setLock(true);
  move(34, -17); move(42, -21); move(Infinity, 1);
  assert.equal(history.wakes, 1);
  assert.equal(history.looks.length, 0, 'each frame flushes the batch exactly once');
  input.flushLook();
  close(history.looks[0][0], 76 * .00225);
  close(history.looks[0][1], -38 * .00225);

  move(900, -900);
  input.flushLook();
  close(history.looks[1][0], .48 / Math.sqrt(2));
  close(history.looks[1][1], -.48 / Math.sqrt(2));

  move(-100, 100); move(-160, 160); move(-140, 140);
  input.flushLook();
  const [dx, dy] = history.looks[2];
  assert.ok(dx < -.25 && dy > .25 && Math.hypot(dx, dy) < .5);
  input.flushLook();
  move(12, -24);
  setLock(false);
  input.flushLook();
  assert.equal(history.looks.length, 3);
});

test('Promise acquisition, proactive exits and late lock after cancellation do not pause', async () => {
  const { input, canvas, doc, history, locks, setLock } = fixture();
  input.enable(true);
  let resolve;
  canvas.requestPointerLock = () => new Promise(done => { resolve = done; });
  input.capture();
  setLock(true, false); resolve(); await Promise.resolve();
  send(doc, 'pointerlockchange');
  assert.deepEqual(history.locks, [true]);
  input.cancel(); input.cancel();
  assert.equal(locks(), 1);
  setLock(false);
  assert.deepEqual(history.locks, [true, false]);
  input.capture(); input.enable(false);
  setLock(true); resolve(); await Promise.resolve();
  assert.equal(locks(), 2);
  setLock(false);
  assert.deepEqual(history.locks, [true, false]);
  assert.equal(history.pauses, 0);
  assert.equal(history.errors, 0);
});

test('simultaneous touch movement, look and jump survive independent cancellation', () => {
  const { canvas, stick, buttons, input, history, pointer } = fixture();
  const { jump, crouch, sprint } = buttons;
  input.enable(true);
  pointer(canvas, 'pointerdown', 1, 80, 140);
  pointer(canvas, 'pointerdown', 2, 320, 140);
  pointer(canvas, 'pointermove', 1, 80, 90);
  pointer(canvas, 'pointermove', 2, 350, 130);
  assert.equal(input.axes().forward, 1);
  assert.equal(history.looks.length, 1);
  assert.equal(stick.classList.contains('drag'), true);
  assert.equal(stick.style['--stick-x'], '70px');
  pointer(jump, 'pointerdown', 5, 380, 90);
  assert.equal(input.axes().jump, true);
  send(jump, 'click', { detail: 1 });
  assert.equal(input.axes().jump, false);
  send(jump, 'click', { detail: 0 });
  assert.equal(input.axes().jump, true);
  pointer(crouch, 'pointerdown', 6, 380, 110);
  pointer(crouch, 'pointerup', 6, 380, 110);
  send(crouch, 'click', { detail: 1 }); // Some browsers synthesize this; others don't.
  send(sprint, 'click', { detail: 0 });
  assert.equal(crouch.getAttribute('aria-pressed'), 'true');
  assert.equal(sprint.getAttribute('aria-pressed'), 'true');
  assert.equal(input.axes().run, true);
  assert.equal(input.axes().crouch, true);
  pointer(crouch, 'pointerdown', 7, 380, 110);
  pointer(crouch, 'pointercancel', 7, 380, 110);
  pointer(crouch, 'pointerdown', 8, 380, 110);
  pointer(crouch, 'pointerup', 8, 410, 110);
  assert.equal(input.axes().crouch, true);
  assert.equal(history.touches, 6);
  canvas.releasePointerCapture(1);
  assert.equal(input.axes().forward, 0);
  pointer(canvas, 'pointermove', 2, 360, 135);
  assert.equal(history.looks.length, 2);
  input.clear();
  assert.equal(canvas.hasPointerCapture(2), false);
  assert.equal(crouch.getAttribute('aria-pressed'), 'false');
  assert.equal(sprint.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(input.axes(), idle);
});

test('blur and visibility release active first-person input', () => {
  const { canvas, doc, win, input, key, timers, history } = fixture();
  input.enable(true);
  canvas.focus();
  key('Space'); key('KeyW');
  send(win, 'blur');
  assert.equal(timers.size, 0);
  assert.deepEqual(input.axes(), idle);
  send(win, 'focus');
  assert.deepEqual(input.axes(), idle);
  assert.equal(timers.size, 1);
  doc.hidden = true;
  send(doc, 'visibilitychange');
  assert.equal(timers.size, 0);
  assert.equal(history.pauses, 0);
});

test('standard pad has independent radial dead zones, hold controls and no idle render wakes', () => {
  const { input, pads, poll, delay, history, hooks, win } = fixture();
  input.enable(true);
  poll();
  const pad = standardPad(1);
  pads[0] = { ...standardPad(), mapping: '' };
  pads[1] = pad;
  pad.axes = [.10, -.12, .13, -.15];
  poll(); poll();
  assert.deepEqual(input.axes(), idle);
  assert.equal(history.wakes, 0);
  assert.ok(delay() >= 30);
  pad.axes = [.6, -.8, .8, -.6];
  pad.buttons[0].pressed = pad.buttons[1].pressed = pad.buttons[10].pressed = true;
  pad.buttons[7].value = 1;
  poll();
  const a = input.axes();
  close(a.side, .6); close(a.forward, .8); close(a.turn, .8); close(a.tilt, .6);
  assert.equal(a.run, true); assert.equal(a.crouch, true);
  assert.equal(a.jump, true); assert.equal('vertical' in a, false);
  assert.ok(delay() <= 16);
  const wakes = history.wakes;
  poll();
  assert.equal(history.wakes, wakes, 'stable active controls drive only the scene loop');
  assert.equal(input.axes().jump, false);
  hooks.toggle = input.clear;
  pad.buttons[3].pressed = true;
  poll(); poll();
  assert.equal(history.toggles, 1);
  assert.deepEqual(input.axes(), idle);
  pad.axes.fill(0);
  pad.buttons.forEach(button => { button.pressed = false; button.value = 0; });
  poll();
  pad.axes[0] = 1;
  poll();
  assert.equal(input.axes().side, 1);
  pad.connected = false;
  send(win, 'gamepaddisconnected', { gamepad: pad });
  assert.deepEqual(input.axes(), idle);
});

test('menu polling is opt-in and held Start/A cannot carry pause into resume or jump', () => {
  const { input, pads, timers, poll, delay, history, hooks } = fixture();
  pads[0] = standardPad();
  const [a, start] = [pads[0].buttons[0], pads[0].buttons[9]];
  assert.equal(timers.size, 0);
  input.menu(true);
  a.pressed = true;
  poll(); poll();
  assert.equal(history.menus, 0, 'must first see release before acting on a new pad');
  assert.ok(delay() >= 80);
  a.pressed = false;
  poll();
  hooks.menu = () => { input.enable(true); input.menu(false); };
  hooks.pause = () => { input.enable(false); input.menu(true); };
  a.pressed = true;
  poll(); poll();
  assert.equal(history.menus, 1);
  assert.equal(input.axes().jump, false);
  a.pressed = false; poll();
  start.pressed = true; poll(); poll();
  assert.equal(history.pauses, 1);
  assert.equal(history.menus, 1);
  a.pressed = true; poll(); // Start is still down; changing confirm buttons isn't a release.
  assert.equal(history.menus, 1);
  start.pressed = a.pressed = false; poll();
  start.pressed = true; poll(); poll();
  assert.equal(history.menus, 2);
  assert.equal(history.pauses, 1);
  input.enable(false);
  assert.equal(timers.size, 0);
});

function standaloneLock(options) {
  const doc = new EventTarget(), canvas = new EventTarget(), timers = new Map(), history = [];
  let exits = 0, id = 0;
  doc.defaultView = {
    setTimeout(fn, delay) { timers.set(++id, { fn, delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  canvas.ownerDocument = doc;
  doc.exitPointerLock = () => { exits++; };
  const setLock = (value, signal = true) => {
    doc.pointerLockElement = value ? canvas : null;
    if (signal) send(doc, 'pointerlockchange');
  };
  const lock = createPointerLock(canvas, {
    onChange: (...event) => history.push(event), onError: () => history.push('error'), ...options,
  });
  return { doc, canvas, setLock, locks: () => exits, timers, lock, history };
}

test('standalone lock retries only NotSupportedError on Promise or synchronous error paths', async () => {
  const { lock, doc, canvas, history, setLock } = standaloneLock();
  const calls = [];
  canvas.requestPointerLock = options => {
    calls.push(options);
    return Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  };
  lock.request();
  send(doc, 'pointerlockerror'); // Not a second source of failure for Promise implementations.
  await Promise.resolve();
  assert.deepEqual(calls, [{ unadjustedMovement: true }]);
  assert.deepEqual(history, ['error']);
  assert.equal(lock.busy, false);
  canvas.requestPointerLock = options => {
    calls.push(options);
    if (options) throw new DOMException('Raw not supported', 'NotSupportedError');
    setLock(true, false);
    return Promise.resolve();
  };
  lock.request();
  await Promise.resolve();
  send(doc, 'pointerlockchange');
  assert.deepEqual(calls.slice(1), [{ unadjustedMovement: true }, undefined]);
  assert.deepEqual(history, ['error', [true, false]]);
  setLock(false);
  assert.deepEqual(history.at(-1), [false, false]);
});

test('standalone legacy no-op becomes retryable and rejects unsolicited late capture', () => {
  const controller = new AbortController();
  const { lock, doc, canvas, history, setLock, locks, timers } = standaloneLock({ signal: controller.signal, legacyTimeout: 800 });
  const requests = [];
  canvas.requestPointerLock = options => { requests.push(options); };
  lock.request();
  send(doc, 'pointerlockerror');
  assert.deepEqual(requests, [{ unadjustedMovement: true }, undefined]);
  assert.equal(timers.size, 1, 'only the active attempt owns a timeout');
  const { delay, fn } = timers.values().next().value;
  assert.equal(delay, 800);
  fn(); // No event or Promise is returned by the browser.
  assert.equal(timers.size, 0);
  assert.equal(lock.busy, false);
  assert.deepEqual(history, ['error']);
  setLock(true);
  assert.equal(locks(), 1);
  assert.equal(lock.active, false);
  assert.deepEqual(history, ['error']);
  setLock(false);
  lock.request();
  setLock(true);
  assert.equal(lock.active, true);
  controller.abort();
  assert.equal(locks(), 2);
  setLock(false);
  assert.deepEqual(history, ['error', [true, false]]);
});
