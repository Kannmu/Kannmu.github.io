import * as vendored from './vendor/suncalc.js';

// The unchanged upstream UMD build exports to CommonJS in Node and window in browsers.
const SunCalc = vendored.default ?? globalThis.SunCalc;

export const ZONE = 'Asia/Shanghai';
export const OFFSET = '+08:00';
export const OFFSET_MINUTES = 8 * 60;
export const MIN_DATE = '1992-01-01'; // The first full year after China's last DST season.
export const MAX_DATE = '2099-12-31';
export const DAY_MINUTES = 24 * 60;
const GOLD_BLUE_BOUNDARY = -4;
export const ALTITUDE = Object.freeze({ sunrise_sunset: -0.833, golden_min: GOLD_BLUE_BOUNDARY, golden_max: 6, blue_min: -6, blue_max: GOLD_BLUE_BOUNDARY });
const MINUTE_MS = 60_000;
const DAY_MS = DAY_MINUTES * MINUTE_MS;
const DEGREES = 180 / Math.PI;
const DIRECTIONS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export function isCivilDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < MIN_DATE || value > MAX_DATE) return false;
  const midnight = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(+midnight) && midnight.toISOString().slice(0, 10) === value;
}

export function chinaToday(now = Date.now()) {
  return new Date(+now + OFFSET_MINUTES * MINUTE_MS).toISOString().slice(0, 10);
}

export function civilStart(date) {
  if (!isCivilDate(date)) throw new RangeError(`Unsupported ${ZONE} date: ${date}`);
  return Date.parse(`${date}T00:00:00${OFFSET}`);
}

export function minuteClock(minute) {
  const hour = String(Math.floor(minute / 60)).padStart(2, '0');
  return `${hour}:${String(minute % 60).padStart(2, '0')}`;
}

export function clockMinute(clock) {
  const [hours, minutes] = clock.split(':').map(Number);
  return 60 * hours + minutes;
}

export function trueAzimuth(radians) {
  return ((radians * DEGREES + 180) % 360 + 360) % 360;
}

export function compassPoint(degrees) {
  return DIRECTIONS[Math.round(degrees / 22.5) % DIRECTIONS.length];
}

function position(instant, city) {
  const sun = SunCalc.getPosition(new Date(instant), city.latitude, city.longitude);
  return { altitude_deg: sun.altitude * DEGREES, azimuth_deg: trueAzimuth(sun.azimuth) };
}

export function positionAtMinute(city, date, minute) {
  return position(civilStart(date) + minute * MINUTE_MS, city);
}

// Find a threshold crossing in one half of the Beijing-time civil day. SunCalc
// supplies all of the solar geometry; bisection just locates the given altitude.
function crossing(altitudeAt, lower, upper, target, direction) {
  if (direction * (altitudeAt(lower) - target) > 0 || direction * (altitudeAt(upper) - target) < 0) {
    throw new RangeError(`Cannot bracket solar altitude ${target} degrees in this civil day`);
  }
  while (upper - lower > 500) {
    const middle = Math.floor((lower + upper) / 2);
    if (direction * (altitudeAt(middle) - target) < 0) lower = middle;
    else upper = middle;
  }
  return Math.round((lower + upper) / 2);
}

export function photoDay(city, date) {
  const start = civilStart(date);
  const end = start + DAY_MS;
  const noon = +SunCalc.getTimes(new Date(start + DAY_MS / 2), city.latitude, city.longitude).solarNoon;
  const altitudeAt = (instant) => position(instant, city).altitude_deg;
  const time = (instant) => minuteClock(Math.round((instant - start) / MINUTE_MS));
  const morning = (target) => crossing(altitudeAt, start, noon, target, 1);
  const evening = (target) => crossing(altitudeAt, noon, end, target, -1);

  const sunrise = morning(ALTITUDE.sunrise_sunset);
  const sunset = evening(ALTITUDE.sunrise_sunset);
  const morningGoldStart = time(morning(ALTITUDE.golden_min));
  const eveningGoldEnd = time(evening(ALTITUDE.golden_min));
  const event = (instant) => {
    const azimuth = Math.round(position(instant, city).azimuth_deg * 10) / 10 % 360;
    return { time: time(instant), azimuth_deg: azimuth, compass: compassPoint(azimuth) };
  };

  return {
    sunrise: event(sunrise),
    sunset: event(sunset),
    golden: { morning: [morningGoldStart, time(morning(ALTITUDE.golden_max))], evening: [time(evening(ALTITUDE.golden_max)), eveningGoldEnd] },
    blue: { morning: [time(morning(ALTITUDE.blue_min)), morningGoldStart], evening: [eveningGoldEnd, time(evening(ALTITUDE.blue_min))] },
    daylight_minutes: Math.round((sunset - sunrise) / MINUTE_MS),
  };
}
