import assert from 'node:assert/strict';
import test from 'node:test';
import { planLink, positionLabel, readPlan, timeline } from '../../../public/tools/china-photo-light/app.mjs';
import { citiesById } from '../../../public/tools/china-photo-light/cities.mjs';
import { photoDay } from '../../../public/tools/china-photo-light/light.mjs';

const url = 'https://site.test/tools/china-photo-light/';

test('city and dates beyond the snapshot survive language changes and sharing', () => {
  const plan = { city: 'lijiang', date: '2032-02-29' };
  for (const path of ['', 'zh/']) {
    const link = planLink(`${url}${path}?city=old&date=old&view=full#target`, plan);
    assert.equal(link, `${url}${path}?city=lijiang&date=2032-02-29&view=full#target`);
    assert.deepEqual(readPlan(link, '2026-11-01'), plan);
  }
});

test('invalid query values fall back independently without breaking valid selections', () => {
  const today = '2026-12-01';
  assert.deepEqual(readPlan(url, today), { city: 'beijing', date: today });
  assert.deepEqual(readPlan(`${url}?city=bogus&date=2026-11-01`, today), { city: 'beijing', date: '2026-11-01' });
  assert.deepEqual(readPlan(`${url}?city=shanghai&date=2026-02-29`, today), { city: 'shanghai', date: today });
  assert.deepEqual(readPlan(`${url}?city=urumqi&date=1990-07-01`, today), { city: 'urumqi', date: today });
});

test('timeline maps daylight and both pairs of photography windows without shifting the civil time', () => {
  const day = photoDay(citiesById.get('urumqi'), '2027-06-21');
  assert.deepEqual(timeline(day), {
    day: ['06:28', '21:55'], 'am-gold': ['06:06', '07:12'], 'pm-gold': ['21:11', '22:17'],
    'am-blue': ['05:51', '06:06'], 'pm-blue': ['22:17', '22:32'],
  });
});

test('slider readout shows civil time, signed altitude and localized true direction', () => {
  assert.equal(positionLabel({ azimuth_deg: 241.93, altitude_deg: -0.84 }, 1011, { WSW: '西偏西南' }), '16:51 · −0.8° · 241.9° 西偏西南');
  assert.equal(positionLabel({ azimuth_deg: 359.98, altitude_deg: 5.6 }, 720, { N: 'N' }), '12:00 · +5.6° · 0° N');
});
