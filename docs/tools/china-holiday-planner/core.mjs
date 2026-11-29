export const TIME_ZONE = 'Asia/Shanghai';
export const DEFAULT_BUDGET = 3;
export const DAY_MS = 86_400_000;

export function dayNumber(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return NaN;
  const epoch = Date.parse(`${iso}T00:00:00Z`);
  return Number.isFinite(epoch) && new Date(epoch).toISOString().slice(0, 10) === iso ? epoch / DAY_MS : NaN;
}

export function isoDate(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

export function weekday(day) {
  return new Date(day * DAY_MS).getUTCDay();
}

export function shanghaiToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type).value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function makeCalendar(years) {
  const byYear = new Map(years.map((schedule) => [schedule.year, schedule]));
  const off = new Map();
  const makeUp = new Map();
  for (const schedule of years) {
    for (const event of schedule.events) {
      const detail = { ...event, year: schedule.year };
      for (const date of event.off_dates) off.set(dayNumber(date), detail);
      for (const date of event.make_up_dates) makeUp.set(dayNumber(date), detail);
    }
  }
  return { byYear, off, makeUp };
}

export function classify(calendar, day) {
  if (!Number.isInteger(day)) return 'unknown';
  if (calendar.makeUp.has(day)) return 'makeup';
  if (calendar.off.has(day)) return 'holiday';
  if (!calendar.byYear.has(Number(isoDate(day).slice(0, 4)))) return 'unknown';
  return [0, 6].includes(weekday(day)) ? 'weekend' : 'work';
}

function leaveCost(type) {
  if (type === 'unknown') return Infinity;
  return type === 'work' || type === 'makeup' ? 1 : 0;
}

function describe(calendar, year, start, end, budget) {
  const events = new Map();
  const days = [];
  const leave = [];
  const bookedMakeUp = [];
  for (let day = start; day <= end; day++) {
    let type = classify(calendar, day);
    if (type === 'unknown') return null;
    const date = isoDate(day);
    if (type === 'holiday') {
      const event = calendar.off.get(day);
      events.set(`${event.year}-${event.id}`, event);
    } else if (leaveCost(type)) {
      leave.push(date);
      if (leave.length > budget) return null;
      if (type === 'makeup') bookedMakeUp.push(date);
      type = type === 'makeup' ? 'makeup_leave' : 'leave';
    }
    days.push({ date, kind: type });
  }
  if (![...events.values()].some((event) => event.year === year)) return null;
  const named = [...events.values()];
  const nearby = [...new Set(named.flatMap((event) => event.make_up_dates))]
    .filter((date) => !bookedMakeUp.includes(date)).sort();
  return {
    start: isoDate(start), end: isoDate(end), total_days: days.length, leave_count: leave.length,
    leave_dates: leave, make_up_leave_dates: bookedMakeUp, nearby_make_up_dates: nearby,
    name_en: named.map((event) => event.name_en).join(' + '),
    name_zh: named.map((event) => event.name_zh).join('＋'), days
  };
}

const validBudget = (budget) => Number.isInteger(budget) && budget >= 0 && budget <= 3;
const comparePlans = (a, b) => b.total_days - a.total_days || a.leave_count - b.leave_count ||
  a.make_up_leave_dates.length - b.make_up_leave_dates.length || a.start.localeCompare(b.start);

export function findPlans(calendar, year, budget) {
  const schedule = calendar.byYear.get(year);
  if (!schedule || !validBudget(budget)) return [];
  const best = new Map();
  for (const event of schedule.events) {
    const first = dayNumber(event.off_dates[0]);
    const last = dayNumber(event.off_dates.at(-1));
    let choice;
    // Hold the announced break fixed; grow both ends over covered dates within the leave budget.
    for (let start = first, left = 0; left <= budget; left += leaveCost(classify(calendar, --start))) {
      for (let end = last, cost = left; cost <= budget; cost += leaveCost(classify(calendar, ++end))) {
        const plan = describe(calendar, year, start, end, budget);
        if (plan && (!choice || comparePlans(plan, choice) < 0)) choice = plan;
      }
    }
    if (choice) best.set(`${choice.start}/${choice.end}`, choice);
  }
  return [...best.values()].sort(comparePlans);
}

export function sharedPlan(calendar, year, budget, startDate, endDate) {
  if (!calendar.byYear.has(year) || !validBudget(budget)) return null;
  const start = dayNumber(startDate);
  const end = dayNumber(endDate);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || end - start > 45) return null;
  const includesBreak = calendar.byYear.get(year).events.some((event) =>
    event.off_dates[0] >= startDate && event.off_dates.at(-1) <= endDate);
  return includesBreak ? describe(calendar, year, start, end, budget) : null;
}
