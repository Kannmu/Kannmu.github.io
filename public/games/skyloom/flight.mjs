// A fixed 800-unit flight strip. Ring times, not screen pixels, define the course.
export const TICK = 1 / 120;
export const GOAL = 20;
export const HEIGHT = 800;
export const SURFACE = 676;
const heights = [
  515, 382, 258, 435, 580, 446, 301, 224, 364, 520, 417, 270,
  410, 570, 370, 207, 392, 572, 400, 273, 487, 340, 199, 404,
  566, 356, 227, 433, 592, 373, 198, 396, 567, 438, 312, 212,
];
let beat = 0;
export const rings = heights.map((y, i) => {
  const act = Math.floor(i / 12);
  beat += [1.65, 1.45, 1.25][act];
  return { y, time: beat, radius: [89, 78, 70][act], act };
});
export const FINALE = 2.5;
export const END = beat + FINALE;
export const won = flight => flight.hits >= GOAL;
export function position(ring, time) {
  // In the last two movements the targets bob gently, crossing their mark on the beat.
  return ring.y + ring.act * 14 * Math.sin((time - ring.time) * 2.4);
}

export function newFlight() {
  return { time: 0, y: 390, velocity: 0, trace: [390], marks: [], next: 0, hits: 0, perfect: 0, chain: 0,
    longest: 0, score: 0, charge: 0, fire: 0 };
}

function pass(f, ring) {
  const distance = Math.abs(f.y - position(ring, f.time));
  const blazing = f.fire > 0;
  const hit = distance <= ring.radius + (blazing ? 32 : 0);
  const perfect = distance <= ring.radius * .36;
  const points = hit ? (perfect ? 200 : 100) * (blazing ? 2 : 1) : 0;
  f.marks.push({y:f.y, hit, perfect});
  f.next++;
  f.hits += +hit;
  f.perfect += +perfect;
  f.chain = hit ? f.chain + 1 : 0;
  f.longest = Math.max(f.longest, f.chain);
  f.score += points;
  if (blazing) f.fire--;
  else f.charge = hit ? f.charge + (perfect ? 2 : 1) : 0;
  const ignite = f.charge >= 5;
  if (ignite) {
    f.charge = 0;
    f.fire = 3;
  }
  return { ring, hit, perfect, points, ignite };
}

export function step(f, rising) {
  if (f.time >= END) return;
  f.time = Math.min(END, f.time + TICK);
  if (f.next === rings.length) {
    // The final note is sustained over a scripted swoop into the new dawn.
    const u = (f.time - rings.at(-1).time) / FINALE;
    f.y = f.marks.at(-1).y * (1-u) + 245*u + Math.sin(u*Math.PI)*217;
    return;
  }
  const target = rising ? -445 : 409;
  f.velocity += (target - f.velocity) * .063;
  f.y += f.velocity * TICK;
  if (f.y < 127 || f.y > SURFACE - 9) {
    f.y = Math.min(SURFACE - 9, Math.max(127, f.y));
    f.velocity = 0;
  }
  if (f.trace.length <= f.time * 20 + 1e-8) f.trace.push(f.y);
  const ring = rings[f.next];
  if (ring && f.time + 1e-8 >= ring.time) return pass(f, ring);
}
