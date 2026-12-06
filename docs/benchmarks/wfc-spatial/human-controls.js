// This input loop is presentation-only; the recorded actions are fixed-time
// velocity samples. Discrete benchmark actions never pass through it.
const TICK = 1 / 60;
const WALK = 2.8;
const TAP_DISTANCE = 1.2;
const TAP_TURN = 45;
const TURN = 150; // degrees per second, never chosen from the room's exits
const TURN_HOLD_DELAY = 260; // milliseconds before a held key keeps turning
const EPS = 1e-6;

export const commands = {
  w: 'MOVE_FORWARD', s: 'MOVE_BACKWARD', a: 'TURN_LEFT', d: 'TURN_RIGHT',
  q: 'LOOK_UP', e: 'LOOK_DOWN', arrowup: 'MOVE_FORWARD', arrowdown: 'MOVE_BACKWARD',
  arrowleft: 'TURN_LEFT', arrowright: 'TURN_RIGHT', enter: 'STOP'
};

export function humanControls(view, {active, advance, paint, reportError}) {
  const held = new Map();
  let frame = 0, last = 0, carry = 0, tapWalk = 0, pitch = 0, dragTurn = 0;
  let pointer = null, pointerX = 0, revision = 0, ticking = false, skipRender = false;
  const has = action => [...held.values()].some(entry => entry.action === action);
  const axis = (plus, minus) => Number(has(plus)) - Number(has(minus));
  const limit = (amount, max) => Math.max(-max, Math.min(max, amount));
  const pending = () => held.size > 0 || Math.abs(tapWalk) > EPS || pitch || dragTurn;
  const turnSign = action => action === 'TURN_RIGHT' ? 1 : action === 'TURN_LEFT' ? -1 : 0;
  function applyTurn(degrees) {
    if (!degrees || !active()) return;
    const token = revision, dt = Math.max(TICK, Math.abs(degrees) / 360);
    advance({linear_velocity: 0, angular_velocity: limit(degrees / dt, 360), pitch_delta: 0, dt})
      .then(() => { if (token === revision && active()) paint(); }).catch(reportError);
  }

  function schedule() {
    if (frame || ticking || skipRender || document.hidden || !active() || !pending()) return;
    if (!last) last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  async function tick(now) {
    frame = 0;
    if (!active()) return clear();
    if (skipRender || document.hidden) return clear();
    const generation = revision;
    // Do not catch up an arbitrarily large gap after a slow frame or an inactive tab.
    carry += Math.min(Math.max(0, (now - last) / 1000), .20);
    last = now;
    ticking = true;
    let changed = false;
    try {
      while (carry + EPS >= TICK && pending() && generation === revision && active()) {
        carry -= TICK;
        let walk = WALK * TICK * axis('MOVE_FORWARD', 'MOVE_BACKWARD');
        if (walk) {
          for (const entry of held.values()) if (entry.action.startsWith('MOVE')) entry.distance += Math.abs(walk);
        } else { walk = limit(tapWalk, WALK * TICK); tapWalk -= walk; }
        const turning = action => [...held.values()].some(entry => entry.action === action && now - entry.at >= TURN_HOLD_DELAY);
        let turn = TURN * TICK * (Number(turning('TURN_RIGHT')) - Number(turning('TURN_LEFT')));
        if (dragTurn) { const extra = limit(dragTurn, 6 - Math.abs(turn)); turn += extra; dragTurn -= extra; }
        const tilt = pitch;
        pitch = 0;
        if (!walk && !turn && !tilt) continue;
        await advance({linear_velocity: walk / TICK, angular_velocity: turn / TICK, pitch_delta: tilt, dt: TICK});
        changed = true;
      }
      if (changed && generation === revision && !skipRender && !document.hidden) paint();
    } catch (error) {
      clear();
      reportError(error);
    } finally {
      ticking = false;
      if (!pending()) { last = 0; carry = 0; }
      schedule();
    }
  }
  function clear() {
    revision++;
    cancelAnimationFrame(frame);
    frame = last = carry = tapWalk = pitch = dragTurn = 0;
    held.clear();
    if (pointer !== null && view.hasPointerCapture(pointer)) view.releasePointerCapture(pointer);
    pointer = null;
  }
  function tap(action) {
    if (!active()) return;
    if (action === 'MOVE_FORWARD' || action === 'MOVE_BACKWARD') tapWalk = action === 'MOVE_FORWARD' ? TAP_DISTANCE : -TAP_DISTANCE;
    if (turnSign(action)) applyTurn(turnSign(action) * TAP_TURN);
    if (action === 'LOOK_UP' || action === 'LOOK_DOWN') pitch = action === 'LOOK_UP' ? 15 : -15;
    schedule();
  }
  function press(key, action, when) {
    if (!active() || held.has(key)) return;
    if (action.startsWith('LOOK')) { tap(action); return; }
    if (action.startsWith('MOVE')) tapWalk = 0;
    if (turnSign(action)) applyTurn(turnSign(action) * TAP_TURN);
    held.set(key, {action, at: when, distance: 0});
    schedule();
  }
  function release(key, when) {
    const entry = held.get(key);
    held.delete(key);
    // A quick tap is a short human step, not a room jump. Longer holds stop
    // on release and never acquire trailing motion.
    const elapsed = entry ? when - entry.at : Infinity;
    if (entry?.action.startsWith('MOVE') && elapsed < 125 &&
        !has('MOVE_FORWARD') && !has('MOVE_BACKWARD')) {
      tapWalk = Math.max(0, TAP_DISTANCE - entry.distance) * (entry.action === 'MOVE_FORWARD' ? 1 : -1);
      schedule();
    }
  }

  addEventListener('blur', clear);
  addEventListener('pagehide', clear);
  document.addEventListener('visibilitychange', () => { if (document.hidden) clear(); });
  // The actual visibility of the viewport, unlike physics, is a UI concern.
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => {
    skipRender = !entry.isIntersecting;
    if (skipRender) clear(); else schedule();
  }).observe(view);
  view.addEventListener('pointerdown', event => {
    if (!active() || pointer !== null || event.button !== 0 || !event.isPrimary) return;
    pointer = event.pointerId;
    pointerX = event.clientX;
    view.focus();
    view.setPointerCapture(pointer);
  });
  view.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer || !active()) return;
    dragTurn = limit(dragTurn + (event.clientX - pointerX) * .35, 18);
    pointerX = event.clientX;
    schedule();
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) view.addEventListener(name, event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    const remainder = dragTurn;
    dragTurn = 0;
    // Apply the last actual pointer delta even when move/up landed between
    // two frames. Releasing never starts momentum or a follow-on turn.
    if (name === 'pointerup') applyTurn(remainder);
  });
  return {press, release, tap, clear};
}
