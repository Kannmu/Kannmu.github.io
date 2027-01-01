import assert from 'node:assert/strict';
import test from 'node:test';
import { createIncrementalGame } from '../../../public/games/shared/incremental/engine.mjs';
import { createSaveStore, MAX_SAVE_LENGTH } from '../../../public/games/shared/incremental/save.mjs';
import { AREA, SIDE, painted } from '../../../public/games/paint-moon/surface.mjs';
import { advance, balance, boost, buy, collected, complete, createState, goal, lifetime, milestones,
  patches, power, price, rate, repaint, star, stroke, validate } from '../../../public/games/paint-moon/rules.mjs';

const options = { id: 'paint-moon', version: 1, validate };
const online = (s, t) => advance(s, t, { offline: false });
const offline = (s, t) => advance(s, t, { offline: true });
const tap = (s, n) => { while (n--) s = stroke(s); return s; };
const roller = s => buy(tap(s, 10), 1);
const finish = s => offline(roller(s), 1e8);

test('directed strokes, repeated hits, clipping and the automatic front use the same persistent mask', () => {
  const s = createState();
  assert.equal(AREA, 321696);
  assert.equal(stroke(s, { x: 0, y: 0 }), s);
  assert.equal(buy(s, 0), s);
  const dab = stroke(s, { x: 447, y: 320 });
  assert.ok(painted(dab.bits, SIDE * 320 + 447));
  assert.equal(dab.earned, 16);
  assert.ok(!painted(s.bits, SIDE * 320 + 447));
  const island = tap(dab, 260);
  assert.equal(patches(island), 261 * 16);
  assert.ok(validate(island));
  const full = finish(island);
  assert.equal(full.cursor, AREA);
  assert.ok(validate(full));
  assert.equal(stroke(full), full);
  assert.equal(buy(full, 0), full);
  assert.equal(offline(full, 1).away, full.away);
});

test('purchases spend wages, not coverage; threshold and star effects occur once', () => {
  let s = tap(createState(), 10);
  const next = buy(s, 1);
  assert.equal(balance(next), 0);
  assert.equal(s.earned, next.earned);
  assert.equal(rate(next), 3);
  assert.equal(online(next, .5).earned, 161.5);
  s = online(next, 16);
  const hit = stroke(s, star(s));
  assert.equal(hit.earned - s.earned, 5 * 16 + 8 * 3);
  assert.equal(star(hit), null);
  assert.equal(stroke(hit).stars, 1);
  assert.equal(star(online(next, 23)), null);
  s = online(next, 100000);
  for (let i = 0; i < 5; i++) s = buy(s, 0);
  assert.equal(power(s, 0), 46);
  assert.equal(price(1, 0), 160);
  assert.deepEqual(milestones.evaluate(s, s.unlocked, 12).gained, []);
  assert.ok(validate(s));
});

test('fractional ticks + an absence produce the same surface as one long tick', () => {
  const s = roller(createState());
  const split = offline(online(s, .25), 80765.75);
  const once = online(s, 80766);
  assert.equal(split.earned, once.earned);
  assert.deepEqual(split.bits, once.bits);
  assert.equal(split.away, 80765.75 * 3);
  assert.equal(split.offline, 80765.75);
  assert.ok(validate(split));
});

test('shared engine settles eight hours on reload, at the pre-purchase rate', () => {
  const store = createSaveStore(options);
  let raw = store.encode(roller(createState()), 1000).text;
  const storage = { getItem: () => raw, setItem: (_, value) => { raw = value; } };
  let ms = 0;
  const platform = { document: new EventTarget(), window: new EventTarget(), requestFrame: () => 1, cancelFrame() {},
    monotonicNow: () => ms, wallNow: () => 1000 + 24 * 3600000 + ms };
  const engine = createIncrementalGame({ ...options, storage, platform, advance, createState });
  engine.start();
  assert.equal(engine.getState().offline, 28800);
  assert.equal(engine.getState().away, 86400);
  ms += 500;
  engine.act(s => buy(s, 2));
  ms += 500;
  engine.save();
  assert.equal(engine.getState().earned, 160 + 86400 + (3 + 19) * .5);
  const before = raw;
  for (const [value, reason] of [['{', 'invalid'], ['x'.repeat(MAX_SAVE_LENGTH + 1), 'too-large'],
    [JSON.stringify({ ...JSON.parse(raw), game: 'other' }), 'wrong-game'],
    [JSON.stringify({ ...JSON.parse(raw), version: 2 }), 'future-version']]) {
    assert.equal(engine.importSave(value).reason, reason);
    assert.equal(raw, before);
  }
  storage.setItem = () => { throw Error('full'); };
  const state = engine.getState();
  assert.equal(engine.reset().reason, 'storage');
  assert.equal(engine.importSave(raw).reason, 'storage');
  assert.equal(engine.getState(), state);
  engine.dispose();
});

test('full prestige loop: retain history, clear current gear, unlock stencils, cap multiplier', () => {
  let s = createState();
  assert.equal(repaint(s, 0, 0), s);
  let earned = 0;
  for (let i = 0; i < 18; i++) {
    assert.ok(validate(s));
    assert.ok(patches(stroke(s)) > 0);
    const full = finish(s);
    earned += goal(s);
    assert.ok(complete(full));
    if (!i) assert.equal(repaint(full, 5, 2), full);
    s = repaint(full, (i + 1) % 6, Math.floor((i + 1) / 6) % 3);
    assert.equal(collected(s), i + 1);
    assert.equal(lifetime(s), earned);
    assert.equal(s.seconds, full.seconds);
    assert.equal(s.strokes, full.strokes);
    assert.equal(s.unlocked.full, full.unlocked.full);
    assert.equal(balance(s), 0);
    assert.equal(rate(s), 0);
    assert.equal(patches(s), 0);
    assert.equal(boost(s), Math.min(37, 10 + 3 * (i + 1)) / 10);
  }
  assert.ok(s.unlocked.collection);
  assert.ok(validate(s));
});

test('reject inconsistent masks, collections, currencies, unlocks and extra state', () => {
  const s = roller(createState());
  const bits = s.bits.slice();
  bits[0] = 1;
  for (const patch of [{ bits }, { bits: [] }, { levels: [0, 1, 0, 0, 25] }, { cursor: -1 }, { earned: 161 },
    { gallery: [1] }, { color: 2 }, { print: 2 }, { levels: [] }, { offline: 2 }, { unknown: 1 },
    { unlocked: { bogus: 1 } }, { unlocked: {} }, { stars: 99 }, { away: Infinity }]) {
    assert.equal(validate({ ...s, ...patch }), false, Object.keys(patch)[0]);
  }
});
