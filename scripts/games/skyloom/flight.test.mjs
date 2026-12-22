import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newFlight, step, won, position, rings, END, TICK, GOAL, SURFACE } from '../../../public/games/skyloom/flight.mjs';

// A fresh input decision at most once per 200 ms, no direct position overrides.
function run(decide, interval = 24) {
  const f = newFlight(), events = [];
  let held = false;
  for (let tick = 0; tick < Math.ceil(END/TICK) + 2; tick++) {
    if (!(tick % interval)) held = decide(f);
    const event = step(f,held);
    if (event) events.push(event);
  }
  assert.equal(f.time,END);
  assert.equal(events.length,rings.length);
  assert.equal(f.trace.length,1 + Math.round(20*rings.at(-1).time));
  for (const [i,ring] of rings.entries()) {
    assert.equal(f.marks[i].y,f.trace[Math.round(20*ring.time)]);
    assert.equal(position(ring,ring.time),ring.y);
  }
  assert.ok(f.trace.every(y => y >= 127 && y < SURFACE));
  const snapshot = structuredClone(f);
  step(f,true);
  assert.deepEqual(f,snapshot);
  return { f,events };
}
const steer = f => f.y > rings[f.next]?.y;

test('all 36 centers reachable; gold starts on the following beat and lasts three rings', () => {
  const { f,events } = run(steer,1);
  assert.equal(f.perfect,36);
  assert.equal(f.longest,36);
  assert.deepEqual(events.slice(0,7).map(e => e.points), [200,200,200,400,400,400,200]);
  assert.equal(events[2].ignite,true);
  assert.equal(f.score,10800);
  assert.ok(won(f));
});

test('ordinary controls win; a held or idle input alone loses', () => {
  assert.ok(won(run(steer).f));
  assert.equal(won({hits:GOAL-1}),false);
  assert.equal(won({hits:GOAL}),true);
  for (const held of [true,false]) assert.ok(!won(run(() => held).f));
});

test('the same glancing miss breaks the chain normally but fits the wider gold ring', () => {
  for (const fire of [0,2]) {
    const gate = rings[0];
    const f = {...newFlight(), fire, charge:fire ? 0 : 4, chain:4,
      y:gate.y+gate.radius+24, time:gate.time-TICK};
    const event = step(f,false);
    assert.equal(event.hit,!!fire);
    assert.equal(event.perfect,false);
    assert.equal(event.points,fire ? 200 : 0);
    assert.equal(f.charge,0);
    assert.equal(f.chain,fire ? 5 : 0);
    assert.equal(f.fire,fire ? 1 : 0);
  }
});

test('the replay uses the same melody, leaves misses silent and ornaments perfect hits', async () => {
  const { Music } = await import('../../../public/games/skyloom/music.mjs');
  const { f,events } = run(state => state.time < 20 && steer(state), 12);
  assert.ok(f.hits < 36 && f.perfect > 0 && f.hits > f.perfect);
  const music = new Music(), notes = [];
  music.pluck = (note, offset = 0) => notes.push({ note, offset });
  music.context = { currentTime: 0 };
  music.on = true;
  music.startTime = music.cursor = 0;
  for (const [i,event] of events.entries()) {
    notes.length = 0;
    music.ring({...event, ignite:false}, i);
    const expected = notes.splice(0).map(n => n.note);
    assert.equal(expected.length,event.perfect ? 2 : Number(event.hit));
    music.context.currentTime = (event.ring.time - .24) / 6;
    music.echo(f,rings);
    assert.deepEqual(notes.map(n => n.note), expected);
    if (event.hit) assert.ok(Math.abs(notes[0].offset - .04) < 1e-8);
    music.echo(f,rings);
    assert.equal(notes.length, expected.length);
  }
  music.context.currentTime = 10;
  assert.equal(music.echo(f,rings),null);
});
