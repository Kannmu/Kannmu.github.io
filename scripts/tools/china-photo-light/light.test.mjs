import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cities, citiesById } from '../../../public/tools/china-photo-light/cities.mjs';
import { ALTITUDE, chinaToday, civilStart, clockMinute, compassPoint, isCivilDate, photoDay, positionAtMinute, trueAzimuth } from '../../../public/tools/china-photo-light/light.mjs';
import { buildSnapshot, monthStart, serializeSnapshot } from './refresh.mjs';

test('China civil date changes at 16:00Z, including the first day of a month', () => {
  const before = new Date('2026-11-30T15:59:59.999Z');
  const after = new Date(+before + 1);
  assert.equal(chinaToday(before), '2026-11-30');
  assert.equal(chinaToday(after), '2026-12-01');
  assert.equal(monthStart(before), '2026-11-01');
  assert.equal(monthStart(after), '2026-12-01');
  assert.equal(new Date(civilStart('2026-12-01')).toISOString(), '2026-11-30T16:00:00.000Z');
  assert.equal(isCivilDate('1992-01-01'), true);
  assert.equal(isCivilDate('2099-12-31'), true);
  assert.equal(isCivilDate('2028-02-29'), true);
  for (const bad of ['1991-12-31', '2100-01-01', '2026-02-29', '2026-04-31', '2026-2-01', '2026-00-01', null]) {
    assert.equal(isCivilDate(bad), false);
    assert.throws(() => civilStart(bad), RangeError);
  }
});

test('the same civil date and events are obtained on hosts across the date line', () => {
  const lib = new URL('../../../public/tools/china-photo-light/light.mjs', import.meta.url).href;
  const catalog = new URL('../../../public/tools/china-photo-light/cities.mjs', import.meta.url).href;
  const script = `
    import { chinaToday, photoDay } from ${JSON.stringify(lib)};
    import { citiesById } from ${JSON.stringify(catalog)};
    const date = chinaToday(Date.parse('2026-11-30T16:01Z'));
    console.log(JSON.stringify({ date, day: photoDay(citiesById.get('beijing'), date) }));
  `;
  for (const TZ of ['Asia/Shanghai', 'America/Los_Angeles', 'Pacific/Kiritimati']) {
    const output = execFileSync(process.execPath, ['--input-type=module', '-e', script], { env: { ...process.env, TZ }, encoding: 'utf8' });
    assert.deepEqual(JSON.parse(output), { date: '2026-12-01', day: photoDay(citiesById.get('beijing'), '2026-12-01') }, TZ);
  }
});

test('true-north convention agrees with known bearings and wraps north', () => {
  assert.equal(trueAzimuth(Math.PI), 0);
  assert.equal(trueAzimuth(-Math.PI / 2), 90);
  assert.equal(trueAzimuth(0), 180);
  assert.equal(trueAzimuth(Math.PI / 2), 270);
  assert.equal(compassPoint(348), 'NNW');
  assert.equal(compassPoint(355), 'N');
  assert.equal(compassPoint(241.9), 'WSW');
});

test('winter Beijing and summer Urumqi match independent rise, set and civil twilight references', () => {
  // https://www.timeanddate.com/sun/china/beijing?month=12&year=2026 (Dec 1)
  // https://www.timeanddate.com/sun/china/urumqi?month=6&year=2027 (Jun 21)
  const references = [
    { city: 'beijing', date: '2026-12-01', dawn: '06:46', sunrise: ['07:16', 118], sunset: ['16:50', 242], dusk: '17:19' },
    { city: 'urumqi', date: '2027-06-21', dawn: '05:51', sunrise: ['06:27', 56], sunset: ['21:55', 304], dusk: '22:31' },
  ];
  const nearTime = (actual, expected) => {
    assert.ok(Math.abs(clockMinute(actual) - clockMinute(expected)) <= 2, `${actual} vs. ${expected}`);
  };
  for (const reference of references) {
    const city = citiesById.get(reference.city);
    const day = photoDay(city, reference.date);
    for (const key of ['sunrise', 'sunset']) {
      nearTime(day[key].time, reference[key][0]);
      assert.ok(Math.abs(day[key].azimuth_deg - reference[key][1]) <= 1);
    }
    nearTime(day.blue.morning[0], reference.dawn);
    nearTime(day.blue.evening[1], reference.dusk);
    const thresholds = [
      [day.sunrise.time, ALTITUDE.sunrise_sunset], [day.sunset.time, ALTITUDE.sunrise_sunset],
      [day.golden.morning[0], ALTITUDE.golden_min], [day.golden.morning[1], ALTITUDE.golden_max],
      [day.golden.evening[0], ALTITUDE.golden_max], [day.golden.evening[1], ALTITUDE.golden_min],
      [day.blue.morning[0], ALTITUDE.blue_min], [day.blue.evening[1], ALTITUDE.blue_min],
    ];
    for (const [clock, target] of thresholds) {
      const position = positionAtMinute(city, reference.date, clockMinute(clock));
      assert.ok(Math.abs(position.altitude_deg - target) < 0.15, `${city.id} ${clock}: ${position.altitude_deg} vs. ${target}`);
    }
  }
});

test('the committed seed exactly reproduces the dated coverage and every city row', () => {
  const raw = readFileSync(new URL('../../../src/data/site/china_photo_light.json', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const snapshot = JSON.parse(raw);
  assert.equal(raw, serializeSnapshot(buildSnapshot(snapshot.as_of)));
  assert.ok(Buffer.byteLength(raw) < 300_000);
  assert.equal(snapshot.schema_version, 1);
  assert.equal(snapshot.timezone, 'Asia/Shanghai');
  assert.equal(snapshot.utc_offset_minutes, 480);
  assert.equal(snapshot.coverage_start, snapshot.dates[0]);
  assert.equal(snapshot.coverage_end, snapshot.dates.at(-1));
  assert.equal(snapshot.dates.length, 12);
  assert.throws(() => buildSnapshot('2026-11-02'), RangeError);
  assert.equal(new Set(cities.map(({ id }) => id)).size, cities.length);
  for (const city of cities) assert.equal(city.point_source, `https://www.geonames.org/${city.geonames_id}/`);
  for (const date of snapshot.dates) {
    assert.ok(date.endsWith('-01'));
    assert.equal(Object.keys(snapshot.days[date]).length, cities.length);
    for (const city of cities) {
      const day = snapshot.days[date][city.id];
      const events = [day.blue.morning[0], day.blue.morning[1], day.sunrise.time, day.golden.morning[1],
        day.golden.evening[0], day.sunset.time, day.blue.evening[0], day.blue.evening[1]];
      assert.deepEqual(events, [...events].sort());
      assert.equal(day.blue.morning[1], day.golden.morning[0]);
      assert.equal(day.blue.evening[0], day.golden.evening[1]);
      assert.ok(day.sunrise.azimuth_deg > 0 && day.sunrise.azimuth_deg < 180);
      assert.ok(day.sunset.azimuth_deg > 180 && day.sunset.azimuth_deg < 360);
      assert.ok(Math.abs(day.daylight_minutes - (clockMinute(day.sunset.time) - clockMinute(day.sunrise.time))) <= 1);
    }
  }
});
