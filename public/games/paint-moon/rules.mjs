import { createAchievements } from '../shared/incremental/progress.mjs';
import { mixUint32 } from '../shared/world-hash.mjs';
import { AREA, SIDE, empty, coatSurface, validSurface } from './surface.mjs';

// One patch takes more drops on later moons. Prices stay fixed across ascensions.
const thickness = [1, 2, 4, 7, 12, 20, 33, 54, 86, 128];
const base = [80, 160, 1650, 15400, 74000];
const growth = [1.57, 1.53, 1.52, 1.55, 1.6];
const yields = [4, 3, 16, 71, 305];
export const MAX_LEVEL = 25;
export const COLORS = 6, PRINTS = 3;
export const rank = s => Math.min(s.round, thickness.length - 1);
export const boost = s => (10 + 3 * rank(s)) / 10;
export const goal = s => AREA * thickness[rank(s)];
export const complete = s => s.earned === goal(s);
export const patches = s => Math.floor(s.earned / thickness[rank(s)]);
export const price = (i, n) => Math.ceil(base[i] * growth[i] ** n);
const costs = base.map((_, i) => {
  const amounts = [0];
  for (let n = 0; n < MAX_LEVEL; n++) amounts.push(amounts[n] + price(i, n));
  return amounts;
});
export const balance = s => Math.floor(s.earned) - s.levels.reduce((sum, n, i) => sum + costs[i][n], 0);
export const power = (s, i, n = s.levels[i]) => {
  const output = n * yields[i] * (1 + .5 * Math.floor(n / 5)) + (i === 0 ? 16 : 0);
  // Even the first dab on a thick coat must leave a permanent mark.
  const minimum = i === 0 ? thickness[rank(s)] - Math.round(16 * boost(s)) : 0;
  return Math.round(output * boost(s)) + Math.max(0, minimum);
};
export const rate = s => s.levels.reduce((sum, n, i) => i ? sum + power(s, i, n) : sum, 0);
export function lifetime(s) {
  let total = s.earned + (s.round - rank(s)) * goal(s);
  for (let i = 0; i < rank(s); i++) total += AREA * thickness[i];
  return total;
}
export const available = (round, color, print) => color <= (round === 0 ? 0 : round + 1) && print * 2 <= round + 1;
const index = s => s.color + s.print * COLORS;
export const collected = s => s.gallery.reduce((n, count, i) => n + Number(count > 0 || (i === index(s) && complete(s))), 0);
export const milestones = createAchievements([
  { id: 'dab', test: s => s.strokes > 0 },
  { id: 'roll', test: s => s.levels[1] > 0 },
  { id: 'comet', test: s => s.stars >= 3 },
  { id: 'wide', test: s => s.levels[0] >= 10 },
  { id: 'swarm', test: s => s.levels[3] >= 3 },
  { id: 'storm', test: s => s.levels[4] > 0 },
  { id: 'night', test: s => s.away >= 10000 },
  { id: 'half', test: s => s.earned >= goal(s) / 2 },
  { id: 'full', test: complete },
  { id: 'echo', test: s => s.round > 0 },
  { id: 'spectrum', test: s => collected(s) >= 6 },
  { id: 'orbit', test: s => s.round + Number(complete(s)) >= 10 },
  { id: 'collection', test: s => collected(s) === COLORS * PRINTS },
]);
function award(s) {
  const { unlocked } = milestones.evaluate(s, s.unlocked);
  return unlocked === s.unlocked ? s : { ...s, unlocked };
}

const fresh = () => ({ earned: 0, levels: base.map(() => 0), bits: empty(), cursor: 0, elapsed: 0, lastStar: -1 });
export const createState = () => ({ ...fresh(), round: 0, color: 0, print: 0, gallery: Array(COLORS * PRINTS).fill(0),
  strokes: 0, stars: 0, seconds: 0, offline: 0, away: 0, unlocked: {} });

export function buy(s, i) {
  if (complete(s) || !Number.isInteger(i) || i < 0 || i >= base.length || s.levels[i] >= MAX_LEVEL
    || balance(s) < price(i, s.levels[i])) return s;
  const levels = s.levels.slice();
  levels[i]++;
  return award({ ...s, levels });
}

function apply(s, drops, point) {
  const earned = Math.min(goal(s), s.earned + drops);
  const count = patches({ ...s, earned }) - patches(s);
  return award({ ...s, earned, ...coatSurface(s, count, point) });
}

export function advance(s, seconds, { offline }) {
  const speed = rate(s);
  const drops = Math.min(goal(s) - s.earned, speed * seconds);
  const elapsed = complete(s) ? s.elapsed : s.elapsed + (speed ? drops / speed : seconds);
  const updated = { ...s, seconds: s.seconds + seconds, elapsed,
    offline: s.offline + (offline ? seconds : 0), away: s.away + (offline ? drops : 0) };
  return drops ? apply(updated, drops) : updated;
}

// Every 32 s, a seven-second target. A single catch per window, never auto-collected.
export function star(s) {
  const turn = Math.floor(s.elapsed / 32);
  const phase = s.elapsed % 32;
  if (complete(s) || phase < 16 || phase >= 23 || turn === s.lastStar) return null;
  const angle = mixUint32(turn + 97 * s.round + 77) / 2 ** 32 * 2 * Math.PI;
  return { turn, x: Math.round(SIDE * (.5 + .31 * Math.cos(angle))), y: Math.round(SIDE * (.5 + .31 * Math.sin(angle))) };
}
export function stroke(s, point) {
  if (complete(s)) return s;
  const target = star(s);
  const { x, y } = point ?? target ?? { x: SIDE / 2, y: SIDE / 2 };
  if (!Number.isInteger(x) || !Number.isInteger(y) || Math.hypot(x + .5 - SIDE / 2, y + .5 - SIDE / 2) > SIDE / 2) return s;
  const caught = target !== null && Math.hypot(target.x - x, target.y - y) <= SIDE * .08;
  const drops = caught ? 5 * power(s, 0) + 8 * rate(s) : power(s, 0);
  return apply({ ...s, strokes: s.strokes + 1, stars: s.stars + Number(caught),
    lastStar: caught ? target.turn : s.lastStar }, drops, { x, y });
}

const int = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const design = (round, color, print) => int(color, COLORS - 1) && int(print, PRINTS - 1) && available(round, color, print);
export function repaint(s, color, print) {
  if (!complete(s) || !design(s.round + 1, color, print)) return s;
  const gallery = s.gallery.slice();
  gallery[index(s)]++;
  return award({ ...s, ...fresh(), gallery, round: s.round + 1, color, print });
}

const fields = Object.keys(createState());
const within = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
export function validate(s) {
  if (!s || Object.keys(s).length !== fields.length || !fields.every(k => Object.hasOwn(s, k))
    || !int(s.round, 1000000) || !design(s.round, s.color, s.print)
    || !Array.isArray(s.gallery) || s.gallery.length !== COLORS * PRINTS
    || !s.gallery.every((n, i) => int(n, s.round) && (!n || design(s.round - 1, i % COLORS, Math.floor(i / COLORS))))
    || s.gallery.reduce((a, b) => a + b) !== s.round
    || !Array.isArray(s.levels) || s.levels.length !== base.length || !s.levels.every(n => int(n, MAX_LEVEL))
    || !within(s.earned, goal(s)) || balance(s) < 0 || !validSurface(s, patches(s))
    || !within(s.seconds, 1e12) || !within(s.offline, s.seconds + .01) || !within(s.elapsed, s.seconds + .01)
    || !within(s.away, lifetime(s) + .01) || !int(s.strokes, 1e14) || !int(s.stars, s.strokes)
    || !(s.lastStar === -1 || (s.stars > 0 && int(s.lastStar, Math.floor(s.elapsed / 32))))
    || !s.unlocked || Object.getPrototypeOf(s.unlocked) !== Object.prototype) return false;
  const ids = milestones.list({}).map(a => a.id);
  return Object.entries(s.unlocked).every(([key, time]) => ids.includes(key) && int(time, Number.MAX_SAFE_INTEGER))
    && !milestones.evaluate(s, s.unlocked).gained.length;
}
