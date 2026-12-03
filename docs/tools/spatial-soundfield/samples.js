// Locally licensed excerpts (see credits.html). Only selected recordings are fetched.
const sample = (file) => new URL(`./samples/${file}`, import.meta.url).href;
export const SAMPLE_CREDITS_URL = sample('credits.html');

export const LOOP_SAMPLES = Object.freeze({
  'study-room': sample('room-tone.opus'),
  'drizzle': sample('loop-drizzle.opus'),
  'window-rain': sample('loop-window-rain.opus'),
  'forest-rain': sample('loop-forest-rain.opus'),
  'downpour': sample('loop-downpour.opus'),
  'tin-rain': sample('loop-tin-rain.opus'),
  'ocean': sample('loop-ocean.opus'),
  'creek': sample('loop-creek.opus'),
  'breeze': sample('loop-breeze.opus'),
  'bamboo-wind': sample('loop-bamboo-wind.opus'),
  'fireplace': sample('loop-fireplace.opus'),
  'crickets': sample('loop-crickets.opus'),
  'frogs': sample('loop-frogs.opus'),
  'writing': sample('loop-writing.opus'),
  'keyboard': sample('loop-keyboard.opus'),
  'vinyl': sample('loop-vinyl.opus'),
  'clock': sample('loop-clock.opus'),
  'snow': sample('loop-snow.opus'),
  // Keep saved track IDs working while bypassing cached copies of the old recording.
  'cafe': sample('loop-cafe.opus?v=3'),
  'cafe-conversation': sample('loop-cafe-conversation.opus?v=2'),
  'aircraft': sample('loop-aircraft.opus'),
  'night-train': sample('loop-night-train.opus'),
  'high-speed': sample('loop-high-speed.opus'),
  'tram': sample('loop-tram.opus'),
  'metro': sample('loop-metro.opus'),
  'traffic': sample('loop-traffic.opus'),
  'purr': sample('loop-purr.opus'),
  'forest-birds': sample('loop-forest-birds.opus'),
  'fan': sample('loop-fan.opus'),
  'campfire': sample('loop-campfire.opus'),
});

export const EVENT_SAMPLES = Object.freeze({
  'wave': sample('event-wave.opus'),
  'bubble': sample('event-bubble.opus'),
  'gust': sample('event-gust.opus'),
  'crackle': sample('event-crackle.opus'),
  'page': sample('event-page.opus'),
  'cup': sample('event-cup.opus'),
  'passby': sample('event-passby.opus'),
  'bird': sample('event-bird.opus'),
  'thunder': sample('event-thunder.opus'),
  'drop': sample('event-drop.opus'),
  'steam': sample('event-steam.opus'),
  'horn': sample('event-horn.opus'),
});
