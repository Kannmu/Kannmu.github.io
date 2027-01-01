import { createAchievements } from '../shared/incremental/progress.mjs';

// A whole tree drops one seed. Derive the wallet from the orchard and its equipment
// so spending can never undo coverage or accumulate floating-point ledger errors.
export const equipment = [
  ['Bucket', '水桶', 5, 1], ['Pipe', '水管', 12, 0.5],
  ['Reservoir', '水库', 150, 3], ['Seed drone', '播种无人机', 2500, 24],
  ['Rain maker', '人工降雨', 50000, 180], ['Seed bank', '种子库', 1500000, 2000],
].map(([en, zh, cost, power]) => {
  const spent = [0];
  for (let i = 0; i < 100; i++) {
    const total = spent[i] + Math.ceil(cost * 1.235 ** i);
    if (!Number.isSafeInteger(total)) break;
    spent.push(total);
  }
  return { en, zh, power, spent };
});
export const lands = [['Honey Dunes', '蜜金沙丘'], ['Copper Canyon', '赤铜峡谷'], ['Salt Pan', '白盐滩'], ['Lava Fields', '熔岩原']];
export const heritage = s => Math.min(s.round, 8);
export const goal = s => 100_000_000 * 2 ** heritage(s);
export const multiplier = s => 1.12 ** heritage(s);
export const climate = s => 1.11 ** Math.floor(s.levels.reduce((sum, n) => sum + n, 0) / 25);
export const wallet = s => Math.floor(s.trees) - s.levels.reduce((sum, n, i) => sum + equipment[i].spent[n], 0);
export const cover = s => s.trees / goal(s);
export const DEW = 90;
export const MAX_MARKS = 96;
export const finished = s => s.trees === goal(s);
export const lifetime = s => 100_000_000 * (2 ** heritage(s) - 1) + Math.max(0, s.round - 8) * goal(s) + Math.floor(s.trees);

export function production(s) {
  const factor = multiplier(s) * climate(s);
  const [bucket, ...machines] = s.levels.map((n, i) => n * equipment[i].power * 2 ** Math.floor(n / 10));
  const rate = machines.reduce((sum, n) => sum + n, 0) * factor * (1 + s.roots * 0.14);
  const tap = Math.ceil(((1 + bucket) * factor + rate * Math.min(0.15, s.levels[0] / 160)) * (1 + (heritage(s) - s.roots) * 0.19));
  return { rate, tap };
}

const badges = [
  ['sprout', 'First sprout', '破土', s => s.trees >= 1],
  ['flow', 'Running water', '细水长流', s => s.levels[1] > 0],
  ['dew', 'Catch a sun drop', '接住一滴阳光', s => s.drops > 0],
  ['hands', '100 taps', '亲手种下 100 次', s => s.taps >= 100],
  ['wing', 'Butterflies', '蝴蝶归来', s => s.trees >= 500],
  ['well', 'A lake is born', '沙海生湖', s => cover(s) >= 0.01],
  ['fleet', 'All six tools', '六种工具', s => s.levels.every(n => n > 0)],
  ['wind', 'Returning flocks', '候鸟迁回', s => cover(s) >= 0.1],
  ['herd', 'Gazelles', '羚羊成群', s => cover(s) >= 0.4],
  ['grove', 'An unbroken canopy', '满目苍翠', finished],
  ['salt', 'Reach the salt pan', '抵达白盐滩', s => s.round >= 2],
  ['atlas', 'Restore four landscapes', '复苏四种地貌', s => s.round >= 4],
  ['legacy', 'Eight heirlooms', '八枚传家种', s => s.round >= 8],
  ['billion', '100 billion trees', '千亿棵树', s => lifetime(s) >= 1e11],
];
export const names = Object.fromEntries(badges.map(([id, en, zh]) => [id, [en, zh]]));
export const awards = createAchievements(badges.map(([id, , , test]) => ({ id, test })));
function award(s) {
  const { unlocked } = awards.evaluate(s, s.unlocked);
  return unlocked === s.unlocked ? s : { ...s, unlocked };
}
export function createState() {
  return { round: 0, roots: 0, trees: 0, levels: equipment.map(() => 0), marks: [], dew: 0,
    taps: 0, drops: 0, elapsed: 0, offline: 0, offlineTrees: 0, age: 0, unlocked: {} };
}
const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const amount = (n, max) => Number.isFinite(n) && n >= 0 && n <= max;
export function validate(s) {
  if (!s || Object.keys(s).length !== Object.keys(createState()).length || !count(s.round, 100000)
    || !count(s.roots, heritage(s)) || !amount(s.trees, goal(s)) || !count(s.taps, 1e13) || !count(s.drops, 1e12)
    || !amount(s.elapsed, 1e12) || !amount(s.age, s.elapsed) || !amount(s.offline, s.elapsed)
    || !amount(s.dew, DEW * 3) || !count(s.offlineTrees, lifetime(s))
    || s.taps < s.round + Number(s.trees > 0) || s.taps + s.drops + s.offlineTrees > lifetime(s)
    || s.drops * DEW + s.dew > s.elapsed + .001 || s.dew > s.age + .001
    || !Array.isArray(s.levels) || s.levels.length !== equipment.length || !s.levels.every((n, i) => count(n, equipment[i].spent.length - 1)) || wallet(s) < 0
    || (s.dew > 0 && !s.levels.slice(1).some(Boolean))
    || !Array.isArray(s.marks) || s.marks.length > Math.min(MAX_MARKS, s.taps, Math.floor(s.trees))
    || Boolean(s.trees) !== Boolean(s.marks.length) || !s.marks.every(p => Array.isArray(p) && p.length === 2 && p.every(v => amount(v, 1)))
    || !s.unlocked || Object.getPrototypeOf(s.unlocked) !== Object.prototype
    || !Object.entries(s.unlocked).every(([id, ts]) => Object.hasOwn(names, id) && count(ts, Number.MAX_SAFE_INTEGER))) return false;
  return badges.every(([id, , , test]) => {
    const earned = Object.hasOwn(s.unlocked, id);
    // Only map-local milestones can carry over after their condition stops holding.
    if (s.round && ['sprout','wing','well','wind','herd','grove'].includes(id)) return earned;
    if (s.round && ['flow','fleet'].includes(id) && earned) return true;
    return earned === test(s);
  });
}

export function advance(s, seconds, { offline = false } = {}) {
  const { rate } = production(s);
  const trees = Math.min(goal(s), s.trees + rate * seconds);
  const gained = Math.floor(trees) - Math.floor(s.trees);
  return award({ ...s, trees, elapsed: s.elapsed + seconds, age: s.age + seconds,
    dew: rate && !finished(s) ? Math.min(DEW * 3, s.dew + seconds) : s.dew,
    offline: s.offline + (offline ? seconds : 0), offlineTrees: s.offlineTrees + (offline ? gained : 0) });
}
export function plant(s, x, y) {
  if (finished(s)) return s;
  const marks = [...s.marks, [x, y]];
  if (marks.length > MAX_MARKS) marks.splice(1, 1); // The first grove is permanent.
  return award({ ...s, marks, taps: s.taps + 1, trees: Math.min(goal(s), s.trees + production(s).tap) });
}
export function collect(s) {
  if (finished(s) || s.dew < DEW) return s;
  return award({ ...s, drops: s.drops + 1, dew: s.dew - DEW, trees: Math.min(goal(s), s.trees + production(s).rate * 25) });
}
export function quote(s, i, batch = 1) {
  const level = s.levels[i], { spent } = equipment[i];
  const seeds = wallet(s);
  const limit = spent.length - 1;
  let end = Math.min(limit, level + 1);
  while (end < limit && end < level + batch && spent[end + 1] - spent[level] <= seeds) end++;
  const cost = spent[end] - spent[level];
  return { cost, quantity: end - level, canBuy: !finished(s) && cost > 0 && cost <= seeds };
}
export function buy(s, i, batch = 1) {
  const { canBuy, quantity } = quote(s, i, batch);
  if (!canBuy) return s;
  return award({ ...s, levels: s.levels.map((n, j) => i === j ? n + quantity : n) });
}
export function travel(s, root = true) {
  if (!finished(s) || s.round >= 100000) return s;
  return award({ ...createState(), round: s.round + 1, roots: s.roots + Number(root && s.round < 8),
    unlocked: s.unlocked, taps: s.taps, drops: s.drops, offline: s.offline, offlineTrees: s.offlineTrees, elapsed: s.elapsed });
}
export const rules = { id: 'desert-forest', version: 1, createState, validate, advance, maxOfflineSeconds: 8 * 3600 };
