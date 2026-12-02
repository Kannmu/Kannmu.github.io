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
  return {
    uid: uid(), soundId, x: 0, y: 0, z: 0, volume: 0.22, tone: 0.65, drift: true,
    motion: 'still', density: 0.35, elevation: 0, muted: false, mood: 'calm',
    carrier: definition?.pitch ?? 220, beat: definition?.beat ?? 10, ...overrides,
  };
}

function cleanTracks(value, allowLocal = true) {
  if (!Array.isArray(value)) return null;
  const used = new Set();
  return value.slice(0, MAX_TRACKS).flatMap((track) => {
    if (!track || typeof track !== 'object') return [];
    const custom = allowLocal && track.custom === true && typeof track.audioKey === 'string' && !!track.audioKey && track.audioKey.length <= 512;
    if (!custom && !SOUND_BY_ID.has(track.soundId)) return [];
    const defaults = newTrack(track.soundId);
    const trackUid = typeof track.uid === 'string' && /^[a-z0-9-]{1,70}$/i.test(track.uid) && !used.has(track.uid) ? track.uid : defaults.uid;
    used.add(trackUid);
    const localName = text(track.en, 'Local audio', 120);
    const names = custom ? { custom, audioKey: track.audioKey, en: localName, zh: text(track.zh, localName, 120) } : {};
    return [{
      ...defaults, ...names, uid: trackUid, soundId: custom ? `local-${track.audioKey}` : defaults.soundId,
      ...position(number(track.x, 0, -1, 1), number(track.y, 0, -1, 1)), z: number(track.z, 0, -1, 1),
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
    volume: number(input?.volume, fallback.volume ?? 0.45), warmth: number(input?.warmth, fallback.warmth ?? 0.25),
    shelter: number(input?.shelter, fallback.shelter ?? 0.10),
    spatialMode: ['hrtf', 'stereo'].includes(input?.spatialMode) ? input.spatialMode : (fallback.spatialMode ?? 'hrtf'),
    masterMuted: input?.masterMuted === true,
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

export function loadState() {
  let local = {};
  try { local = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* Start with defaults. */ }
  const mix = cleanMix(local, { tracks: initialTracks() });
  const shared = readShare(location.hash);
  return {
    ...mix, ...(shared || {}),
    savedPresets: cleanPresets(local.savedPresets),
    playing: false, resume: !!shared || Array.isArray(local.tracks),
    theme: local.theme === 'day' ? 'day' : 'dusk', zen: local.zen === true,
    zenIdle: number(local.zenIdle, 30, 0, 300),
    ...timerSettings(local),
  };
}

export function persist(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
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
  return { version: 2, field: cleanMix(state), savedPresets: cleanPresets(state.savedPresets) };
}

export function importLibrary(input) {
  const field = input?.version === 2 ? input.field : input;
  if (!Array.isArray(field?.tracks)) throw new TypeError('Invalid sound field');
  if (input.version === 2 && !Array.isArray(input.savedPresets)) throw new TypeError('Invalid preset library');
  return { field: cleanMix(field), presets: cleanPresets(input.savedPresets) };
}

// A versioned compact tuple preserves slider precision without repeating keys or including local file names.
export function shareHash(state) {
  const round = (value) => Math.round(value * 1000);
  const builtIn = state.tracks.filter((track) => !track.custom);
  const packed = [state.name, state.sceneId, round(state.volume), round(state.warmth), round(state.shelter),
    state.spatialMode === 'stereo' ? 1 : 0, builtIn.findIndex((track) => track.uid === state.soloUid), +state.masterMuted,
    builtIn.map((track) => [ids.indexOf(track.soundId), ...['x', 'y', 'z', 'volume', 'tone', 'density', 'elevation'].map((key) => round(track[key])), MOODS.indexOf(track.mood),
      MOTIONS.indexOf(track.motion) | (track.drift ? 4 : 0) | (track.muted ? 8 : 0), track.carrier, track.beat])];
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  return `#s=2.${btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

export function readShare(hash) {
  if (!hash.startsWith('#s=') || hash.length > 24000) return null;
  try {
    const value = decodeURIComponent(hash.slice(3));
    const compact = value.startsWith('2.');
    const binary = atob(compact ? value.slice(2).replaceAll('-', '+').replaceAll('_', '/') : value);
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0))));
    if (!compact) return Array.isArray(data?.tracks) ? cleanMix(data, {}, false) : null;
    const [name, sceneId, volume, warmth, shelter, stereo, solo, masterMuted, rows] = data;
    if (!Array.isArray(rows) || rows.length > MAX_TRACKS || rows.some((row) => !Array.isArray(row) || row.length !== 12 || !Number.isInteger(row[0]) || !ids[row[0]])) return null;
    const tracks = rows.map(([index, x, y, z, gain, tone, density, elevation, mood, flags, carrier, beat]) => newTrack(ids[index], {
      x: x / 1000, y: y / 1000, z: z / 1000, volume: gain / 1000, tone: tone / 1000, density: density / 1000,
      elevation: elevation / 1000, mood: MOODS[mood], motion: MOTIONS[flags & 3], drift: !!(flags & 4), muted: !!(flags & 8), carrier, beat,
    }));
    return cleanMix({ name, sceneId, tracks, volume: volume / 1000, warmth: warmth / 1000, shelter: shelter / 1000,
      spatialMode: stereo ? 'stereo' : 'hrtf', soloUid: tracks[solo]?.uid, masterMuted: masterMuted === 1 }, {}, false);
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
