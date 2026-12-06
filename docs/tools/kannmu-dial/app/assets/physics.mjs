import { TAU, clamp, delta, wrap } from './core.mjs';

export const DT = 1 / 120;
export const TEETH = 40;
const pitch = TAU / TEETH;
const dryFriction = 1.8;
const viscousFriction = .73;
const edgeStiffness = 6;

export function trackFor(arcs) {
  return arcs.map((arc, i) => {
    const previous = arcs[(i + arcs.length - 1) % arcs.length];
    return { start: arc.start, end: arc.end, radius: Math.min(.085, .26 * (arc.end - arc.start), .26 * (previous.end - previous.start)) };
  });
}

function indexAt(track, angle) {
  let low = 0, high = track.length - 1;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (angle < track[mid].end) high = mid;
    else low = mid + 1;
  }
  return low;
}

function edgeTorque(track, angle) {
  const position = wrap(-angle), i = indexAt(track, position);
  const { start, end, radius: leftRadius } = track[i];
  const rightRadius = track[(i + 1) % track.length].radius;
  const left = position - start, right = position - end;
  // Negative gradient of a rounded bump. Closely spaced dividers use smaller bumps.
  if (left < leftRadius) return -4 * edgeStiffness * left * (1 - (left / leftRadius) ** 2);
  if (-right < rightRadius) return -4 * edgeStiffness * right * (1 - (right / rightRadius) ** 2);
  return 0;
}

export function stepWheel(rotor, track, drive = 0, shortCoast = false) {
  const dry = shortCoast ? 7.22 : dryFriction;
  const viscous = shortCoast ? 4.33 : viscousFriction;
  // The wheel has unit inertia. The bidirectional pawl and dividers oppose the
  // climb and return energy on descent. Dry friction can hold at any angle.
  const torque = drive + edgeTorque(track, rotor.angle) + .38 * Math.sin(TEETH * rotor.angle);
  const momentum = rotor.velocity + torque * DT;
  rotor.velocity = Math.sign(momentum) * Math.max(0, Math.abs(momentum) - dry * DT)
    / (1 + viscous * DT);
  rotor.angle += rotor.velocity * DT;
}

export function applyStroke(rotor, displacement, seconds, grip, reduce = false) {
  // Transfer signed angular momentum, with more leverage for deliberate flicks.
  const time = clamp(seconds, .004, .05);
  const handSpeed = displacement / time;
  const flick = reduce ? 0 : clamp((Math.abs(handSpeed) - 2.8) / 5.2, 0, 1);
  const pushSpeed = clamp(handSpeed * (1 + flick * .9), -46, 46);
  const difference = (pushSpeed - rotor.velocity) * (1 - Math.exp(-44 * grip * time));
  const impulse = 440 * grip * time;
  rotor.velocity += clamp(difference, -impulse, impulse);
  return flick > .2;
}

export function gripTorque(rotor, contact) {
  const deflection = clamp(contact.target - rotor.angle, -.33, .33);
  contact.target = rotor.angle + deflection; // Slip before the contact stretches too far.
  return clamp((175 * deflection - 12 * rotor.velocity) * contact.grip, -110, 110);
}

export function toothCrossings(from, to) {
  return Math.floor(to / pitch) - Math.floor(from / pitch);
}

export function edgeCrossings(track, from, to) {
  const rank = angle => {
    const position = -angle;
    return Math.floor(position / TAU) * track.length + indexAt(track, wrap(position));
  };
  return rank(from) - rank(to);
}

export const hubRadius = .145;
export function pointerPoint(sample, rect) {
  const x = (sample.clientX - rect.left) / rect.width - .5;
  const y = (sample.clientY - rect.top) / rect.height - .5;
  return { x, y, angle: Math.atan2(x, -y), radius: Math.hypot(x, y) };
}

export function angularStroke(from, to) {
  const x = to.x - from.x, y = to.y - from.y;
  const distanceSquared = x * x + y * y;
  if (!distanceSquared) return 0;
  const closest = clamp(-(from.x * x + from.y * y) / distanceSquared, 0, 1);
  // A chord through the hub has no useful tangential direction.
  if (Math.hypot(from.x + closest * x, from.y + closest * y) < hubRadius) return null;
  return delta(to.angle - from.angle);
}
