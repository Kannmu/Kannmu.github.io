import { deepStrictEqual } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { open, readFile, rename, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  classify, dayNumber, DEFAULT_BUDGET, findPlans, isoDate, makeCalendar, shanghaiToday, TIME_ZONE, weekday
} from '../../../public/tools/china-holiday-planner/core.mjs';

const ID = 'china-holiday-planner';
const FIRST_YEAR = 2025;
const SEED_THROUGH = 2027;
const OUTPUT = fileURLToPath(new URL('../../../src/data/site/china_holiday_planner.json', import.meta.url));
const REPO = 'https://github.com/NateScarlet/holiday-cn';
const RAW = 'https://raw.githubusercontent.com/NateScarlet/holiday-cn/master/';
const LIMIT = 512 * 1024;
const DAY = '(\\d{1,2})月(\\d{1,2})日';
const OFF = new RegExp(`^${DAY}(?:至(?:(\\d{1,2})月)?(\\d{1,2})日)?放假(?:调休)?[，,]?(?:共)?(\\d{1,2})天`);
const GOV = /^https:\/\/www\.gov\.cn\/zhengce\/zhengceku\/\d{6}\/content_\d+\.htm$/;
const FESTIVALS = {
  '元旦': ['new-year', 'New Year’s Day'], '春节': ['spring-festival', 'Spring Festival'],
  '清明节': ['qingming', 'Qingming Festival'], '劳动节': ['labour-day', 'Labour Day'],
  '端午节': ['dragon-boat', 'Dragon Boat Festival'], '中秋节': ['mid-autumn', 'Mid-Autumn Festival'],
  '国庆节': ['national-day', 'National Day'], '国庆节、中秋节': ['national-mid-autumn', 'National Day & Mid-Autumn Festival']
};
const HEAD = /[一二三四五六七]、(国庆节、中秋节|中秋节、国庆节|元旦|春节|清明节|劳动节|端午节|中秋节|国庆节)[：:]/g;
const festivalName = (name) => name === '中秋节、国庆节' ? '国庆节、中秋节' : name;
const dataUrl = (year) => `${RAW}${year}.json`;
const civil = (year, month, date) => `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
const asArray = (value) => Array.isArray(value) ? value : [];

function expect(condition, detail) {
  if (!condition) throw new Error(detail);
}

function number(iso) {
  const value = dayNumber(iso);
  expect(Number.isInteger(value), `Invalid calendar date: ${iso}`);
  return value;
}

function documentText(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<[^>]+>/g, '').replace(/\s|&nbsp;|&#(?:160|x0*a0);/gi, '');
}

export function parseNotice(html, year, officialUrl) {
  const text = documentText(html);
  expect(text.includes(`国务院办公厅关于${year}年部分节假日安排的通知`), `${year}: official notice title not found`);
  const date = text.match(/发布日期[：:](\d{4})年(\d{1,2})月(\d{1,2})日/);
  expect(date, `${year}: official publication date not found`);
  const published_on = civil(...date.slice(1));
  number(published_on);
  const sections = [...text.matchAll(HEAD)];
  const events = sections.map((section, i) => {
    const name_zh = festivalName(section[1]);
    const [id, name_en] = FESTIVALS[name_zh];
    const block = text.slice(section.index + section[0].length, sections[i + 1]?.index)
      .replace(/（[^）]*）|\([^)]*\)/g, '');
    const [breakText, shiftText] = block.split('。');
    const range = breakText.match(OFF);
    expect(range, `${year} ${id}: official break dates not found`);
    const [, month, day, toMonth, toDay, length] = range.map(Number);
    const startYear = id === 'new-year' && month === 12 ? year - 1 : year;
    const endMonth = toMonth || month;
    const endYear = startYear + (endMonth < month ? 1 : 0);
    const start = number(civil(startYear, month, day));
    const end = number(civil(endYear, endMonth, toDay || day));
    expect(end - start + 1 === length && length <= 20, `${year} ${id}: official break length mismatch`);
    const off_dates = Array.from({ length }, (_, j) => isoDate(start + j));
    const shifts = shiftText?.match(/^((?:\d{1,2}月\d{1,2}日[、，,]?)+)上班/);
    const make_up_dates = [...(shifts?.[1] ?? '').matchAll(new RegExp(DAY, 'g'))].map((match) => {
      const choices = [year - 1, year, year + 1].map((y) => civil(y, match[1], match[2]));
      return choices.sort((a, b) => Math.abs(dayNumber(a) - start) - Math.abs(dayNumber(b) - start))[0];
    }).sort();
    return { id, name_en, name_zh, off_dates, make_up_dates };
  });
  return { year, published_on, official_url: officialUrl, data_url: dataUrl(year), events };
}

function signature(events) {
  return events.flatMap((event) => [
    ...event.off_dates.map((date) => `${date}|${event.id}|off`),
    ...event.make_up_dates.map((date) => `${date}|${event.id}|work`)
  ]).sort();
}

export function crossCheck(raw, notice, year) {
  expect(raw?.year === year && raw.papers?.length === 1 && raw.papers[0] === notice.official_url && Array.isArray(raw.days),
    `${year}: unexpected holiday-cn schema or official notice URL`);
  const checks = raw.days.map((row) => {
    const event = Object.hasOwn(FESTIVALS, festivalName(row?.name)) && FESTIVALS[festivalName(row.name)];
    expect(event && Number.isInteger(dayNumber(row.date)) && typeof row.isOffDay === 'boolean', `${year}: invalid holiday-cn row`);
    return `${row.date}|${event[0]}|${row.isOffDay ? 'off' : 'work'}`;
  }).sort();
  expect(JSON.stringify(checks) === JSON.stringify(signature(notice.events)), `${year}: holiday-cn differs from official off or make-up dates`);
  return notice;
}

function validateYears(years) {
  expect(Array.isArray(years) && years.length >= SEED_THROUGH - FIRST_YEAR + 1, 'Missing known annual calendars');
  const seen = new Set();
  let previousDate = '';
  for (const [index, schedule] of years.entries()) {
    const { year, published_on, official_url, data_url, events } = schedule;
    expect(Object.keys(schedule).length === 5 && year === FIRST_YEAR + index && data_url === dataUrl(year) && GOV.test(official_url),
      `${year}: non-consecutive year or invalid source URLs`);
    expect(Number.isInteger(dayNumber(published_on)) && published_on > previousDate &&
      published_on >= `${year - 1}-01-01` && published_on <= `${year}-12-31`, `${year}: invalid publication date`);
    previousDate = published_on;
    const festivalIds = new Set();
    for (const event of asArray(events)) {
      const def = Object.hasOwn(FESTIVALS, event.name_zh) && FESTIVALS[event.name_zh];
      expect(Object.keys(event).length === 5 && def && event.id === def[0] && event.name_en === def[1], `${year}: invalid holiday name`);
      const ids = event.id === 'national-mid-autumn' ? ['national-day', 'mid-autumn'] : [event.id];
      for (const id of ids) {
        expect(!festivalIds.has(id), `${year}: duplicate ${id} break`);
        festivalIds.add(id);
      }
      expect(Array.isArray(event.off_dates) && event.off_dates.length >= 1 && event.off_dates.length <= 20 &&
        Array.isArray(event.make_up_dates) && event.make_up_dates.length <= 6, `${year} ${event.id}: invalid day counts`);
      const first = number(event.off_dates[0]);
      for (const [i, date] of event.off_dates.entries()) {
        expect(number(date) === first + i, `${year} ${event.id}: non-contiguous official break`);
      }
      for (const date of [...event.off_dates, ...event.make_up_dates]) {
        const allowed = date.startsWith(`${year}-`) || (event.id === 'new-year' && date.startsWith(`${year - 1}-12-`));
        expect(allowed && !seen.has(date), `${year}: out-of-scope or duplicate date ${date}`);
        seen.add(date);
      }
      for (const [i, date] of event.make_up_dates.entries()) {
        expect([0, 6].includes(weekday(number(date))) && (i === 0 || date > event.make_up_dates[i - 1]) &&
          Math.abs(number(date) - first) <= 35, `${year}: invalid make-up workday ${date}`);
      }
    }
    expect(festivalIds.size === 7, `${year}: official calendar has missing holidays`);
  }
  return [...seen].sort();
}

export function buildSnapshot(years) {
  const dates = validateYears(years);
  const latest = years.at(-1);
  const coverageStart = [`${FIRST_YEAR}-01-01`, dates[0]].sort()[0];
  const calendar = makeCalendar(years);
  const featured = findPlans(calendar, latest.year, DEFAULT_BUDGET);
  expect(featured.length && featured.every((plan) => plan.days.every((day) => classify(calendar, dayNumber(day.date)) !== 'unknown')),
    'Default plans must have announced calendar coverage');
  return {
    schema_version: 1, id: ID, as_of: latest.published_on,
    sources: [
      ...[...years].reverse().map((schedule) => ({ name: `${schedule.year} State Council holiday notice · 中国政府网`, url: schedule.official_url })),
      { name: 'NateScarlet/holiday-cn · Copyright (c) 2019 NateScarlet', url: REPO, license: 'MIT', license_url: `${REPO}/blob/master/LICENSE` }
    ],
    coverage_start: coverageStart, coverage_end: `${latest.year}-12-31`, calendar_timezone: TIME_ZONE,
    default_year: latest.year, featured_budget: DEFAULT_BUDGET, years, featured
  };
}

export function validateSnapshot(snapshot) {
  deepStrictEqual(snapshot, buildSnapshot(snapshot.years), 'Snapshot schema, provenance or default plans are inconsistent');
  return snapshot;
}

async function fetchResponse(url, fetcher) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetcher(url, {
        redirect: 'error', signal: AbortSignal.timeout(12_000),
        headers: { 'User-Agent': 'KannmuSite-holiday-planner/1.0' }
      });
    } catch (error) {
      if (attempt) throw new Error(`${url}: ${error.message}`, { cause: error });
    }
  }
}

async function fetchText(url, { missing = false, fetcher = fetch } = {}) {
  const response = await fetchResponse(url, fetcher);
  if (missing && response.status === 404) {
    await response.body?.cancel();
    return null;
  }
  expect(response.status === 200 && response.body, `${url}: HTTP ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let received = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      received += value.byteLength;
      expect(received <= LIMIT, `${url}: oversized response`);
      text += decoder.decode(value, { stream: true });
    }
    expect(received > 0, `${url}: empty response`);
    return text + decoder.decode();
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}

export async function collect({ previous, recheckAll = false, now = new Date(), fetcher = fetch } = {}) {
  const today = shanghaiToday(now);
  const currentYear = Number(today.slice(0, 4));
  const requiredThrough = Math.max(SEED_THROUGH, previous?.default_year ?? 0);
  const probeThrough = Math.max(currentYear + 1, requiredThrough + 1);
  const archived = recheckAll || !previous ? new Map() : new Map(previous.years.map((entry) => [entry.year, entry]));
  const years = [];
  for (let year = FIRST_YEAR; year <= probeThrough; year++) {
    if (year < currentYear && archived.has(year)) {
      years.push(archived.get(year));
      continue;
    }
    const upstream = await fetchText(dataUrl(year), { missing: year > requiredThrough, fetcher });
    if (upstream === null) break;
    const raw = JSON.parse(upstream);
    const paper = raw?.papers?.[0];
    expect(typeof paper === 'string' && GOV.test(paper), `${year}: expected a canonical gov.cn policy link`);
    const notice = parseNotice(await fetchText(paper, { fetcher }), year, paper);
    expect(notice.published_on <= today, `${year}: official publication date is in the future`);
    years.push(crossCheck(raw, notice, year));
  }
  return buildSnapshot(years);
}

async function writeAtomic(output, bytes) {
  const temp = `${output}.${randomUUID()}.tmp`;
  const handle = await open(temp, 'wx');
  try {
    try {
      await handle.writeFile(bytes, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, output);
  } catch (error) {
    await unlink(temp).catch(() => {});
    throw error;
  }
}

export async function refresh({ output = OUTPUT, check = false, recheckAll = false, now, fetcher } = {}) {
  const previousBytes = await readFile(output, 'utf8').catch((error) => {
    if (error.code === 'ENOENT' && !check) return null;
    throw error;
  });
  const previous = previousBytes === null ? undefined : JSON.parse(previousBytes);
  if (check) return { state: 'valid (offline)', snapshot: validateSnapshot(previous) };
  if (previous) {
    expect(previous.id === ID && previous.schema_version === 1 && Number.isInteger(previous.default_year),
      'Refusing to replace an unrecognized snapshot');
    if (!recheckAll) validateSnapshot(previous);
  }
  const snapshot = validateSnapshot(await collect({ previous, recheckAll, now, fetcher }));
  const bytes = `${JSON.stringify(snapshot, null, 2)}\n`;
  if (bytes === previousBytes) return { state: 'unchanged', snapshot };
  await writeAtomic(output, bytes);
  return { state: 'updated', snapshot };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    expect(!args.length || (args.length === 1 && ['--check', '--recheck-all'].includes(args[0])),
      'Usage: node refresh.mjs [--check | --recheck-all]');
    const { state, snapshot } = await refresh({ check: args[0] === '--check', recheckAll: args[0] === '--recheck-all' });
    console.log(`${ID}: ${state}; ${snapshot.coverage_start} to ${snapshot.coverage_end}, official as of ${snapshot.as_of}`);
  } catch (error) {
    console.error(`${ID}: ${error.message}`);
    process.exitCode = 1;
  }
}
