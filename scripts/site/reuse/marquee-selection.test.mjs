import assert from 'node:assert/strict';
import test from 'node:test';
import { bindMarqueeSelection } from '../../../public/tools/shared/marquee-selection.mjs';

function emit(target, type, properties = {}) {
  const event = new Event(type, { cancelable: true });
  for (const [key, value] of Object.entries(properties)) Object.defineProperty(event, key, { value });
  target.dispatchEvent(event);
  return event;
}

function setup() {
  const view = new EventTarget();
  const surface = new EventTarget();
  const signal = new AbortController();
  const frames = new Map();
  const classes = new Set();
  const phases = [];
  const operations = [];
  let frameId = 0;
  let captured;
  const position = { left: 100, top: 300 };
  const overlay = {
    hidden: true,
    style: new Proxy({}, {
      set(style, key, value) {
        operations.push(`write ${key}`);
        return Reflect.set(style, key, value);
      },
    }),
  };
  view.requestAnimationFrame = (callback) => {
    frames.set(++frameId, callback);
    return frameId;
  };
  view.cancelAnimationFrame = (id) => frames.delete(id);
  Object.assign(surface, {
    ownerDocument: { defaultView: view },
    classList: { add: (name) => classes.add(name), remove: (...names) => names.forEach((name) => classes.delete(name)) },
    clientWidth: 150,
    clientHeight: 100,
    clientLeft: 2,
    clientTop: 3,
    scrollLeft: 0,
    scrollTop: 0,
    getBoundingClientRect: () => {
      operations.push('read surface');
      return position;
    },
    setPointerCapture: (id) => { captured = id; },
    hasPointerCapture: (id) => captured === id,
    releasePointerCapture: () => { captured = undefined; },
  });
  function item(id, x, y, width = 20, height = 20) {
    return {
      id,
      getBoundingClientRect() {
        operations.push(`read ${id}`);
        const left = position.left + surface.clientLeft - surface.scrollLeft + x;
        const top = position.top + surface.clientTop - surface.scrollTop + y;
        return { left, top, right: left + width, bottom: top + height, width, height };
      },
    };
  }
  const cards = [item('first', 10, 10), item('second', 50, 50), item('third', 80, 110), item('hidden', 15, 15, 0, 0)];
  const marquee = bindMarqueeSelection(surface, {
    overlay,
    items: () => cards.values(),
    signal: signal.signal,
    onStart: (event) => phases.push(['start', event.type, Boolean(event.ctrlKey)]),
    onChange: (hits) => {
      operations.push('write selection');
      phases.push(['change', ...hits.map(({ id }) => id)]);
    },
    onEnd: ({ cancelled }) => phases.push(['end', cancelled]),
  });
  function pointer(type, clientX, clientY, options = {}) {
    const properties = {
      clientX, clientY, pointerId: 1, pointerType: 'mouse', isPrimary: true,
      button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1, ...options,
    };
    const event = emit(view, type, properties);
    if (type === 'pointerdown') emit(surface, type, properties);
    return event;
  }
  return {
    view, surface, signal, frames, classes, operations, phases, position, overlay, pointer, marquee,
    captured: () => captured,
    paint() {
      for (const [id, callback] of frames) {
        frames.delete(id);
        callback();
      }
    },
  };
}

test('threshold preserves native clicks and independent controls, and accepts mouse only', () => {
  const { view, phases, frames, pointer, captured } = setup();
  const target = { closest: () => null }; // A preview button or child is eligible.
  assert.equal(pointer('pointerdown', 113, 314, { target }).defaultPrevented, false);
  pointer('pointermove', 115, 316);
  pointer('pointerup', 115, 316);
  assert.equal(emit(view, 'click', { detail: 1 }).defaultPrevented, false);
  for (const options of [{ target: { closest: () => ({}) } }, { pointerType: 'touch' },
    { pointerType: 'pen' }, { button: 2 }, { isPrimary: false }]) {
    pointer('pointerdown', 110, 310, options);
    pointer('pointermove', 170, 370);
    pointer('pointerup', 170, 370);
  }
  assert.equal(captured(), undefined);
  assert.equal(frames.size, 0);
  assert.deepEqual(phases, []);
});

test('captures after threshold, reads geometry once per frame, and uses the final release position', () => {
  const { view, phases, operations, frames, pointer, overlay, captured, paint } = setup();
  pointer('pointerdown', 170, 368, { ctrlKey: true });
  assert.equal(captured(), undefined);
  operations.length = 0;
  pointer('pointermove', 140, 340, { pointerId: 2 });
  assert.equal(frames.size, 0);
  pointer('pointermove', 130, 331);
  pointer('pointermove', 120, 322);
  assert.equal(captured(), 1);
  assert.equal(frames.size, 1);
  assert.deepEqual(phases, [['start', 'pointerdown', true]]);
  assert.deepEqual(operations, []);
  paint();
  assert.deepEqual(operations, ['read surface', 'read first', 'read second', 'read third', 'read hidden',
    'write transform', 'write width', 'write height', 'write selection']);
  assert.deepEqual(phases.at(-1), ['change', 'first', 'second']);
  assert.deepEqual(overlay.style, { transform: 'translate(18px, 19px)', width: '50px', height: '46px' });
  assert.equal(overlay.hidden, false);

  pointer('pointermove', 150, 343);
  pointer('pointerup', 153, 344);
  assert.deepEqual(phases.slice(-2), [['change', 'second'], ['end', false]]);
  assert.equal(frames.size, 0);
  assert.equal(captured(), undefined);
  assert.equal(overlay.hidden, true);
  assert.equal(emit(view, 'click', { detail: 0 }).defaultPrevented, false);
  assert.equal(emit(view, 'click', { detail: 1, pointerType: 'touch', pointerId: 3 }).defaultPrevented, false);
  assert.equal(emit(view, 'click', { detail: 1, pointerType: 'mouse', pointerId: 1 }).defaultPrevented, true);
  assert.equal(emit(view, 'click', { detail: 1, pointerType: 'mouse', pointerId: 1 }).defaultPrevented, false);
});

test('reports an empty starting hit set and only notifies when that set changes', () => {
  const { phases, pointer, paint } = setup();
  pointer('pointerdown', 108, 310);
  pointer('pointermove', 108, 325);
  paint();
  pointer('pointermove', 109, 330);
  paint();
  pointer('pointerup', 120, 330);
  assert.deepEqual(phases, [['start', 'pointerdown', false], ['change'], ['change', 'first'], ['end', false]]);
});

test('keeps the origin in content coordinates across page and nested surface scroll', () => {
  const { view, surface, phases, position, pointer, overlay, paint } = setup();
  pointer('pointerdown', 109, 310);
  pointer('pointermove', 179, 370);
  paint();
  assert.deepEqual(phases.at(-1), ['change', 'first', 'second']);

  position.top -= 22;
  surface.scrollTop += 45;
  emit(view, 'scroll');
  paint();
  assert.deepEqual(phases.at(-1), ['change', 'first', 'second']);
  assert.deepEqual(overlay.style, { transform: 'translate(7px, 45px)', width: '70px', height: '89px' });

  pointer('pointerup', 198, 520);
  assert.deepEqual(phases.slice(-2), [['change', 'first', 'second', 'third'], ['end', false]]);
});

test('commits movement reported only on release and resets suppression on the next mouse press', () => {
  const { view, phases, pointer } = setup();
  pointer('pointerdown', 110, 310);
  pointer('pointerup', 165, 360);
  assert.deepEqual(phases, [['start', 'pointerdown', false], ['change', 'first', 'second'], ['end', false]]);
  pointer('pointerdown', 115, 315);
  pointer('pointerup', 115, 315);
  assert.equal(emit(view, 'click', { detail: 1 }).defaultPrevented, false);
});

for (const [trigger, interrupt] of Object.entries({
  Escape: ({ view }) => assert.equal(emit(view, 'keydown', { key: 'Escape' }).defaultPrevented, true),
  pointercancel: ({ view }) => emit(view, 'pointercancel', { pointerId: 1 }),
  lostpointercapture: ({ view }) => emit(view, 'lostpointercapture', { pointerId: 1 }),
  blur: ({ view }) => emit(view, 'blur'),
  cancel: ({ marquee }) => marquee.cancel(),
  abort: ({ signal }) => signal.abort(),
})) {
  test(`${trigger} cancels selection once and releases capture`, () => {
    const state = setup();
    const { classes, frames, view, phases, pointer, overlay, captured, paint } = state;
    pointer('pointerdown', 110, 310);
    assert.equal(emit(state.surface, 'dragstart').defaultPrevented, true);
    pointer('pointermove', 140, 340);
    paint();
    pointer('pointermove', 150, 350);
    interrupt(state);
    assert.equal(captured(), undefined);
    assert.equal(frames.size, 0);
    assert.equal(classes.size, 0);
    assert.equal(overlay.hidden, true);
    assert.equal(emit(state.surface, 'dragstart').defaultPrevented, false);
    pointer('pointerup', 160, 360);
    assert.deepEqual(phases, [['start', 'pointerdown', false], ['change', 'first'], ['end', true]]);
    if (trigger === 'Escape') assert.equal(emit(view, 'click', { detail: 1 }).defaultPrevented, true);
    if (trigger === 'abort') {
      pointer('pointerdown', 110, 310);
      pointer('pointermove', 150, 350);
      assert.equal(frames.size, 0);
    }
  });
}
