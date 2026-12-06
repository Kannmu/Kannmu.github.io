import { clamp } from './core.mjs';
import { angularStroke, applyStroke, DT, edgeCrossings, gripTorque, hubRadius, pointerPoint, stepWheel, toothCrossings } from './physics.mjs';

const keyTorque = 58;

export function createMotion({ surface, rotor, track, feedback, canTurn, findDivider, editDivider, onEdit, onStart, onRest, paint }) {
  const doc = surface.ownerDocument, view = doc.defaultView;
  const reduce = view.matchMedia('(prefers-reduced-motion: reduce)');
  const keys = new Set();
  const axisFor = key => key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  let frame = 0, previousTime = null, carry = 0, hiddenAt = null;
  let running = false, contact = null, pawl = 0, pawlSpeed = 0;
  let connected = false, inView = true, padIndex = null;

  function gamepads() {
    try { return view.navigator.getGamepads?.() ?? []; } catch { return []; }
  }

  function pollPads() {
    connected = Array.from(gamepads()).some(pad => pad?.connected);
    wake();
  }

  function wake() {
    if (!frame && !doc.hidden && (running || pawl || pawlSpeed || (connected && inView && doc.hasFocus()))) {
      frame = view.requestAnimationFrame(advance);
    }
  }

  function begin(index = null) {
    padIndex = index;
    if (!running) {
      running = true;
      onStart();
    }
    wake();
  }

  function rest(pad, sound = true) {
    running = false;
    rotor.velocity = 0;
    padIndex = null;
    if (sound) feedback.tick({ landing: true, pad });
    onRest();
  }

  function advance(now) {
    frame = 0;
    carry += previousTime === null ? DT : clamp((now - previousTime) / 1000, 0, .068);
    previousTime = now;
    const pads = connected && inView && doc.hasFocus() ? gamepads() : [];
    let padDrive = 0, drivingPad;
    if (canTurn() && !contact?.gripping && !keys.size) {
      for (const pad of pads) {
        if (!pad?.connected) continue;
        const x = clamp(pad.axes[0] || 0, -1, 1);
        const drive = Math.sign(x) * (Math.max(0, Math.abs(x) - .19) / .81) ** 1.4;
        if (Math.abs(drive) > Math.abs(padDrive)) { padDrive = drive; drivingPad = pad; }
      }
    }
    const keyDirection = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    const drive = keyDirection * keyTorque + padDrive * 75;
    if (drivingPad && drive && carry >= DT && padIndex !== drivingPad.index) {
      feedback.unlock();
      begin(drivingPad.index);
    }
    const pad = pads[padIndex] ?? null;
    let count = 0, accent = false, landed = false;
    const paintFrame = running || pawl !== 0 || pawlSpeed !== 0;
    while (carry >= DT) {
      carry -= DT;
      if (running) {
        const from = rotor.angle;
        const held = contact?.gripping && contact.onRim;
        // A moving finger transfers momentum in sample(); only a held finger
        // brakes the wheel. Don't apply both forces during the same flick.
        const pushing = held && now - contact.fastAt < 40;
        const torque = held ? (pushing ? 0 : gripTorque(rotor, contact)) : drive;
        stepWheel(rotor, track(), torque, reduce.matches && !held && !drive);
        const teeth = toothCrossings(from, rotor.angle), edges = edgeCrossings(track(), from, rotor.angle);
        if (teeth || edges) {
          count += Math.max(Math.abs(teeth), Math.abs(edges));
          accent ||= edges !== 0;
          if (!reduce.matches) pawlSpeed = clamp(pawlSpeed + Math.sign(teeth || edges) * ((edges ? 8 : 4) + Math.min(4, Math.abs(rotor.velocity) * .15)), -13, 13);
        }
        if (rotor.velocity === 0 && !held && !drive) { landed = true; break; }
      }
      if (reduce.matches) {
        pawl = pawlSpeed = 0;
      } else if (pawl || pawlSpeed) {
        pawlSpeed += (-580 * pawl - 24 * pawlSpeed) * DT;
        pawl = clamp(pawl + pawlSpeed * DT, -.35, .35);
        if (Math.abs(pawl) < .001 && Math.abs(pawlSpeed) < .025) pawl = pawlSpeed = 0;
      }
    }
    if (landed) rest(pad);
    else if (count) feedback.tick({ count, speed: rotor.velocity, accent, pad });
    if (paintFrame) paint(pawl);
    wake();
    if (!frame) { previousTime = null; carry = 0; }
  }

  function sample(event) {
    const g = contact;
    const point = pointerPoint(event, g.rect), travel = angularStroke(g.point, point);
    const time = (event.timeStamp - g.time) / 1000;
    g.time = event.timeStamp;
    g.point = point;
    if (travel === null) {
      g.onRim = false;
      g.travel = 0;
      return;
    }
    if (!g.onRim) {
      g.onRim = true;
      g.gripping = false;
      g.since = event.timeStamp - Math.max(0, time) * 1000;
    }
    if (!travel) return;
    if (!g.gripping) {
      g.travel += travel;
      if (Math.abs(g.travel) * g.startRadius * g.rect.width < 4) return;
      g.gripping = true;
      g.target = rotor.angle;
      surface.dataset.grabbed = '';
    }
    const movement = g.travel || travel;
    const elapsed = g.travel ? Math.max(time, (event.timeStamp - g.since) / 1000) : time;
    g.travel = 0;
    if (g.divider >= 0) {
      editDivider(g.divider, movement);
      g.edited = true;
    } else {
      g.grip = clamp(point.radius / .4, .45, 1);
      const fast = applyStroke(rotor, movement, elapsed, g.grip, reduce.matches);
      if (fast) {
        g.fastAt = event.timeStamp;
        g.target = rotor.angle;
      } else {
        if (event.timeStamp - g.fastAt < 40) g.target = rotor.angle;
        g.fastAt = -Infinity;
        g.target += movement;
      }
      begin();
    }
  }

  surface.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || contact) return;
    const rect = surface.getBoundingClientRect(), point = pointerPoint(event, rect);
    if (point.radius < hubRadius || point.radius > .485) return;
    const divider = findDivider(point.angle);
    if (divider < 0 && !canTurn()) return;
    surface.setPointerCapture(event.pointerId);
    surface.focus({ preventScroll: true });
    contact = { id: event.pointerId, rect, point, startRadius: point.radius, since: event.timeStamp, time: event.timeStamp, fastAt: -Infinity, divider, travel: 0, onRim: true, gripping: false };
    feedback.unlock(event.isTrusted && event.pointerType === 'mouse');
  });
  surface.addEventListener('pointermove', event => {
    if (contact?.id !== event.pointerId) return;
    const samples = event.getCoalescedEvents?.();
    if (samples?.length) for (const input of samples) sample(input);
    else sample(event);
  });

  // Some iOS builds permit Web Audio only in the native touchend callback.
  // It can arrive after lostpointercapture has cleared the simulated contact.
  surface.addEventListener('touchend', event => { if (event.isTrusted) feedback.unlock(true); }, { passive: true });

  function release(event) {
    const g = contact;
    if (!g || (event && event.pointerId !== g.id)) return;
    if (event?.type === 'pointerup') {
      if (pointerPoint(event, g.rect).angle !== g.point.angle) sample(event);
      feedback.unlock(event.isTrusted);
    }
    contact = null;
    delete surface.dataset.grabbed;
    if (surface.hasPointerCapture(g.id)) surface.releasePointerCapture(g.id);
    if (g.edited) onEdit();
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) surface.addEventListener(name, release);

  surface.addEventListener('keydown', event => {
    const direction = axisFor(event.key);
    if (!direction || event.altKey || event.metaKey || event.ctrlKey || !canTurn()) return;
    event.preventDefault();
    if (keys.has(event.key)) return;
    keys.add(event.key);
    feedback.unlock(event.isTrusted);
    rotor.velocity += direction * keyTorque * DT;
    begin();
  });
  view.addEventListener('keyup', event => keys.delete(event.key));
  surface.addEventListener('blur', () => keys.clear());
  view.addEventListener('blur', () => { release(); keys.clear(); feedback.stop(); });
  view.addEventListener('focus', pollPads);
  view.addEventListener('gamepadconnected', pollPads);
  view.addEventListener('gamepaddisconnected', pollPads);
  if (view.IntersectionObserver) new view.IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    wake();
  }).observe(surface);

  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) {
      hiddenAt = view.performance.now();
      release();
      keys.clear();
      feedback.stop();
      view.cancelAnimationFrame(frame);
      frame = 0;
      previousTime = null;
      carry = pawl = pawlSpeed = 0;
      paint(0);
    } else {
      if (running && hiddenAt !== null) {
        // Coast while the tab is hidden, without replaying the missed feedback.
        let steps = Math.ceil(clamp((view.performance.now() - hiddenAt) / 1000, 0, 8) / DT);
        while (steps-- > 0 && rotor.velocity) stepWheel(rotor, track(), 0, reduce.matches);
        if (!rotor.velocity) rest(null, false);
        paint(0);
      }
      hiddenAt = null;
      pollPads();
    }
  });

  function reset() {
    release();
    keys.clear();
    running = false;
    rotor.velocity = 0;
    pawl = pawlSpeed = 0;
    padIndex = null;
    feedback.stop();
  }

  pollPads();
  return { reset, get running() { return running; } };
}
