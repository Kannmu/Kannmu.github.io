import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { classify, dayNumber, findPlans, isoDate, makeCalendar, shanghaiToday, sharedPlan } from '../../../public/tools/china-holiday-planner/core.mjs';

const snapshot = JSON.parse(readFileSync(new URL('../../../src/data/site/china_holiday_planner.json', import.meta.url)));
const calendar = makeCalendar(snapshot.years);
const match = (plans, name) => plans.find((plan) => plan.name_en === name);

test('civil date arithmetic and China midnight do not depend on the host timezone', () => {
  assert.equal(dayNumber('2027-01-01') - dayNumber('2026-12-31'), 1);
  assert.equal(isoDate(dayNumber('2028-02-29')), '2028-02-29');
  assert.ok(Number.isNaN(dayNumber('2027-02-29')));
  assert.ok(Number.isNaN(dayNumber('2027-2-01')));
  assert.equal(shanghaiToday(new Date('2026-12-31T15:59:59Z')), '2026-12-31');
  assert.equal(shanghaiToday(new Date('2026-12-31T16:00:00Z')), '2027-01-01');
});

test('official makeup overrides the weekend; it either stops the plan or consumes leave', () => {
  assert.equal(classify(calendar, dayNumber('2027-02-14')), 'makeup');
  assert.equal(classify(calendar, dayNumber('2027-02-13')), 'holiday');
  assert.equal(classify(calendar, dayNumber('2027-02-20')), 'weekend');
  assert.equal(classify(calendar, dayNumber('2027-02-15')), 'work');
  const spring = match(findPlans(calendar, 2027, 0), 'Spring Festival');
  assert.equal(spring.total_days, 9);
  assert.equal(spring.end, '2027-02-13');
  assert.deepEqual(spring.nearby_make_up_dates, ['2027-01-31', '2027-02-14']);
  const autumn = match(findPlans(calendar, 2027, 3), 'National Day');
  assert.equal(autumn.total_days, 11);
  assert.deepEqual(autumn.leave_dates, ['2027-09-30', '2027-10-08', '2027-10-09']);
  assert.deepEqual(autumn.make_up_leave_dates, ['2027-10-09']);
  assert.deepEqual(autumn.nearby_make_up_dates, ['2027-09-26']);
  assert.equal(autumn.days.find((day) => day.date === '2027-10-09').kind, 'makeup_leave');
  assert.equal(sharedPlan(calendar, 2027, 2, autumn.start, autumn.end), null);
  assert.deepEqual(sharedPlan(calendar, 2027, 3, autumn.start, autumn.end), autumn);
});

test('2027 Lunar New Year ranks first; single-day holidays respect the maximum budget', () => {
  const spring = findPlans(calendar, 2027, 3)[0];
  assert.deepEqual([spring.start, spring.end, spring.total_days], ['2027-02-02', '2027-02-13', 12]);
  assert.deepEqual(spring.leave_dates, ['2027-02-02', '2027-02-03', '2027-02-04']);
  assert.equal(match(findPlans(calendar, 2027, 0), 'Dragon Boat Festival').total_days, 1);
  assert.equal(match(findPlans(calendar, 2027, 1), 'Dragon Boat Festival').total_days, 2);
  assert.equal(match(findPlans(calendar, 2027, 2), 'Dragon Boat Festival').total_days, 5);
  assert.ok(match(findPlans(calendar, 2025, 0), 'National Day & Mid-Autumn Festival'));
  assert.deepEqual(findPlans(calendar, 2027, 4), []);
});

test('plans can cross verified years, but cannot invent a weekend in an unpublished year', () => {
  const newYear = match(findPlans(calendar, 2027, 3), 'New Year’s Day');
  assert.equal(newYear.start, '2026-12-29');
  assert.equal(newYear.end, '2027-01-03');
  assert.deepEqual(newYear.leave_dates, ['2026-12-29', '2026-12-30', '2026-12-31']);
  assert.equal(classify(calendar, dayNumber('2028-01-01')), 'unknown');
  assert.deepEqual(findPlans(calendar, 2028, 3), []);
  const edge = makeCalendar([{ year: 2027, events: [{ id: 'test', name_en: 'Edge case', name_zh: '测试', off_dates: ['2027-12-31'], make_up_dates: [] }] }]);
  assert.equal(findPlans(edge, 2027, 0)[0].end, '2027-12-31');
  assert.equal(sharedPlan(edge, 2027, 3, '2027-12-31', '2028-01-02'), null);
  assert.equal(sharedPlan(calendar, 2027, 3, '2027-02-31', '2027-03-02'), null);
});
