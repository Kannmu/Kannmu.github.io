// Spatial buses carry mono signals to shared, fixed HRTF directions.
export const BEARINGS = 8;
export const HEIGHTS = [-.52, 0, .52];
export const BUS_CHANNELS = BEARINGS * HEIGHTS.length;
export const TAU = 2 * Math.PI;
export const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const radialLevel = (r) => 10 ** (-14 * clamp(r, 0, 1) ** 1.15 / 20);
export const radialAir = (r) => -2400 * clamp(r, 0, 1) ** 1.25;

// Wall coordinates are in metres relative to the listener. Each surface is
// [Cartesian axis, plane coordinate, reflection coefficient, low-pass Hz].
export const ROOMS = Object.freeze({
  outdoor: { walls: [[1, -1.32, .20, 4300], [0, -11, .13, 2900], [0, 15, .12, 3400], [2, -19, .12, 2600]],
    delays: [23, 31, 37, 43, 53, 61, 71, 83], decay: .43, damp: 2100, wet: .17 },
  cabin: { walls: [[0, -2.7, .50, 3900], [0, 3.1, .52, 4800], [2, -3.4, .45, 3200], [2, 4.1, .48, 3900], [1, -1.32, .44, 5000], [1, 1.5, .47, 4300]],
    delays: [17, 23, 31, 37, 43, 47, 59, 67], decay: .95, damp: 3300, wet: .58 },
  studio: { walls: [[0, -4.1, .37, 7200], [0, 4.8, .39, 6100], [2, -5.3, .32, 4900], [2, 6.1, .37, 5800], [1, -1.38, .36, 6300], [1, 2.45, .35, 5600]],
    delays: [19, 29, 37, 43, 53, 67, 73, 89], decay: .69, damp: 6200, wet: .46 },
  hall: { walls: [[0, -8.6, .63, 5600], [0, 10.1, .63, 5900], [2, -12, .58, 5100], [2, 16, .60, 4700], [1, -1.4, .46, 6200], [1, 7.7, .56, 4100]],
    delays: [31, 43, 53, 61, 73, 89, 101, 113], decay: 2.65, damp: 5100, wet: .84 },
});
export const roomFor = (id) => Object.hasOwn(ROOMS, id) ? ROOMS[id] : ROOMS.outdoor;

const POINT_SOUNDS = new Set(['distant-thunder', 'deep-bubbles', 'forest-birds', 'frogs', 'snow', 'campfire', 'fireplace']);
export const wideBed = (def) => def.custom || def.kind === 'noise' && !POINT_SOUNDS.has(def.id) && ['color', 'water', 'nature'].includes(def.category) || def.id === 'cyber-rain';

export const environmentFamily = (def) => /thunder|rain|drizzle|downpour/.test(def.id) ? 'rain' : /wind|breeze|chime/.test(def.id) ? 'wind' : '';

// Envelope is silent until an actual event, then rises and falls smoothly.
export function responseEnvelope(time, events, rise, fall) {
  let energy = 0;
  for (const { at, strength } of events) {
    const age = time - at;
    if (age <= 0 || age >= rise + fall) continue;
    const t = age < rise ? age / rise : 1 - (age - rise) / fall;
    energy = Math.max(energy, strength * t * t * (3 - 2 * t));
  }
  return energy;
}
