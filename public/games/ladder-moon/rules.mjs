import { createAchievements } from '../shared/incremental/progress.mjs';

export const GOAL = 384_400_000; // metres; one metre also earns one building credit
export const CAP = 30;
export const RECHARGE = 180;
export const BURN = 25;
export const BOOST = 4;
export const OFFLINE = 8 * 3600;
export const units = [
  ['Chair', '椅子', 4, .18],
  ['Ladder', '梯子', 22, .58],
  ['Scaffold', '脚手架', 150, 2],
  ['Crane', '塔吊', 980, 7],
  ['High-rise', '摩天楼', 6500, 28],
  ['Space lift', '太空电梯', 41000, 95],
  ['Skyhook', '天钩', 240000, 330],
  ['Orbit ring', '轨道环', 1250000, 1050],
  ['Solar sail', '太阳帆', 4600000, 3900],
  ['Moon bridge', '月桥', 12000000, 12500],
].map(([en, zh, cost, rate]) => {
  const spent = [0];
  for (let n = 0; n < CAP; n++) spent.push(spent[n] + Math.ceil(cost * 1.24 ** n));
  return { en, zh, rate, spent };
});

export const stops = [
  [10, 'Canopy', '树冠'], [100, 'Rooftops', '楼顶'], [1200, 'Clouds', '云层'],
  [8849, 'Everest', '珠峰'], [11000, 'Airliners', '客机航线'], [35000, 'Weather balloons', '气象气球'],
  [100000, 'Kármán line', '卡门线'], [400000, 'Space station', '空间站'],
  [20200000, 'GPS satellites', '导航卫星'], [35786000, 'Geostationary orbit', '地球同步轨道'],
  [GOAL / 2, 'Halfway', '地月中点'], [GOAL, 'Moon', '月球'],
].map(([height, en, zh]) => ({ height, en, zh }));

export const multiplier = rounds => 1 + rounds * 1.5;
export const credits = s => Math.floor(s.height) - s.levels.reduce((sum, n, i) => sum + units[i].spent[n], 0);
const output = (i, n) => units[i].rate * n * 2 ** Math.floor(n / 10);
const base = s => s.levels.reduce((sum, n, i) => sum + output(i, n), 0);
const factor = s => multiplier(s.rounds) * (s.burn > 0 ? BOOST : 1);
export const speed = s => base(s) * factor(s);
export const stride = s => (.5 + base(s) * .15) * factor(s);
export const landings = s => s.rounds + Number(s.height === GOAL);
export const nextStop = s => stops.find(stop => stop.height > s.height) ?? stops.at(-1);

export const badges = [
  ...stops.map(({ height, en, zh }, i) => [`stop-${i}`, en, zh, s => s.rounds > 0 || s.height >= height]),
  ['crew', 'First crew', '第一支施工队', s => s.levels[0] > 0],
  ['hands', '100 taps', '亲手垫高 100 次', s => s.taps >= 100],
  ['night', '1 h away', '离线攀升 1 小时', s => s.away >= 3600],
  ['comet', 'Ride a comet', '搭上彗星', s => s.bursts > 0],
  ['fleet', 'All ten crews', '集齐十支施工队', s => s.levels.at(-1) > 0],
  ['master', 'Five crews at 30', '五支队伍升到 30 级', s => s.levels.filter(n => n === CAP).length >= 5],
  ['return', 'Back to Earth', '返回地球', s => s.rounds > 0],
  ['three', 'Three landings', '三次登月', s => landings(s) >= 3],
].map(([id, en, zh, test]) => ({ id, en, zh, test }));
export const achievements = createAchievements(badges);
function award(s) {
  const { unlocked } = achievements.evaluate(s, s.unlocked);
  return unlocked === s.unlocked ? s : { ...s, unlocked };
}

const newClimb = () => ({ height: 0, levels: units.map(() => 0), charge: 0, burn: 0, elapsed: 0 });
export const createState = () => ({
  ...newClimb(), rounds: 0, best: null, taps: 0, bursts: 0, time: 0, away: 0, unlocked: {},
});

// A level is paid for exactly once. Reconstruct the balance instead of trusting a second stored counter.
const fields = Object.keys(createState());
const crewBadges = new Set(['crew', 'master', 'fleet']);
const within = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
const count = n => Number.isSafeInteger(n) && n >= 0;
export function validate(s) {
  if (!s || Object.keys(s).length !== fields.length || !fields.every(k => Object.hasOwn(s, k))
    || !within(s.height, GOAL) || !Array.isArray(s.levels) || s.levels.length !== units.length
    || !s.levels.every((n, i) => count(n) && n <= CAP && (!n || !i || s.levels[i - 1])) || credits(s) < 0
    || ![s.rounds, s.taps, s.bursts].every(count) || s.rounds > 1e7 || s.taps < s.rounds + Number(s.height > 0)
    || !within(s.time, 1e12) || !within(s.elapsed, s.time) || !within(s.away, s.time)
    || !within(s.burn, BURN) || !within(s.charge, RECHARGE) || (s.burn && (s.charge || !s.bursts))
    || (landings(s) ? !within(s.best, s.time) : s.best !== null) || (s.height === GOAL && s.best > s.elapsed)
    || !s.unlocked || Object.getPrototypeOf(s.unlocked) !== Object.prototype) return false;
  const keys = Object.keys(s.unlocked);
  return keys.length <= badges.length && keys.every(k => count(s.unlocked[k]) && badges.some(b => b.id === k))
    && badges.every(b => {
      const earned = Object.hasOwn(s.unlocked, b.id);
      // A previous climb can have earned a crew badge that the new tower doesn't qualify for yet.
      if (earned && s.rounds && crewBadges.has(b.id)) return true;
      return b.test(s) === earned;
    });
}

export function quote(s, i, batch = 1) {
  const n = s.levels[i];
  const { spent } = units[i];
  const cash = credits(s);
  let end = Math.min(CAP, n + batch);
  if (batch === Infinity) while (end > n + 1 && spent[end] - spent[n] > cash) end--;
  const cost = spent[end] - spent[n];
  const locked = i > 0 && !s.levels[i - 1];
  return { cost, quantity: end - n, locked, gain: (output(i, end) - output(i, n)) * factor(s),
    available: !locked && end > n && cost <= cash && s.height < GOAL };
}
export function buy(s, i, batch = 1) {
  if (!Number.isInteger(i) || !units[i] || ![1, 10, Infinity].includes(batch)) return s;
  const q = quote(s, i, batch);
  if (!q.available) return s;
  const levels = [...s.levels];
  levels[i] += q.quantity;
  return award({ ...s, levels });
}
export function ignite(s) {
  if (s.charge < RECHARGE || s.height === GOAL) return s;
  return award({ ...s, charge: 0, burn: BURN, bursts: s.bursts + 1 });
}
function climb(s, distance) {
  const height = Math.min(GOAL, s.height + distance);
  return award({ ...s, height, best: height === GOAL ? Math.min(s.best ?? Infinity, s.elapsed) : s.best });
}
export function tap(s) {
  if (s.height === GOAL) return s;
  return climb({ ...s, taps: s.taps + 1, charge: s.burn ? 0 : Math.min(RECHARGE, s.charge + .6) }, stride(s));
}

// Two constant-speed spans at most, even after eight hours. Stop both clocks exactly on touchdown.
export function advance(s, seconds, { offline }) {
  if (s.height === GOAL || seconds <= 0) return s;
  const rate = base(s) * multiplier(s.rounds);
  const left = GOAL - s.height;
  const hot = Math.min(seconds, s.burn);
  const boosted = hot * rate * BOOST;
  const distance = boosted + (seconds - hot) * rate;
  const dt = distance < left ? seconds : boosted >= left ? left / (rate * BOOST) : hot + (left - boosted) / rate;
  const burn = Math.max(0, s.burn - dt);
  const charge = Math.min(RECHARGE, s.charge + Math.max(0, dt - s.burn));
  return climb({ ...s, burn, charge, time: s.time + dt, elapsed: s.elapsed + dt,
    away: s.away + (offline ? dt : 0) }, distance);
}
export function returnHome(s) {
  if (s.height !== GOAL) return s;
  return award({ ...s, ...newClimb(), rounds: s.rounds + 1 });
}

export const rules = { id: 'ladder-moon', version: 1, createState, validate, advance, maxOfflineSeconds: OFFLINE };
