import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { collectOrphanAudio, exportLibrary, importLibrary, loadState, newTrack, persist, readShare, registerAudioTab, saveMix, shareHash } from '../../docs/tools/spatial-soundfield/field-state.js';

const legacyDevices = { volume: .96, spatialMode: 'stereo', masterMuted: true };
const legacyTrack = { soundId: 'felt-piano', uid: 'old', x: .2, y: -.3, z: .9, volume: .31, muted: true };
const legacyMix = { ...legacyDevices, name: '旧场景', tracks: [legacyTrack], warmth: .17, shelter: .63, soloUid: 'old' };
const legacyV1 = '#s=' + encodeURIComponent(Buffer.from(JSON.stringify(legacyMix)).toString('base64'));
const legacyV2 = '#s=2.' + Buffer.from(JSON.stringify(['旧场景', '', 960, 170, 630, 1, 0, 1,
  [[0, 200, -300, 900, 310, 650, 350, -250, 1, 13, 330, 10]]])).toString('base64url');

function checkSceneOnly(mix) {
  for (const key of Object.keys(legacyDevices)) assert.ok(!Object.hasOwn(mix, key), key);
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
  assert.equal(JSON.parse(payload).length, 6);
  assert.doesNotMatch(payload, /private\.wav|local-clip/);
});

test('v1/v2 links and configuration backups keep their old track and scene controls', () => {
  const preset = { ...legacyMix, id: 'my-old-preset' };
  const inputs = [legacyV1, legacyV2].map(readShare);
  for (const backup of [{ version: 1, ...legacyMix }, { version: 2, field: legacyMix, savedPresets: [preset] }]) {
    const { field, presets } = importLibrary(backup);
    inputs.push(field, ...presets);
  }
  for (const mix of inputs) {
    checkSceneOnly(mix);
    assert.equal(mix.soloUid, mix.tracks[0].uid);
    const [track] = mix.tracks;
    assert.deepEqual([mix.name, mix.warmth, mix.shelter, track.x, track.y, track.volume, track.muted, track.beatNoise],
      ['旧场景', .17, .63, .2, -.3, .31, true, .12]);
  }
  const [track] = inputs[1].tracks;
  assert.deepEqual([track.elevation, track.mood, track.motion, track.drift, track.carrier, track.beat], [-.25, 'bright', 'sway', true, 330, 10]);
  assert.equal(readShare('#s=3.invalid'), null);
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
  const device = { volume: 0, spatialMode: 'hrtf', masterMuted: false };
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
    return route.fulfill({ contentType: 'text/javascript', path: fileURLToPath(new URL(`../../docs/tools/spatial-soundfield${path}`, import.meta.url)) });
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
