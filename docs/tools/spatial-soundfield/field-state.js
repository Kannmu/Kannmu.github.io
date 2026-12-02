import { SOUNDS, SOUND_BY_ID } from './sounds.js';

export const MAX_TRACKS = 16;
export const MAX_PRESETS = 24;
export const MOTIONS = ['still', 'sway', 'orbit'];
export const MOODS = ['calm', 'bright', 'dreamy', 'melancholy'];
const KEY = 'kannmu-spatial-soundfield-v1';
const DB_NAME = 'kannmu-spatial-soundfield';
const STORE = 'audio';
const ids = SOUNDS.map(({ id }) => id);
export const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const number = (value, fallback, min = 0, max = 1) => typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback;
const text = (value, fallback, max = 64) => typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;

export function position(x, y) {
  const radius = Math.max(1, Math.hypot(x, y));
  return { x: x / radius, y: y / radius };
}

export function newTrack(soundId, overrides = {}) {
  const definition = SOUND_BY_ID.get(soundId);
  const { z: _legacyDepth, beatNoise, ...settings } = overrides;
  return {
    uid: uid(), soundId, x: 0, y: 0, volume: 0.22, tone: 0.65, drift: true,
    motion: 'still', density: 0.35, elevation: 0, muted: false, mood: 'calm',
    carrier: definition?.pitch ?? 220, beat: definition?.beat ?? 10, ...settings,
    beatNoise: number(beatNoise, 0.12),
  };
}

function cleanTracks(value, allowLocal = true) {
  if (!Array.isArray(value)) return null;
  const used = new Set();
  return value.slice(0, MAX_TRACKS).flatMap((track) => {
    if (!track || typeof track !== 'object' || (!allowLocal && track.custom)) return [];
    const custom = allowLocal && track.custom === true && typeof track.audioKey === 'string' && !!track.audioKey && track.audioKey.length <= 512;
    if (!custom && !SOUND_BY_ID.has(track.soundId)) return [];
    const defaults = newTrack(track.soundId);
    const trackUid = typeof track.uid === 'string' && /^[a-z0-9-]{1,70}$/i.test(track.uid) && !used.has(track.uid) ? track.uid : defaults.uid;
    used.add(trackUid);
    const localName = text(track.en, 'Local audio', 120);
    const names = custom ? { custom, audioKey: track.audioKey, en: localName, zh: text(track.zh, localName, 120) } : {};
    return [{
      ...defaults, ...names, uid: trackUid, soundId: custom ? `local-${track.audioKey}` : defaults.soundId,
      ...position(number(track.x, 0, -1, 1), number(track.y, 0, -1, 1)), beatNoise: number(track.beatNoise, defaults.beatNoise),
      volume: number(track.volume, defaults.volume), tone: number(track.tone, defaults.tone),
      drift: track.drift !== false, motion: MOTIONS.includes(track.motion) ? track.motion : 'still',
      density: number(track.density, defaults.density), elevation: number(track.elevation, 0, -1, 1),
      muted: track.muted === true, mood: MOODS.includes(track.mood) ? track.mood : 'calm',
      carrier: number(track.carrier, defaults.carrier, 80, 600), beat: number(track.beat, defaults.beat, 1, 45),
    }];
  });
}

function cleanMix(input, fallback = {}, allowLocal = true) {
  const tracks = cleanTracks(input?.tracks, allowLocal) ?? fallback.tracks ?? [];
  return {
    tracks, name: text(input?.name, fallback.name || ''), sceneId: text(input?.sceneId, '', 100),
    warmth: number(input?.warmth, fallback.warmth ?? 0.25), shelter: number(input?.shelter, fallback.shelter ?? 0.10),
    soloUid: tracks.some(({ uid: id }) => id === input?.soloUid) ? input.soloUid : null,
  };
}

function cleanPresets(value, allowLocal = true) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  return value.slice(0, MAX_PRESETS).flatMap((preset) => {
    if (!Array.isArray(preset?.tracks) || typeof preset.name !== 'string' || !preset.name.trim()) return [];
    const id = typeof preset.id === 'string' && /^[a-z0-9-]{1,70}$/i.test(preset.id) && !seen.has(preset.id) ? preset.id : uid();
    seen.add(id);
    return [{ ...cleanMix(preset, {}, allowLocal), id }];
  });
}

const initialTracks = () => [
  newTrack('pink-noise', { x: 0.03, y: -0.57, volume: 0.24, tone: 0.60, density: 0 }),
  newTrack('window-rain', { x: -0.55, y: 0.26, volume: 0.30, tone: 0.57, motion: 'sway' }),
  newTrack('felt-piano', { x: 0.53, y: 0.24, volume: 0.18, density: 0.30 }),
];

export function timerSettings(input = {}) {
  return {
    focusDuration: number(input.focusDuration, 25, 1, 240), breakDuration: number(input.breakDuration, 5, 1, 60),
    timerFade: number(input.timerFade, 30, 15, 180), timerMode: input.timerMode === 'pomodoro' ? 'pomodoro' : 'focus',
    timerFinish: ['fade', 'chime', 'both'].includes(input.timerFinish) ? input.timerFinish : 'fade',
    focusScene: text(input.focusScene, '', 100), breakScene: text(input.breakScene, '', 100),
  };
}

// Output and master gain/mute belong to the listener, not to the scene.
function deviceSettings(local) {
  return {
    volume: number(local?.volume, 0.45), spatialMode: local?.spatialMode === 'stereo' ? 'stereo' : 'hrtf',
    masterMuted: local?.masterMuted === true,
  };
}

export function loadState() {
  let local = {};
  try { local = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* Start with defaults. */ }
  const mix = cleanMix(local, { tracks: initialTracks() });
  const shared = readShare(location.hash);
  return {
    ...mix, ...(shared || {}), ...deviceSettings(local),
    savedPresets: cleanPresets(local.savedPresets),
    playing: false, resume: !!shared || Array.isArray(local.tracks),
    theme: local.theme === 'day' ? 'day' : 'dusk', zen: local.zen === true,
    zenIdle: number(local.zenIdle, 30, 0, 300),
    ...timerSettings(local),
  };
}

let lastSave;
export function persist(state) {
  try {
    const json = JSON.stringify({ ...state, ...cleanMix(state), ...deviceSettings(state), savedPresets: cleanPresets(state.savedPresets) });
    localStorage.setItem(KEY, json);
    lastSave = { state, json };
    return true;
  } catch { lastSave = null; return false; }
}

// A paused countdown belongs to this tab, not to the mix link or another listener.
export function saveSession(session, remaining) {
  try {
    if (session && remaining > 0) sessionStorage.setItem(`${KEY}:timer`, JSON.stringify({ ...session, remaining }));
    else sessionStorage.removeItem(`${KEY}:timer`);
  } catch { /* Playback is independent of storage access. */ }
}

export function loadSession() {
  try {
    if (location.hash.startsWith('#s=')) return null;
    const saved = JSON.parse(sessionStorage.getItem(`${KEY}:timer`));
    if (!saved || !['focus', 'break'].includes(saved.phase) || !Number.isFinite(saved.remaining) || saved.remaining <= 0) return null;
    return { ...timerSettings(saved), phase: saved.phase, remaining: Math.min(14400, saved.remaining) };
  } catch { return null; }
}

export function saveMix(state) {
  return cleanMix(state);
}

export function exportLibrary(state) {
  // Private backups keep IndexedDB references, never the audio bytes. Public links omit both.
  return { version: 3, field: cleanMix(state), savedPresets: cleanPresets(state.savedPresets) };
}

export function importLibrary(input) {
  const library = input?.version === 2 || input?.version === 3;
  const field = library ? input.field : input;
  if (!Array.isArray(field?.tracks)) throw new TypeError('Invalid sound field');
  if (library && !Array.isArray(input.savedPresets)) throw new TypeError('Invalid preset library');
  return { field: cleanMix(field), presets: cleanPresets(input.savedPresets) };
}

// A versioned compact tuple preserves slider precision without repeating keys or including local file names.
export function shareHash(state) {
  const round = (value) => Math.round(value * 1000);
  const mix = cleanMix(state, {}, false);
  const builtIn = mix.tracks;
  const packed = [mix.name, mix.sceneId, round(mix.warmth), round(mix.shelter), builtIn.findIndex((track) => track.uid === mix.soloUid),
    builtIn.map((track) => [ids.indexOf(track.soundId), ...['x', 'y', 'volume', 'tone', 'density', 'elevation'].map((key) => round(track[key])), MOODS.indexOf(track.mood),
      MOTIONS.indexOf(track.motion) | (track.drift ? 4 : 0) | (track.muted ? 8 : 0), track.carrier, track.beat, round(track.beatNoise)])];
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  return `#s=3.${btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

export function readShare(hash) {
  if (!hash.startsWith('#s=') || hash.length > 24000) return null;
  try {
    const value = decodeURIComponent(hash.slice(3));
    const version = value.startsWith('3.') ? 3 : value.startsWith('2.') ? 2 : 1;
    const binary = atob(version > 1 ? value.slice(2).replaceAll('-', '+').replaceAll('_', '/') : value);
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0))));
    if (version === 1) return Array.isArray(data?.tracks) ? cleanMix(data, {}, false) : null;
    if (!Array.isArray(data) || data.length !== (version === 2 ? 9 : 6)) return null;
    // V2 had master volume, output and mute in the header, and depth at row[3].
    const [name, sceneId, warmth, shelter, solo, rows] = version === 2 ? [data[0], data[1], data[3], data[4], data[6], data[8]] : data;
    if (!Array.isArray(rows) || rows.length > MAX_TRACKS || rows.some((row) => !Array.isArray(row) || row.length !== 12 || !Number.isInteger(row[0]) || !ids[row[0]])) return null;
    const tracks = rows.map((row) => {
      const [index, x, y, gain, tone, density, elevation, mood, flags, carrier, beat, noise] = version === 2 ? [...row.slice(0, 3), ...row.slice(4)] : row;
      return newTrack(ids[index], {
        x: x / 1000, y: y / 1000, volume: gain / 1000, tone: tone / 1000, density: density / 1000,
        elevation: elevation / 1000, mood: MOODS[mood], motion: MOTIONS[flags & 3], drift: !!(flags & 4), muted: !!(flags & 8), carrier, beat,
        beatNoise: typeof noise === 'number' ? noise / 1000 : undefined,
      });
    });
    return cleanMix({ name, sceneId, tracks, warmth: warmth / 1000, shelter: shelter / 1000, soloUid: tracks[solo]?.uid }, {}, false);
  } catch { return null; }
}

function database() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// All tabs register before loading their roots. Registration briefly shares the gate;
// a sweep takes it exclusively so a new tab cannot load an older field mid-sweep.
const GC_GATE = `${DB_NAME}:gc`;
const TAB_LOCK = `${DB_NAME}:open-tab`;
let registration, sweep, activeImports = 0;

export function registerAudioTab() {
  return registration ??= (async () => {
    const locks = globalThis.navigator?.locks;
    if (!locks?.request || !locks.query) return false;
    return locks.request(GC_GATE, { mode: 'shared' }, () => new Promise((ready) => {
      locks.request(TAB_LOCK, { mode: 'shared' }, () => {
        ready(true);
        // Held until document teardown, including while hidden. No heartbeats to expire.
        return new Promise(() => {});
      }).catch(() => ready(false));
    }));
  })().catch(() => false);
}

// Cover the whole operation, until the new key is installed in memory or abandoned.
export async function withAudioImport(operation) {
  activeImports++;
  try { if (sweep) await sweep; return await operation(); }
  finally { activeImports--; }
}

function audioRoots(state) {
  const keys = new Set();
  for (const mix of [state, ...state.savedPresets]) {
    for (const track of mix.tracks) if (track.custom) keys.add(track.audioKey);
  }
  return keys;
}

// Best effort: call only after persist(state) succeeds. No locks, multiple tabs,
// an in-flight import/relink or a changed durable snapshot => delete nothing.
export function collectOrphanAudio(state) {
  if (!registration || !lastSave || lastSave.state !== state || activeImports) return Promise.resolve(0);
  if (sweep) return sweep;
  sweep = (async () => {
    if (!await registration) return 0;
    const locks = navigator.locks;
    return locks.request(GC_GATE, { ifAvailable: true }, async (lock) => {
      if (!lock || activeImports || (await locks.query()).held.filter(({ name }) => name === TAB_LOCK).length !== 1) return 0;
      if (lastSave?.state !== state || localStorage.getItem(KEY) !== lastSave.json) return 0;
      const db = await database();
      try {
        return await new Promise((resolve, reject) => {
          const tx = db.transaction(STORE, 'readwrite');
          const store = tx.objectStore(STORE);
          const request = store.getAllKeys(); // Never materialize the audio blobs.
          let deleted = 0;
          request.onsuccess = () => {
            try {
              const saved = lastSave; // A coalesced request may have successfully saved again.
              if (activeImports || !saved || saved.state !== state || localStorage.getItem(KEY) !== saved.json) return;
              const persistedKeys = audioRoots(JSON.parse(saved.json));
              const liveKeys = audioRoots(state);
              for (const key of request.result) {
                if (persistedKeys.has(key) || liveKeys.has(key)) continue;
                store.delete(key);
                deleted++;
              }
            } catch { tx.abort(); }
          };
          tx.oncomplete = () => resolve(deleted);
          tx.onabort = () => reject(tx.error);
        });
      } finally { db.close(); }
    });
  })().catch(() => 0).finally(() => { sweep = null; });
  return sweep;
}

export async function storeAudio(key, blob) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export async function loadAudio(key) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(key);
    request.onsuccess = async () => {
      db.close();
      try { resolve(request.result instanceof Blob ? await request.result.arrayBuffer() : request.result); }
      catch (error) { reject(error); }
    };
    request.onerror = () => { db.close(); reject(request.error); };
  });
}
