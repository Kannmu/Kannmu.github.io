// Audio-rate control bus shared by the graph and its positioning worklet.
// Each emitter gets [Cartesian X, Cartesian Z, speaker pan]; height is shared.
export const CV = Object.freeze({ bedL: 0, bedR: 3, eventL: 6, eventR: 9, height: 12, level: 13, air: 14, rear: 15, wet: 16, rate: 17, focus: 18, count: 19 });

// The field's painted edge is one radius, independent of elevation or screen size.
export const radialLevel = (r) => 10 ** (-14 * Math.min(1, Math.max(0, r)) ** 1.15 / 20);
export const radialAir = (r) => -2400 * Math.min(1, Math.max(0, r)) ** 1.25; // lowpass cents

const POINT_SOUNDS = new Set(['distant-thunder', 'deep-bubbles', 'forest-birds', 'frogs', 'snow', 'campfire', 'fireplace']);
export const wideBed = (def) => def.custom || def.kind === 'noise' && !POINT_SOUNDS.has(def.id) && ['color', 'water', 'nature'].includes(def.category) || def.id === 'cyber-rain';
