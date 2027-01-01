import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncrementalGame } from '../../../public/games/shared/incremental/engine.mjs';
import { createSaveStore, MAX_SAVE_LENGTH } from '../../../public/games/shared/incremental/save.mjs';
import { rules, createState, validate, plant, advance, buy, quote, production, wallet, collect, finished, travel, lifetime, goal, DEW, MAX_MARKS } from '../../../public/games/desert-forest/forest.mjs';

const sow = n => Array.from({length: n}).reduce((s, _, i) => plant(s, i/n, .2), createState());
const pipe = () => buy(sow(12), 1);

test('newcomer paths, integer seed ledger and fractional production', () => {
  const start = createState();
  assert.equal(validate(start), true);
  assert.equal(buy(start, 0), start);
  const five = Object.freeze(sow(5));
  let s = buy(five, 0);
  assert.equal(production(s).tap, 2);
  assert.equal(wallet(s), 0);
  for (let i=0;i<6;i++) s = plant(s,.2,.4);
  assert.equal(s.trees, 17);
  assert.equal(wallet(buy(s,1)), 0);
  s = pipe();
  assert.equal(production(s).rate, .5);
  const first = advance(s, 1);
  assert.equal(first.trees, 12.5);
  assert.equal(wallet(first), 0);
  assert.equal(advance(first,1).trees, 13);
  assert.equal(advance(first,1).unlocked, s.unlocked);
  assert.equal(collect(first), first);
  s = advance(s, 1200, {offline:true});
  assert.equal(s.dew, DEW*3);
  const bulk = quote(s, 1, 10);
  assert.equal(bulk.quantity, 10);
  const bought = buy(s, 1, 10);
  assert.equal(production(bought).rate, 11);
  assert.equal(wallet(bought), wallet(s) - bulk.cost);
  assert.equal(bought.trees,s.trees);
  assert.equal(collect(bought).trees,bought.trees + 275);
  assert.equal(validate(collect(bought)),true);
  assert.equal(travel(s,true),s);
});

test('real engine: 8h cap on reload, blocked writes, atomic reset and import', () => {
  let raw, rejected = false;
  const storage = { getItem: () => raw ?? null, setItem(_, value) { if (rejected) throw Error(); raw = value; } };
  const store = createSaveStore({ ...rules, storage });
  assert.ok(store.write(pipe(), 0).ok);
  let now = 0;
  const game = createIncrementalGame({ ...rules, storage, platform: { document: new EventTarget(), window: new EventTarget(),
    wallNow: () => 86400000 + now, monotonicNow: () => now, requestFrame: () => 1, cancelFrame() {} } });
  game.start();
  const away = game.getState();
  assert.equal(away.offline,28800); assert.equal(away.offlineTrees,14400);
  assert.equal(away.trees,14412);
  now = 500;
  game.act(s => buy(s,1));
  assert.equal(game.getState().trees,14412.25);
  now += 1000;
  const text = game.exportSave().text;
  assert.equal(game.getState().trees,14413.25);
  const before = game.getState();
  for (const [source, reason] of [['{','invalid'], [text.replace('desert-forest','other'),'wrong-game'],
    [text.replace('"version":1','"version":2'),'future-version'], ['x'.repeat(MAX_SAVE_LENGTH+1),'too-large']]) {
    assert.equal(game.importSave(source).reason, reason); assert.equal(game.getState(), before);
  }
  rejected = true;
  assert.equal(game.reset().reason, 'storage'); assert.equal(game.importSave(text).reason,'storage');
  assert.equal(game.getState(),before);
  rejected = false;
  assert.ok(game.reset().ok); assert.deepEqual(game.getState(),createState());
  assert.ok(game.importSave(text).ok); assert.deepEqual(game.getState(),before);
  raw += ' ';
  assert.equal(game.save().reason,'conflict');
  game.dispose();
});

test('malformed state is rejected; manual planting keeps the first root and a bounded tail', () => {
  const base = sow(200);
  assert.equal(base.marks.length,MAX_MARKS); assert.deepEqual(base.marks[0],[0,.2]);
  assert.equal(validate(base),true);
  for (const patch of [{ unknown:0 },{ round:1,roots:2 },{ levels:[-1,0,0,0,0,0] },{ levels:[99,0,0,0,0,0] },
    { levels:[] },{ levels:[0,0,0,0,0,101] },{ marks:[[.8,1.2]] },{ marks:[] },{ marks:[...base.marks,[0,0]] },
    { trees:NaN },{ trees:1e13 },{ dew:271 },{ unlocked:{invalid:0} },{ unlocked:{} },{ offline:2 },{ taps:10000 }]) {
    assert.equal(validate({...base,...patch}),false,JSON.stringify(patch));
  }
});

test('ten playable maps: idle strategy buys highest tier first every 15 seconds', () => {
  let s = createState(), seconds = 0;
  for (let map=0;map<10;map++) {
    for (let i=0;i<20;i++) s=plant(s,.4,.5);
    while (!finished(s) && s.age < 14400) {
      for (let i=5;i>=1;i--) s=buy(s,i,100);
      s=advance(s,15);
      assert.ok(validate(s));
    }
    assert.ok(finished(s));
    assert.ok(s.age > 1200 && s.age < 14400);
    assert.equal(advance(s, 28800, {offline:true}).trees,goal(s));
    assert.equal(plant(s,0,0),s); assert.equal(buy(s,1),s);
    const next = travel(s,true);
    assert.ok(validate(next)); assert.equal(next.roots,Math.min(map+1,8));
    assert.equal(next.trees,0); assert.equal(wallet(next),0); assert.equal(production(next).rate,0);
    assert.equal(lifetime(s),lifetime(next)); assert.equal(next.unlocked.grove,s.unlocked.grove);
    assert.equal(next.taps,s.taps); assert.equal(next.elapsed,s.elapsed);
    assert.equal(travel(s,false).roots,s.roots);
    seconds += s.age; s=next;
  }
  assert.ok(seconds > 8*3600);
});
