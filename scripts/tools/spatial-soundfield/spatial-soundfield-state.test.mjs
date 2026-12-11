import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { HeadTiming, RoomNetwork, SourceAcoustics } from '../../../public/tools/spatial-soundfield/audio-dsp.js';
import { binauralGain, levelGain, measureLevel, recordingPeakGain, SYNTH_GAIN } from '../../../public/tools/spatial-soundfield/audio-level.js';
import { SpatialAudioEngine } from '../../../public/tools/spatial-soundfield/audio-engine.js';
import { SOUNDS } from '../../../public/tools/spatial-soundfield/sounds.js';
import { BEARINGS, BUS_CHANNELS, responseEnvelope } from '../../../public/tools/spatial-soundfield/audio-space.js';
import { collectOrphanAudio, exportLibrary, importLibrary, loadState, newTrack, persist, readShare, registerAudioTab, saveMix, shareHash } from '../../../public/tools/spatial-soundfield/field-state.js';

const legacyDevices = { volume: .96, spatialMode: 'stereo', masterMuted: true };
const legacyTrack = { soundId: 'felt-piano', uid: 'old', x: .2, y: -.3, z: .9, volume: .31, muted: true };
const legacyMix = { ...legacyDevices, name: '旧场景', tracks: [legacyTrack], warmth: .17, shelter: .63, soloUid: 'old' };
const legacyV1 = '#s=' + encodeURIComponent(Buffer.from(JSON.stringify(legacyMix)).toString('base64'));
const legacyV2 = '#s=2.' + Buffer.from(JSON.stringify(['旧场景', '', 960, 170, 630, 1, 0, 1,
  [[0, 200, -300, 900, 310, 650, 350, -250, 1, 13, 330, 10]]])).toString('base64url');
const legacyV3 = '#s=3.' + Buffer.from(JSON.stringify(['旧场景', '', 170, 630, 0,
  [[0, 200, -300, 310, 650, 350, -250, 1, 13, 330, 10, 425]]])).toString('base64url');

const localControls = { voiceMask: .7, air: true, space: .82, frontBack: .34, showField: false };

function checkSceneOnly(mix) {
  for (const key of Object.keys({ ...legacyDevices, ...localControls })) assert.ok(!Object.hasOwn(mix, key), key);
  for (const track of mix.tracks) assert.ok(!Object.hasOwn(track, 'z'));
}


test('a private backup retains local placements and solo across the entire library', () => {
  const local = newTrack('local-clip', { custom: true, audioKey: 'clip', en: 'room.wav', x: .42, elevation: -.3, tone: .62 });
  const mix = saveMix({ tracks: [local], soloUid: local.uid });
  const preset = { ...mix, id: 'my-room', name: 'Room' };
  const result = importLibrary(JSON.parse(JSON.stringify(exportLibrary({ ...mix, savedPresets: [preset] }))));
  assert.deepEqual(result.field, mix);
  assert.deepEqual(result.presets, [preset]);
});

test('public links omit local recordings but preserve built-in sound controls and solo', () => {
  const local = newTrack('local-clip', { custom: true, audioKey: 'clip', en: 'private.wav' });
  const beat = newTrack('binaural-beta', { x: -.42, y: .25, beat: 13.5, carrier: 260, beatNoise: .376 });
  const state = saveMix({ tracks: [local, beat], soloUid: beat.uid, spatialMode: 'stereo', shelter: .92 });
  const field = readShare(shareHash(state));
  assert.equal(field.tracks.length, 1);
  const { uid, ...track } = field.tracks[0];
  assert.deepEqual({ ...track, uid: beat.uid }, state.tracks[1]);
  assert.equal(field.soloUid, uid);
  checkSceneOnly(field);
  assert.equal(field.shelter, .92);
  assert.equal(shareHash({ ...state, ...legacyDevices }), shareHash(state));
  const payload = Buffer.from(shareHash(state).slice(5), 'base64url').toString();
  assert.match(shareHash(state), /^#s=4\./);
  assert.equal(JSON.parse(payload).length, 8);
  assert.doesNotMatch(payload, /private\.wav|local-clip/);
});

test('v1/v2/v3 links and configuration backups keep their old track and scene controls', () => {
  const preset = { ...legacyMix, id: 'my-old-preset' };
  const inputs = [legacyV1, legacyV2, legacyV3].map(readShare);
  for (const backup of [{ version: 1, ...legacyMix }, { version: 2, field: legacyMix, savedPresets: [preset] }]) {
    const { field, presets } = importLibrary(backup);
    inputs.push(field, ...presets);
  }
  for (const mix of inputs) {
    checkSceneOnly(mix);
    assert.equal(mix.soloUid, mix.tracks[0].uid);
    const [track] = mix.tracks;
    assert.deepEqual([mix.name, mix.warmth, mix.shelter, track.x, track.y, track.volume, track.muted, track.beatNoise],
      ['旧场景', .17, .63, .2, -.3, .31, true, mix === inputs[2] ? .425 : .12]);
  }
  const [track] = inputs[1].tracks;
  assert.deepEqual([track.elevation, track.mood, track.motion, track.drift, track.carrier, track.beat], [-.25, 'bright', 'sway', true, 330, 10]);
  // Binaural beta's index postdates the café tracks in the old catalog.
  const indexed = ['Beta', '', 250, 100, -1, [[51, 0, 0, 220, 650, 350, 0, 0, 0, 220, 16, 120]]];
  assert.equal(readShare('#s=3.' + Buffer.from(JSON.stringify(indexed)).toString('base64url')).tracks[0].soundId, 'binaural-beta');
  assert.equal(readShare('#s=3.invalid'), null);
});

test('v4 preserves the room, ambient controls and source settings without headphone calibration', () => {
  const state = { ...localControls, sceneId: 'cafe', room: 'cabin', respond: true, harmony: true, tracks: [
    newTrack('cafe-conversation', { spread: .825, outside: true, motion: 'wander', motionSpeed: 1.37, breathMode: 'slow' }),
  ] };
  const expected = saveMix(state);
  const hash = shareHash(state);
  assert.equal(hash, shareHash({ ...state, frontBack: .08, air: false }));
  for (const mix of [readShare(hash), importLibrary(exportLibrary(state)).field]) {
    checkSceneOnly(mix);
    assert.deepEqual({ ...mix, tracks: mix.tracks.map((track, index) => ({ ...track, uid: expected.tracks[index].uid })) }, expected);
  }
});

test('beat noise accepts silence, clamps endpoints, defaults invalid values, and survives a backup', () => {
  for (const [value, expected] of [[undefined, .12], [NaN, .12], [-.8, 0], [1.2, 1], [0, 0], [.927, .927]]) {
    const track = newTrack('binaural-beta', { z: .8, beatNoise: value });
    assert.equal(track.beatNoise, expected);
    assert.ok(!('z' in track));
    const preset = { ...legacyMix, id: 'field', tracks: [{ ...track, z: .8, beatNoise: value }] };
    const backup = exportLibrary({ ...preset, savedPresets: [preset] });
    for (const mix of [backup.field, ...backup.savedPresets, importLibrary(backup).field, readShare(shareHash(preset))]) {
      checkSceneOnly(mix);
      assert.equal(mix.tracks[0].beatNoise, expected);
    }
  }
});

test('shared fields respect the listening device and persist migrated scenes without device settings', (t) => {
  const location = { hash: legacyV2 };
  const data = new Map();
  for (const [key, value] of Object.entries({ location, localStorage: { getItem: (id) => data.get(id) ?? null, setItem: (id, json) => data.set(id, json) } })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  }
  const device = { volume: 0, spatialMode: 'hrtf', masterMuted: false, ...localControls };
  const state = { ...legacyMix, ...device, savedPresets: [{ ...legacyMix, id: 'my-old-preset' }] };
  assert.ok(persist(state));
  const [saved] = [...data.values()].map(JSON.parse);
  checkSceneOnly(saved.savedPresets[0]);
  assert.ok(!('z' in saved.tracks[0]));
  for (const hash of ['', legacyV1, legacyV2, shareHash(legacyMix)]) {
    location.hash = hash;
    const loaded = loadState();
    for (const [key, value] of Object.entries(device)) assert.equal(loaded[key], value);
    assert.equal(loaded.tracks[0].beatNoise, .12);
    checkSceneOnly(loaded.savedPresets[0]);
  }
  location.hash = '';
  assert.ok(persist({ ...state, ...legacyDevices, tracks: [newTrack('binaural-theta', { beatNoise: .74 })] }));
  const loaded = loadState();
  for (const [key, value] of Object.entries(legacyDevices)) assert.equal(loaded[key], value);
  assert.equal(loaded.tracks[0].beatNoise, .74);
});

test('no successful save or no tab coordination never authorizes garbage collection', async (t) => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  t.after(() => previous ? Object.defineProperty(globalThis, 'navigator', previous) : delete globalThis.navigator);
  assert.equal(await registerAudioTab(), false);
  assert.equal(await collectOrphanAudio({ tracks: [], savedPresets: [] }), 0);
});

test('mono sources produce a late tail in both ears and the hall outlasts the study', () => {
  function lateEnergy(room) {
    const reverb = new RoomNetwork(48000);
    reverb.setRoom(room, true);
    const mono = new Float32Array(128);
    const output = [new Float32Array(128), new Float32Array(128)];
    const late = [0, 0];
    mono[0] = 1;
    for (let frame = 0; frame < 600; frame++) {
      reverb.process([mono, mono], output);
      mono[0] = 0;
      if (frame < 250) continue;
      for (let ear = 0; ear < output.length; ear++) {
        for (const sample of output[ear]) late[ear] += sample * sample;
      }
    }
    return late;
  }
  const study = lateEnergy('studio');
  const hall = lateEnergy('hall');
  assert.ok(study.every(energy => energy > 0 && Number.isFinite(energy)));
  assert.ok(hall.every((energy, ear) => Number.isFinite(energy) && energy > study[ear]));
});

test('calibration adjusts the ear timing for a side source around the neutral HRTF', () => {
  function difference(width) {
    const timing = new HeadTiming(48000);
    const inputs = Array.from({ length: BUS_CHANNELS }, () => []);
    const signal = new Float32Array(128);
    const output = [new Float32Array(128), new Float32Array(128)];
    for (let step = 0; step < 240; step++) timing.process(inputs, output, width);
    signal[0] = 1;
    inputs[BEARINGS / 4] = [signal, signal]; // Right at ear height.
    timing.process(inputs, output, width);
    const arrival = output.map(ear => ear.reduce((sum, sample, index) => sum + sample * index, 0));
    return arrival[0] - arrival[1];
  }
  assert.equal(difference(.5), 0);
  assert.ok(difference(1) > 14);
  assert.ok(difference(0) < -14);
});

test('dry stereo stays separated and distance does not attenuate the room send', () => {
  const block = n => Array.from({ length: n }, () => new Float32Array(128));
  function render(radius) {
    const dsp = new SourceAcoustics(48000), input = block(2), events = block(2);
    const dry = block(2), wet = block(2), room = block(BUS_CHANNELS), pose = block(6);
    const s = { angle: 0, radius, elevation: -.8, breathing: 0, tone: 7000, room: 'cabin', space: .5,
      frontBack: .5, spread: 1, shelter: .2, level: .4, fade: .015, weather: 1, meter: true };
    for (let b = 0; b < 260; b++) {
      s.angle = -b * .9;
      input[0].forEach((_, i, arr) => { arr[i] = Math.sin((b * 128 + i) * .096); });
      room.forEach(arr => arr.fill(0));
      const m = dsp.process(input, events, room, dry, wet, pose, s, true);
      assert.ok(m.rms > 0 && Number.isFinite(m.rms));
      assert.ok(room.every(arr => arr.every(Number.isFinite)));
      assert.ok(dsp.taps.every(t => t.delay >= 1 && t.delay <= dsp.mask - 2));
    }
    assert.ok(dry[1].every(v => v === 0));
    assert.ok(wet[1].every(v => v === 0));
    const energy = arr => arr.reduce((sum, v) => sum + v*v, 0);
    return [energy(dry[0]), energy(wet[0])];
  }
  const near = render(.05), far = render(.95);
  assert.ok(near[0] > far[0] * 8);
  assert.equal(near[1], far[1]);
});

test('active recording loudness matches across gain, silence, and stereo polarity', () => {
  const rate = 48000;
  const signal = (amplitude, seconds = 1, polarity = 1) => Float32Array.from({ length: seconds * rate },
    (_, i) => i >= rate ? 0 : amplitude * polarity * Math.sin(2 * Math.PI * 440 * i / rate));
  const quiet = measureLevel([signal(.009, 3), signal(.009, 3, -1)], rate, 8000);
  const loud = measureLevel([signal(.6)], rate, 8000);
  assert.ok(levelGain(quiet.rms, quiet.peak) > 10);
  assert.ok(levelGain(loud.rms, loud.peak) < 1);
  assert.ok(Math.abs(20 * Math.log10(quiet.rms * levelGain(quiet.rms, quiet.peak) / (loud.rms * levelGain(loud.rms, loud.peak)))) < .1);
  assert.deepEqual(measureLevel([signal(0)], rate), { rms: 0, peak: 0 });
  assert.equal(levelGain(0, 0), 1);
  assert.equal(levelGain(.004, .95), 1);
  assert.equal(levelGain(.004), 24);
  assert.equal(recordingPeakGain(.7), 1);
  assert.ok(recordingPeakGain(12) * 12 < 1.05);
  assert.ok(recordingPeakGain(12) * 12 > .98);
  assert.ok(binauralGain(80, 90, rate) > binauralGain(220, 230, rate));
  assert.ok(SOUNDS.filter(d => d.kind !== 'binaural' && (!d.recordingOnly || d.event)).every(d => SYNTH_GAIN[d.id] > 0));
});

test('the default window audibly cuts treble across dry, room, and reflection paths', () => {
  const track = newTrack('window-rain');
  const def = SOUNDS.find(d => d.id === track.soundId);
  const engine = new SpatialAudioEngine();
  assert.equal(track.outside, false);
  const settings = { ...engine.spatialSettings(track, {}, .08, def), angle: 0, radius: .4, breathing: 0, weather: 1 };
  const outside = engine.spatialSettings({ ...track, outside: true }, { shelter: 0 }, .08, def).shelter;
  const fullyClosed = engine.spatialSettings({ ...track, outside: true }, { shelter: 1 }, .08, def).shelter;
  function render(hz, shelter, brightness) {
    const block = n => Array.from({ length: n }, () => new Float32Array(128));
    const dsp = new SourceAcoustics(48000), input = block(2), events = block(2);
    const dry = block(2), wet = block(2), room = block(BUS_CHANNELS), pose = block(6);
    const state = { ...settings, shelter, brightness, meter: false };
    const sum = [0, 0, 0];
    for (let n = 0; n < 180; n++) {
      for (let i = 0; i < 128; i++) input[0][i] = Math.sin(2 * Math.PI * (128 * n + i) * hz / 48000);
      room.forEach(channel => channel.fill(0));
      dsp.process(input, events, room, dry, wet, pose, state, false);
      if (n < 90) continue;
      for (const [index, channels] of [dry, wet, room].entries()) {
        for (const ch of channels) for (const value of ch) sum[index] += value * value;
      }
    }
    return sum;
  }
  const indoors = render(3500, 0, .65);
  const behindGlass = render(3500, outside, .65);
  const closed = render(3500, fullyClosed, .65);
  const bass = render(180, 0, .65);
  const bassOutside = render(180, outside, .65);
  const dark = render(3500, 0, 0);
  const bright = render(3500, 0, 1);
  for (let i = 0; i < 3; i++) {
    assert.ok(10 * Math.log10(indoors[i] / behindGlass[i]) > 9);
    assert.ok(closed[i] < behindGlass[i]);
    assert.ok(10 * Math.log10(bass[i] / bassOutside[i]) < 4);
    assert.ok(10 * Math.log10(bright[i] / dark[i]) > 10);
  }
});

test('a thunder response peaks after four seconds and ends after sixteen', () => {
  const storm = [{ at: 10, strength: .7 }];
  assert.equal(responseEnvelope(14, [], 4, 12), 0);
  assert.equal(responseEnvelope(9, storm, 4, 12), 0);
  assert.equal(responseEnvelope(12, storm, 4, 12), .35);
  assert.equal(responseEnvelope(14, storm, 4, 12), .7);
  assert.equal(responseEnvelope(20, storm, 4, 12), .35);
  assert.equal(responseEnvelope(26, storm, 4, 12), 0);
});

// Set PLAYWRIGHT_CORE to an installed playwright-core package path to run real IDB + cross-document locks.
test('Chromium GC respects durable, live, importing, and other-tab roots', { skip: !process.env.PLAYWRIGHT_CORE, timeout: 30000 }, async (t) => {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE);
  const browser = await chromium.launch(process.env.BROWSER_BIN ? { executablePath: process.env.BROWSER_BIN } : { channel: 'chrome' });
  t.after(() => browser.close());
  const context = await browser.newContext();
  await context.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Storage test</title>' });
    if (path !== '/field-state.js' && path !== '/sounds.js') return route.abort();
    return route.fulfill({ contentType: 'text/javascript', path: fileURLToPath(new URL(`../../../public/tools/spatial-soundfield${path}`, import.meta.url)) });
  });
  async function tab() {
    const page = await context.newPage();
    await page.goto('http://localhost/');
    assert.ok(await page.evaluate(async () => {
      window.api = await import('./field-state.js');
      return api.registerAudioTab();
    }));
    return page;
  }
  const first = await tab();
  assert.ok(await first.evaluate(async () => {
    const local = (key) => api.newTrack(`local-${key}`, { custom: true, audioKey: key });
    window.state = { tracks: [local('current'), local('durable')], savedPresets: [{ id: 'keep', name: 'Keep', tracks: [local('preset')] }] };
    for (const key of ['current', 'durable', 'preset', 'live', 'other', 'incoming', 'orphan']) await api.storeAudio(key, new Blob([key]));
    const result = api.persist(state);
    state.tracks.pop(); // Still referenced by the durable snapshot.
    state.tracks.push(local('live')); // A reference not yet saved.
    return result;
  }));
  const second = await tab();
  await second.evaluate(() => { window.state = api.loadState(); state.tracks.push(api.newTrack('local-other', { custom: true, audioKey: 'other' })); });
  assert.equal(await first.evaluate(() => api.collectOrphanAudio(state)), 0);
  assert.ok(await second.evaluate(async () => !!await api.loadAudio('other')));
  await second.close();
  assert.equal(await first.evaluate(() => api.withAudioImport(async () => {
    const deleted = await api.collectOrphanAudio(state);
    state.tracks.push(api.newTrack('local-incoming', { custom: true, audioKey: 'incoming' }));
    return deleted;
  })), 0);
  assert.equal(await first.evaluate(() => api.collectOrphanAudio(state)), 2);
  assert.deepEqual(await first.evaluate(() => Promise.all(['current', 'durable', 'preset', 'live', 'incoming', 'orphan', 'other'].map(async key => !!await api.loadAudio(key)))),
    [true, true, true, true, true, false, false]);
  assert.equal(await first.evaluate(async () => {
    const key = 'kannmu-spatial-soundfield-v1';
    localStorage.setItem(key, JSON.stringify({ ...state, name: 'newer save' }));
    return api.collectOrphanAudio(state);
  }), 0);
  assert.ok(await first.evaluate(async () => !!await api.loadAudio('durable')));
  assert.equal(await first.evaluate(async () => {
    api.persist(state);
    state.unsavable = state;
    if (api.persist(state)) throw new Error('expected save failure');
    delete state.unsavable;
    return api.collectOrphanAudio(state);
  }), 0);
  assert.ok(await first.evaluate(async () => !!await api.loadAudio('durable')));
  assert.deepEqual(await first.evaluate(async () => {
    api.persist(state);
    const sweep = api.collectOrphanAudio(state);
    const importing = api.withAudioImport(async () => !!await api.loadAudio('durable'));
    return Promise.all([sweep, importing]);
  }), [0, true]);
  assert.deepEqual(await first.evaluate(async () => {
    const sweep = api.collectOrphanAudio(state);
    state.name = 'new successful save';
    api.persist(state);
    return Promise.all([sweep, api.collectOrphanAudio(state)]);
  }), [1, 1]);
  assert.equal(await first.evaluate(() => api.loadAudio('durable')), undefined);
});
