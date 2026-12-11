import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cities } from '../../../public/tools/china-photo-light/cities.mjs';
import { ALTITUDE, chinaToday, isCivilDate, MAX_DATE, MIN_DATE, OFFSET, OFFSET_MINUTES, photoDay, ZONE } from '../../../public/tools/china-photo-light/light.mjs';

const snapshotFile = new URL('../../../src/data/site/china_photo_light.json', import.meta.url);
const vendorDir = new URL('../../../public/tools/china-photo-light/vendor/', import.meta.url);
const MAX_SNAPSHOT_BYTES = 300_000;
const SUN_CALC_COMMIT = '6bc2757074c1e5eaa2389aa2ab36806f04c6d2a0';
const SHA256 = {
  'suncalc.js': '5bfe4127cb91b7436295135d491e2d8abeccacbc8c4d450fb30771183b1e24d2',
  'LICENSE.txt': '9010b843aad8e450890fc18dae2dfec00e68c10da775515801c42878afbb0da1',
};
const sources = [
  { name: 'SunCalc 1.9.0', url: `https://github.com/mourner/suncalc/tree/${SUN_CALC_COMMIT}`, license: 'BSD-2-Clause',
    license_url: `https://github.com/mourner/suncalc/blob/${SUN_CALC_COMMIT}/LICENSE` },
  { name: 'GeoNames city points (cities5000)', url: 'https://www.geonames.org/export/', license: 'CC BY 4.0',
    license_url: 'https://creativecommons.org/licenses/by/4.0/' },
  { name: 'NOAA Solar Calculation Details', url: 'https://gml.noaa.gov/grad/solcalc/calcdetails.html' },
  { name: 'PhotoPills: Golden Hour and Blue Hour', url: 'https://www.photopills.com/articles/mastering-golden-hour-blue-hour-magic-hours-and-twilights' },
  { name: 'IANA Time Zone Database', url: 'https://www.iana.org/time-zones' },
];

export function monthStart(now) {
  return `${chinaToday(now).slice(0, 7)}-01`;
}

export function buildSnapshot(asOf) {
  if (!isCivilDate(asOf) || !asOf.endsWith('-01')) {
    throw new RangeError(`--as-of must be a month start from ${MIN_DATE} through ${MAX_DATE}`);
  }
  const [year, month] = asOf.split('-').map(Number);
  const dates = Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(year, month - 1 + i, 1)).toISOString().slice(0, 10)).filter(isCivilDate);

  return {
    schema_version: 1,
    id: 'china-photo-light',
    as_of: asOf,
    sources,
    coverage_start: dates[0],
    coverage_end: dates.at(-1),
    timezone: ZONE,
    utc_offset: OFFSET,
    utc_offset_minutes: OFFSET_MINUTES,
    sampling: { cadence: 'monthly', selection: 'First civil day of each of up to 12 months starting at as_of', keys: ['date', 'city_id'] },
    calculation: {
      engine: 'SunCalc', version: '1.9.0', commit: SUN_CALC_COMMIT,
      civil_date_range: [MIN_DATE, MAX_DATE],
      coordinates: 'GeoNames WGS84 populated-place points, latitude north and longitude east, both in decimal degrees',
      horizon: 'Level unobstructed horizon, 0 m observer height above the horizon',
      altitude: 'Geometric solar center, degrees relative to the horizon',
      altitude_thresholds_deg: ALTITUDE,
      sunrise_sunset: 'The -0.833 degree geometric center threshold represents the upper limb at the horizon with standard refraction',
      threshold_search: 'Bisect SunCalc.getPosition altitude on either side of solar noon (SunCalc.getTimes), to a bracket of at most 0.5 seconds',
      time: 'HH:MM (24-hour Asia/Shanghai civil clock) rounded to the nearest minute; windows are [start, end]',
      azimuth: 'Clockwise from true north, degrees in [0, 360), rounded to one decimal; compass is the nearest of 16 sectors',
      daylight: 'Minutes between the unrounded sunrise and sunset, rounded to the nearest minute',
    },
    cities,
    dates,
    days: Object.fromEntries(dates.map((date) => [date, Object.fromEntries(cities.map((city) => [city.id, photoDay(city, date)]))])),
  };
}

function normalizeLF(text) {
  return text.replace(/\r\n/g, '\n');
}

export function serializeSnapshot(snapshot) {
  const json = `${JSON.stringify(snapshot, null, 2)}\n`;
  if (Buffer.byteLength(json) > MAX_SNAPSHOT_BYTES) throw new RangeError(`Snapshot exceeds ${MAX_SNAPSHOT_BYTES} bytes`);
  return json;
}

async function verifyVendor() {
  for (const [name, expected] of Object.entries(SHA256)) {
    const text = await readFile(new URL(name, vendorDir), 'utf8');
    const actual = createHash('sha256').update(normalizeLF(text)).digest('hex');
    if (actual !== expected) throw new Error(`SunCalc 1.9.0 ${name} does not match the pinned SHA-256`);
  }
}

async function run(args) {
  let check = false;
  let asOf;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--check' && !check) check = true;
    else if (args[i] === '--as-of' && asOf === undefined && args[i + 1]) asOf = args[++i];
    else throw new Error('Usage: node scripts/tools/china-photo-light/refresh.mjs [--check] [--as-of YYYY-MM-01]');
  }
  await verifyVendor();
  const current = await readFile(snapshotFile, 'utf8').then(normalizeLF).catch((error) => {
    if (!check && error.code === 'ENOENT') return '';
    throw error;
  });
  // CI verifies the committed month, so day-to-day passage does not make --check fail.
  if (check) asOf ??= JSON.parse(current).as_of;
  const snapshot = buildSnapshot(asOf ?? monthStart());
  const next = serializeSnapshot(snapshot);
  const summary = `${snapshot.id} ${snapshot.as_of}: ${snapshot.dates.length} dates × ${cities.length} cities; ${Buffer.byteLength(next)} bytes`;
  if (current === next) {
    console.log(`${check ? 'Verified' : 'Unchanged'} ${summary}`);
  } else if (check) {
    throw new Error(`Snapshot differs from deterministic output for ${snapshot.as_of}; run refresh.mjs --as-of ${snapshot.as_of}`);
  } else {
    await writeFile(snapshotFile, next);
    console.log(`Wrote ${summary}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
