import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncrementalGame } from '../../../public/games/shared/incremental/engine.mjs';
import { createSaveStore, MAX_SAVE_LENGTH } from '../../../public/games/shared/incremental/save.mjs';
import { rules, createState, advance, validate, tap, stride, speed, credits, buy, quote, ignite, returnHome,
  badges, stops, landings, GOAL, CAP, BURN, RECHARGE, OFFLINE } from '../../../public/games/ladder-moon/rules.mjs';

const tick = (s, dt, offline = false) => advance(s, dt, { offline });
const taps = (count, state = createState()) => Array.from({ length: count }).reduce(tap, state);
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);

test('no free hires; one credit per completed metre; upgrades do not lower altitude', () => {
  const start = taps(7);
  assert.equal(credits(start), 3);
  assert.equal(speed(start), 0);
  assert.equal(buy(start, 0), start);
  const ready = tap(start);
  Object.freeze(ready.levels);
  const hired = buy(Object.freeze(ready), 0);
  assert.equal(hired.height, 4);
  assert.equal(credits(hired), 0);
  assert.equal(speed(hired), .18);
  near(stride(hired), .527);
  assert.equal(tick(hired, 100).height, 22);
  assert.equal(tick(hired, 100).unlocked.crew, hired.unlocked.crew);
  assert.equal(buy(ready, 1, 1), ready);
  assert.equal(buy(ready, 0, 10), ready);
  assert.equal(returnHome(ready), ready);
});

test('batches charge per level, double the whole crew each ten, enforce chain and cap', () => {
  const start = taps(400);
  assert.equal(buy(start, 1, Infinity), start);
  const nine = Array.from({ length: 9 }).reduce(s => buy(s, 0), start);
  const ten = buy(nine, 0);
  assert.equal(quote(nine, 0).cost, 28);
  near(quote(nine, 0).gain, 1.98);
  near(speed(ten), 3.6);
  assert.equal(credits(ten), credits(buy(start, 0, 10)));
  const rich = tick(ten, OFFLINE, true);
  const full = buy(rich, 0, Infinity);
  assert.equal(full.levels[0], CAP);
  assert.equal(buy(full, 0), full);
  assert.equal(validate(full), true);
});

test('comet expires in a single offline interval; touchdown stops clocks even mid-boost', () => {
  const s = buy(taps(8), 0);
  assert.equal(ignite(s), s);
  const hot = ignite(tick(s, RECHARGE));
  assert.equal(speed(hot), 4 * speed(s));
  assert.equal(stride(hot), 4 * stride(s));
  const after = tick(hot, BURN + 9, true);
  near(after.height, tick(tick(hot, BURN), 9).height);
  near(after.height, hot.height + .18 * (4 * BURN + 9));
  assert.equal(after.burn, 0);
  assert.equal(after.charge, 9);
  assert.equal(after.away, BURN + 9);
  const end = tick({ ...hot, height: GOAL - 2 }, OFFLINE, true);
  assert.equal(end.height, GOAL);
  near(end.away, 2 / speed(hot));
  assert.ok(end.burn > 0);
  assert.ok(validate(end));
  assert.equal(tick(end, OFFLINE), end);
  assert.equal(tap(end), end);
  assert.equal(buy(end, 2), end);
  assert.equal(ignite(end), end);
});

function run(start) {
  let s = taps(20, start);
  for (let i = 0; i < 180 && s.height < GOAL; i++) {
    for (let j = s.levels.length - 1; j >= 0; j--) s = buy(s, j, Infinity);
    s = tick(s, 120);
    assert.ok(validate(s));
    assert.ok(credits(s) >= 0);
  }
  assert.equal(s.height, GOAL);
  assert.equal(s.levels.every(n => n > 0), true);
  return s;
}

test('unassisted full climbs, landmark awards and permanent prestige', () => {
  const first = run(createState());
  assert.ok(first.elapsed > 3 * 3600 && first.elapsed < 4 * 3600);
  assert.equal(first.best, first.elapsed);
  for (let i = 0; i < stops.length; i++) assert.ok(first.unlocked[`stop-${i}`]);
  const reset = returnHome(first);
  assert.ok(validate(reset));
  assert.equal(reset.height + reset.elapsed + reset.burn + reset.charge + credits(reset), 0);
  assert.equal(reset.levels.every(n => n === 0), true);
  assert.equal(reset.best, first.best);
  assert.equal(reset.time, first.time);
  assert.equal(reset.taps, first.taps);
  assert.equal(stride(reset), 1.25);
  assert.equal(landings(reset), 1);
  const second = run(reset);
  assert.ok(second.best < first.best * .6);
  assert.equal(second.unlocked['stop-11'], first.unlocked['stop-11']);
  assert.equal(landings(second), 2);
});

test('untrusted imported state is bounded and consistent', () => {
  const start = createState();
  for (const patch of [
    { levels: [1] }, { height: NaN }, { height: GOAL + 1 }, { extra: 'x' }, { burn: 1 }, { away: 1 },
    { charge: -1 }, { taps: 1.5 }, { rounds: 1 }, { time: Infinity }, { elapsed: -2 }, { best: 0 },
    { unlocked: { fake: 1 } }, { unlocked: { [badges[0].id]: 1 } }, { unlocked: [] },
    ...[-1, 1, 31, .3].map(n => ({ levels: [n, ...start.levels.slice(1)] })),
  ]) assert.equal(validate({ ...start, ...patch }), false, JSON.stringify(patch));
});

test('shared engine: 8h cap, current-schema round trip and failed imports never replace live progress', () => {
  const store = createSaveStore(rules);
  assert.equal(store.key, 'kannmu-games:ladder-moon:save');
  const seed = buy(taps(8), 0);
  const exported = store.encode(seed, 1000).text;
  let disk = exported, deny = false;
  const game = createIncrementalGame({ ...rules,
    platform: { wallNow: () => 1000 + 1e9, monotonicNow: () => 0, window: new EventTarget(), document: new EventTarget(),
      requestFrame: () => 1, cancelFrame() {} },
    storage: { getItem: () => disk, setItem(_, value) { if (deny) throw Error(); disk = value; } },
  });
  game.start();
  const current = game.getState();
  assert.equal(current.away, OFFLINE);
  near(current.height, 4 + OFFLINE * .18);
  const backup = game.exportSave().text;
  const change = data => JSON.stringify({ ...JSON.parse(backup), ...data });
  for (const [raw, reason] of [['{','invalid'], ['x'.repeat(MAX_SAVE_LENGTH + 1),'too-large'],
    [change({ version: 2 }),'future-version'], [change({ game: 'other' }),'wrong-game'], [change({ state: {} }),'invalid-state']]) {
    assert.equal(game.importSave(raw).reason, reason);
    assert.equal(game.getState(), current);
  }
  deny = true;
  assert.equal(game.reset().reason, 'storage');
  assert.equal(game.importSave(exported).reason, 'storage');
  assert.equal(game.getState(), current);
  deny = false;
  assert.ok(game.reset().ok);
  assert.ok(game.importSave(backup).ok);
  assert.deepEqual(game.getState(), current);
  game.dispose();
});
