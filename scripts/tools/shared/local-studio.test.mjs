import test from 'node:test';
import assert from 'node:assert/strict';
import { angularStroke, applyStroke, DT, edgeCrossings, pointerPoint, stepWheel, TEETH, toothCrossings, trackFor } from '../../../public/tools/kannmu-dial/app/assets/physics.mjs';
import { feedbackDevice } from '../../../public/tools/kannmu-dial/app/assets/feedback.mjs';
import { createMotion } from '../../../public/tools/kannmu-dial/app/assets/motion.mjs';
import { library, choices, geometry, adjustBoundary, hashPack, hashRead, split, TAU } from '../../../public/tools/kannmu-dial/app/assets/core.mjs';
import * as en from '../../../public/tools/kannmu-dial/app/assets/en.mjs';
import * as zh from '../../../public/tools/kannmu-dial/app/assets/zh.mjs';
import { networkFaces, hasPoint, booleanContours, bendEdge, edgePoint, splitEdge } from '../../../public/tools/kannmu-vector/app/assets/geometry.mjs';
import { outlineText } from '../../../public/tools/kannmu-vector/app/assets/outline.mjs';
import { History, SpatialIndex, blank } from '../../../public/tools/kannmu-vector/app/assets/model.mjs';
import { sunPosition } from '../../../public/tools/kannmu-skylight/app/assets/daylight.js';

test('localized wheel decks, paste, weight editing and Unicode link round-trip', () => {
  for(const lang of [en,zh]) {
    const scenes=library(lang); assert.ok(scenes.length>=12);
    const pool=scenes.find(s=>s.id==='delivery').entries; assert.ok(new Set(pool.map(p=>p.name)).size>=80);
    const picked=choices(pool.map(p=>p.name),8); assert.equal(new Set(picked.map(p=>p.n)).size,8);
    const prev=geometry(picked);adjustBoundary(picked,2,.1);const after=geometry(picked);
    assert.ok(after[1].end>prev[1].end);assert.equal(after.at(-1).end,TAU);
    const doc={v:1,title:'茶 & café',scene:'delivery',items:picked};assert.deepEqual(hashRead(hashPack(doc)),doc);
  }
  assert.deepEqual(split('抹茶、热茶，咖啡\n抹茶,紅茶'),['抹茶','热茶','咖啡','紅茶']);
});

const dialTrack = weights => trackFor(geometry(weights.map((w, i) => ({ n: String(i), w }))));
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-10, `${actual} should be near ${expected}`);
}

test('free dial motion loses speed symmetrically and settles deterministically', () => {
  const track = dialTrack([1, 1, 1, 1]);
  const initial = { angle: .037, velocity: 15 };
  function coast(direction, reduced = false) {
    const rotor = { angle: initial.angle * direction, velocity: initial.velocity * direction };
    let steps = 0;
    for (; rotor.velocity && steps < 1200; steps++) {
      const previous = { ...rotor };
      stepWheel(rotor, track, 0, reduced);
      assert.ok(Math.abs(rotor.velocity) < Math.abs(previous.velocity));
      assert.ok((rotor.angle - previous.angle) * direction >= 0);
    }
    assert.ok(rotor.velocity === 0, 'dry friction must bring the wheel to rest');
    return { angle: rotor.angle, steps };
  }
  const forward = coast(1), backward = coast(-1), reduced = coast(1, true);
  assert.deepEqual(coast(1), forward);
  assert.equal(backward.steps, forward.steps);
  near(backward.angle, -forward.angle);
  assert.ok(forward.angle > initial.angle + 1);
  assert.ok(reduced.steps < forward.steps && reduced.angle < forward.angle);
});

test('a short rim flick coasts multiple turns, while a gentle drag and reduced motion stay short', () => {
  const track = dialTrack(Array(8).fill(1));
  function flick(displacement, hz, reduced = false) {
    const rotor = { angle: 0, velocity: 0 };
    for (let i = 0; i < Math.round(hz * .12); i++) {
      applyStroke(rotor, displacement / hz, 1 / hz, 1, reduced);
      for (let j = 0; j < 120 / hz; j++) stepWheel(rotor, track);
    }
    const release = rotor.angle;
    for (let i = 0; rotor.velocity && i < 1200; i++) stepWheel(rotor, track, 0, reduced);
    assert.equal(Math.abs(rotor.velocity), 0);
    return (rotor.angle - release) / TAU;
  }
  for (const hz of [30, 60, 120]) {
    assert.ok(flick(7.2, hz) > 1.4, `60° flick should coast beyond a turn at ${hz} Hz`);
    assert.ok(flick(-10.2, hz) < -2.5, 'a stronger opposite flick should coast farther');
    assert.ok(flick(2.4, hz) < .25, 'slow movements should not launch a full turn');
    assert.ok(flick(10.2, hz, true) < .4, 'reduced motion should retain a short coast');
  }
});

test('continued tangential contact adds momentum, brakes, then can reverse the dial', () => {
  const track = dialTrack([1, 1, 1, 1]);
  for (const direction of [-1, 1]) {
    const rotor = { angle: .31 * direction, velocity: 6 * direction };
    applyStroke(rotor, .24 * direction, .02, 1);
    const faster = rotor.velocity * direction;
    assert.ok(faster > 6, 'same-direction pull speeds up the existing rotation');

    applyStroke(rotor, -.04 * direction, .02, 1);
    assert.ok(rotor.velocity * direction > 0 && rotor.velocity * direction < faster);
    const before = rotor.angle;
    stepWheel(rotor, track);
    assert.ok((rotor.angle - before) * direction > 0, 'light opposing contact still leaves forward motion');

    applyStroke(rotor, -.27 * direction, .02, 1);
    const turn = rotor.angle;
    assert.ok(rotor.velocity * direction < 0, 'a stronger opposing pull reverses direction');
    stepWheel(rotor, track);
    assert.ok((rotor.angle - turn) * direction < 0, 'reversed momentum carries into the next step');
  }
});

test('the dial holds its exact resting angle across teeth, weighted dividers and removal', () => {
  const track = dialTrack([1, 4, .02, 8, 2]);
  const adjusted = dialTrack([1, 4, 8, 2]);
  for (const angle of [.023, -.037, ...track.flatMap(({ start, radius }) => [-start - radius * .57, -start + radius * .57])]) {
    const rotor = { angle, velocity: 0 };
    for (const current of [track, adjusted, dialTrack([1])]) {
      for (let i = 0; i < 120; i++) stepWheel(rotor, current);
      assert.equal(rotor.angle, angle);
      assert.ok(rotor.velocity === 0);
    }
  }
});

test('teeth and weighted edges count both directions across substeps and wrap seams', () => {
  const track = dialTrack([1, .001, .001, 8]);
  const samples = [-track[1].start + .005, ...track.slice(1, 3).map(({ start, end }) => -(start + end) / 2), -track[3].start - .005];
  const [from, , , to] = samples;
  const counts = samples.slice(1).map((current, i) => edgeCrossings(track, samples[i], current));
  assert.deepEqual(counts, [-1, -1, -1]);
  assert.equal(edgeCrossings(track, from, to), counts.reduce((total, count) => total + count, 0));
  assert.equal(edgeCrossings(track, to, from), 3);
  const rotor = { angle: from, velocity: -18 };
  stepWheel(rotor, track);
  assert.equal(edgeCrossings(track, from, rotor.angle), -3, 'one physics substep must not skip the two thin slices');

  const pitch = TAU / TEETH;
  const points = [-pitch * 1.2, -pitch * .5, 0, pitch * .5, pitch * 1.2];
  const crossings = points.slice(1).map((point, i) => toothCrossings(points[i], point));
  assert.equal(crossings.reduce((total, count) => total + count, 0), 3);
  assert.equal(toothCrossings(points[0], points.at(-1)), 3);
  assert.equal(toothCrossings(points.at(-1), points[0]), -3);
  for (const count of [toothCrossings, (a, b) => edgeCrossings(track, a, b)]) {
    assert.equal(count(-.005, .005), 1);
    assert.equal(count(.005, -.005), -1);
    assert.equal(count(-.005, 0) + count(0, .005), 1);
  }
  for (const turns of [-3, -1, 1, 4]) {
    assert.equal(toothCrossings(.123, .123 + turns * TAU), turns * TEETH);
    assert.equal(edgeCrossings(track, .123, .123 + turns * TAU), turns * track.length);
  }
});

test('pointer geometry distinguishes a flick from radial travel or a chord through the hub', () => {
  const rect = { left: 30, top: 50, width: 200, height: 200 };
  const at = (x, y) => pointerPoint({ clientX: x, clientY: y }, rect);
  const top = at(130, 70), right = at(210, 150);
  near(top.radius, .4);
  assert.equal(angularStroke(top, top), 0);
  assert.equal(angularStroke(top, at(130, 100)), 0);
  assert.equal(angularStroke(top, at(130, 150)), null);
  assert.equal(angularStroke(top, at(130, 230)), null);
  near(angularStroke(top, right), Math.PI / 2);
  near(angularStroke(right, top), -Math.PI / 2);
  const bottomRight = at(134, 230), bottomLeft = at(126, 230);
  near(angularStroke(bottomRight, bottomLeft), 2 * Math.atan(.05));
});

test('tapping does not launch the dial and lifting off does not add a release impulse', () => {
  let captured, requested = 0, starts = 0;
  const view = Object.assign(new EventTarget(), {
    matchMedia: () => ({ matches: false }), navigator: {}, requestAnimationFrame: () => ++requested,
  });
  const doc = Object.assign(new EventTarget(), { defaultView: view, hidden: false });
  const surface = Object.assign(new EventTarget(), {
    ownerDocument: doc, dataset: {}, focus() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 200 }),
    setPointerCapture: id => { captured = id; },
    hasPointerCapture: id => captured === id,
    releasePointerCapture: () => { captured = undefined; },
  });
  const track = dialTrack([1, 1, 1, 1]), rotor = { angle: .023, velocity: 0 };
  const motion = createMotion({
    surface, rotor, track: () => track, canTurn: () => true, findDivider: () => -1,
    feedback: { unlock() {} }, onStart: () => { starts++; },
  });
  const pointer = (type, x, y, timeStamp) => {
    const event = new Event(type);
    for (const [key, value] of Object.entries({ button: 0, isPrimary: true, pointerId: 1, clientX: x, clientY: y, timeStamp })) {
      Object.defineProperty(event, key, { value });
    }
    surface.dispatchEvent(event);
  };
  for (const y of [20, 100]) {
    pointer('pointerdown', 100, y, 0);
    pointer('pointerup', 100, y, 20);
    surface.dispatchEvent(new Event('click'));
  }
  assert.deepEqual(rotor, { angle: .023, velocity: 0 });
  assert.equal(motion.running, false);
  assert.equal(starts, 0);
  assert.equal(requested, 0);

  pointer('pointerdown', 100, 20, 100);
  pointer('pointermove', 125, 24, 120);
  const velocity = rotor.velocity;
  assert.ok(velocity > 0);
  pointer('pointerup', 125, 24, 140);
  assert.equal(rotor.velocity, velocity);
  assert.equal(starts, 1);
  assert.equal(captured, undefined);
});
test('audio replays the latest fresh strike once after the first trusted unlock', async () => {
  const strikes = [];
  let time = 0, allowAudio = false;
  class Audio {
    currentTime = 0;
    sampleRate = 100;
    state = 'suspended';
    resume() {
      if (!allowAudio) return Promise.reject(new Error('Gesture needed'));
      return Promise.resolve().then(() => { this.state = 'running'; });
    }
    createBuffer() { return { getChannelData: () => new Float32Array(10) }; }
    createBufferSource() { return { connect: node => node, start: () => strikes.push(this.state), stop() {} }; }
    createBiquadFilter() { return { frequency: {}, Q: {}, connect: node => node }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  }
  const device = feedbackDevice({ sound: true, haptic: false }, {
    AudioContext: Audio, navigator: { userActivation: { hasBeenActive: false } },
    document: { hidden: false }, performance: { now: () => time },
  });
  device.tick({ speed: 10 });
  device.tick({ speed: 14, accent: true });
  device.unlock();
  assert.deepEqual(strikes, []);
  time = 65;
  allowAudio = true;
  device.unlock(true);
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(strikes, ['running']);
  device.tick({ speed: 15 });
  await Promise.resolve();
  assert.equal(strikes.length, 1, 'replayed strike shares the normal throttle');
});

function dialFeedback(navigator = {}) {
  let now = 0;
  const prefs = { sound: false, haptic: true }, document = { hidden: false };
  const device = feedbackDevice(prefs, { navigator, document, performance: { now: () => now } });
  return { device, prefs, document, advance: ms => { now += ms; } };
}

test('phone feedback waits for activation, throttles ticks, and can be turned off', () => {
  const vibrations = [], userActivation = { hasBeenActive: false };
  const { device, prefs, document, advance } = dialFeedback({
    userActivation,
    vibrate(pattern) { vibrations.push(pattern); return true; },
  });
  device.tick({ speed: 20 });
  device.unlock();
  assert.deepEqual(vibrations, []);
  advance(10);
  userActivation.hasBeenActive = true;
  device.unlock();
  assert.equal(vibrations.length, 1);
  assert.ok(vibrations[0] > 0);
  device.unlock();
  device.tick({ speed: 40, count: 4, accent: true });
  assert.equal(vibrations.length, 1, 'nearby clicks do not flood the vibration motor');
  advance(100);
  device.tick({ speed: 40, count: 4, accent: true });
  assert.ok(vibrations[1] > vibrations[0], 'weighted edge accents have a longer pulse');
  device.tick({ landing: true });
  assert.deepEqual(vibrations[2], [27, 15, 40], 'landing is distinct and not throttled');
  device.stop();
  assert.equal(vibrations.at(-1), 0);

  prefs.haptic = false;
  advance(100);
  device.tick({ landing: true });
  device.stop();
  prefs.haptic = true;
  document.hidden = true;
  device.tick({ landing: true });
  assert.equal(vibrations.length, 4, 'disabled or hidden feedback produces no new vibration');
});

test('phone feedback drops stale activation requests and tolerates missing or blocked hardware', () => {
  const vibrations = [], userActivation = { hasBeenActive: false };
  const { device, advance } = dialFeedback({ userActivation, vibrate: pattern => vibrations.push(pattern) });
  device.tick({});
  advance(1000);
  userActivation.hasBeenActive = true;
  device.unlock();
  assert.deepEqual(vibrations, []);
  device.tick({});
  assert.equal(vibrations.length, 1);

  for (const navigator of [{}, { vibrate() { throw new Error('Vibration not allowed'); } }]) {
    const { device: silent } = dialFeedback(navigator);
    assert.equal(silent.soundSupported, false);
    assert.doesNotThrow(() => { silent.unlock(); silent.tick({ landing: true }); silent.stop(); });
  }
});

test('controller feedback throttles rumble, resets it and falls back to a legacy pulse', async () => {
  const effects = [], pulses = [], vibrations = [];
  let resets = 0;
  const { device, prefs, advance } = dialFeedback({ vibrate: pattern => vibrations.push(pattern) });
  const pad = { vibrationActuator: {
    effects: ['dual-rumble'],
    playEffect(type, options) {
      effects.push({ type, ...options });
      return effects.length === 1 ? Promise.reject(new Error('Effect unavailable')) : Promise.resolve('complete');
    },
    pulse(strength, duration) { pulses.push({ strength, duration }); return Promise.resolve(true); },
    reset() { resets++; },
  } };
  device.tick({ speed: 20, pad });
  advance(1);
  device.tick({ speed: 25, pad });
  await Promise.resolve();
  assert.equal(effects.length, 1);
  const [ordinary] = effects;
  assert.equal(ordinary.type, 'dual-rumble');
  assert.ok(ordinary.weakMagnitude > ordinary.strongMagnitude && ordinary.strongMagnitude > 0);
  assert.deepEqual(pulses, [{ strength: ordinary.weakMagnitude, duration: ordinary.duration }]);

  advance(100);
  device.tick({ accent: true, speed: 35, count: 2, pad });
  device.tick({ landing: true, pad });
  const [, accent, landing] = effects;
  assert.ok(accent.duration > ordinary.duration && accent.weakMagnitude > ordinary.weakMagnitude);
  assert.ok(landing.duration > accent.duration && landing.weakMagnitude > accent.weakMagnitude);
  device.stop();
  assert.equal(resets, 1);
  prefs.haptic = false;
  device.tick({ landing: true, pad });
  assert.equal(effects.length, 3);

  prefs.haptic = true;
  device.tick({ landing: true, pad: { hapticActuators: [{ pulse: (strength, duration) => pulses.push({ strength, duration }) }] } });
  assert.deepEqual(pulses.at(-1), { strength: landing.weakMagnitude, duration: landing.duration });
  device.tick({ landing: true, pad: {} });
  assert.deepEqual(vibrations, [], 'controller input never redirects feedback to the phone');
});

// Synthetic table fixture: a single triangle encoded with short TrueType deltas.
// No fonts are uploaded, downloaded or assumed to be installed in CI.
test('TTF outline uses the text baseline, scale and advances without rasterizing', async () => {
  const table = n=>Buffer.alloc(n);const head=table(54);head.writeUInt16BE(1000,18);
  const maxp=table(6);maxp.writeUInt16BE(2,4);const hhea=table(36);hhea.writeUInt16BE(1,34);
  const hmtx=table(6);hmtx.writeUInt16BE(300,0);const loca=table(6);
  const glyf=table(22);glyf.writeInt16BE(1);glyf.writeUInt16BE(2,10);
  glyf.set([49,51,39,200,100,200],14);loca.writeUInt16BE(glyf.length/2,4);
  const cmap=table(40);cmap.writeUInt16BE(1,2);cmap.writeUInt16BE(3,4);cmap.writeUInt16BE(10,6);cmap.writeUInt32BE(12,8);
  cmap.writeUInt16BE(12,12);cmap.writeUInt32BE(28,16);cmap.writeUInt32BE(1,24);cmap.writeUInt32BE(65,28);cmap.writeUInt32BE(65,32);cmap.writeUInt32BE(1,36);
  const tables=Object.entries({head,maxp,hhea,hmtx,loca,glyf,cmap});let at=12+16*tables.length;const header=table(at);header.writeUInt32BE(65536);header.writeUInt16BE(tables.length,4);
  for(const [i,[name,v]] of tables.entries()){const p=12+16*i;header.write(name,p,4,'ascii');header.writeUInt32BE(at,p+8);header.writeUInt32BE(v.length,p+12);at+=v.length;}
  const file=new Blob([header,...tables.map(x=>x[1])]);const text={id:'copy',type:'text',x:10,y:30,text:'AA',fontSize:100};
  const path=await outlineText(text,file);assert.deepEqual(path.contours.map(c=>c.nodes),[
    [{x:10,y:30},{x:30,y:30},{x:20,y:10}], [{x:40,y:30},{x:60,y:30},{x:50,y:10}]]);
  await assert.rejects(outlineText({...text,text:'B'},file));await assert.rejects(outlineText(text,new Blob(['bad font'])));
});

test('sunlight follows local solar time rather than frame count',()=>{
  const date=new Date(2026,2,20,12);const day=sunPosition(date,0,0,12),night=sunPosition(date,0,0,0);
  assert.ok(day.day>.98&&day.night===0&&night.night>.98);
  assert.ok(sunPosition(date,0,0,9).sun[0]>0 && sunPosition(date,0,0,15).sun[0]<0);
});
test('a diagonal produces two paintable regions; bending and splitting preserve a cubic',()=>{
  const nodes=[['a',0,0],['b',10,0],['c',10,10],['d',0,10]].map(([id,x,y])=>({id,x,y}));
  const net={type:'network',nodes,edges:['ab','bc','cd','da','ac'].map(id=>({id,a:id[0],b:id[1]})),faces:[]};
  assert.equal(networkFaces(net).length,2);bendEdge(net,'ac',.5,{x:4,y:6});const p=edgePoint(net,'ac',.5);
  assert.ok(Math.hypot(p.x-4,p.y-6)<1e-8);const id=splitEdge(net,'ac',.5);
  assert.ok(net.nodes.some(n=>n.id===id));assert.equal(networkFaces(net).length,2);
});
test('non-destructive Boolean areas agree with four truth tables',()=>{
  const shapes=[0,5].map(x=>({type:'rect',x,y:0,width:10,height:10}));const before=JSON.stringify(shapes);
  for(const [op,answers] of Object.entries({union:[true,true,true],intersect:[false,true,false],subtract:[true,false,false],exclude:[true,false,true]})) {
    const c=booleanContours(op,shapes);assert.deepEqual([2,7,12].map(x=>hasPoint(c,{x,y:3})),answers);
  }assert.equal(JSON.stringify(shapes),before);
});
test('undo/redo 220 edits and query a 5000-object spatial index',()=>{
  const orig=blank();const h=new History(orig);for(let i=0;i<220;i++)h.commit({...h.doc,name:`n${i}`},'rename');
  for(let i=0;i<220;i++)assert.ok(h.undo());assert.equal(h.doc,orig);for(let i=0;i<220;i++)assert.ok(h.redo());
  const items=Array.from({length:5000},(_,i)=>{const x=(i%100)*40,y=Math.floor(i/100)*40;return {order:i,b:{x,y,X:x+20,Y:y+20}}});
  const index=new SpatialIndex(items);for(let i=0;i<items.length;i+=17)assert.deepEqual(index.query(items[i].b),[items[i]]);
});
