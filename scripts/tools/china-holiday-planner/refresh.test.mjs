import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { buildSnapshot, collect, crossCheck, parseNotice, refresh, validateSnapshot } from './refresh.mjs';

const originalBytes = await readFile(new URL('../../../src/data/site/china_holiday_planner.json', import.meta.url), 'utf8');
const snapshot = JSON.parse(originalBytes);
const seed = snapshot.years.filter(({ year }) => year <= 2027);
const now = new Date('2026-11-30T12:00:00Z');
const [, , calendar2027] = seed;
const dateText = (date) => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日`;

function feedsFor(years, mutate = (value) => value) {
  const feeds = new Map();
  for (const entry of years) {
    const raw = {
      year: entry.year, papers: [entry.official_url],
      days: entry.events.flatMap((event) => [
        ...event.off_dates.map((date) => ({ name: event.name_zh, date, isOffDay: true })),
        ...event.make_up_dates.map((date) => ({ name: event.name_zh, date, isOffDay: false }))
      ])
    };
    feeds.set(entry.data_url, JSON.stringify(mutate(raw)));
    const date = `${entry.published_on.slice(0, 4)}年${dateText(entry.published_on)}`;
    const sections = entry.events.map((event, i) => {
      const dates = event.off_dates;
      const range = dateText(dates[0]) + (dates.length > 1 ? `至${dateText(dates.at(-1))}` : '');
      const shifts = event.make_up_dates.map(dateText).join('、');
      return `<p><strong>${'一二三四五六七'[i]}、${event.name_zh}：</strong>${range}放假，共${dates.length}天。${shifts ? `${shifts}上班。` : ''}</p>`;
    }).join('');
    feeds.set(entry.official_url, `<title>国务院办公厅关于${entry.year}年部分节假日安排的通知</title><h2>发布日期：</h2><p>${date}</p>${sections}`);
  }
  return feeds;
}

const service = (feeds, visited = []) => async (url) => {
  visited.push(url);
  return new Response(feeds.get(url) ?? 'Not found', { status: feeds.has(url) ? 200 : 404 });
};

test('committed true dataset is valid and has verified 2027 publication and date facts', () => {
  assert.equal(validateSnapshot(snapshot), snapshot);
  assert.equal(calendar2027.published_on, '2026-11-05');
  assert.match(calendar2027.official_url, /7085102\.htm$/);
  const spring = calendar2027.events.find((event) => event.id === 'spring-festival');
  assert.deepEqual(spring.make_up_dates, ['2027-01-31', '2027-02-14']);
  const invalid = structuredClone(snapshot);
  invalid.featured[0].total_days++;
  assert.throws(() => validateSnapshot(invalid), /inconsistent/);
});

test('notice parser handles a real-world year rollover format and rejects a wrong published count', () => {
  const paper = calendar2027.official_url;
  const title = '<title>国务院办公厅关于2027年部分节假日安排的通知</title><td>发布日期：</td><td>2026年11月05日</td>';
  const body = '<strong>一、元旦：</strong>12月31日（周四）至1月2日（周六）放假调休，共3天。1月3日（周日）上班。';
  const event = parseNotice(title + body, 2027, paper).events[0];
  assert.deepEqual(event.off_dates, ['2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(event.make_up_dates, ['2027-01-03']);
  assert.throws(() => parseNotice(title + body.replace('共3天', '共4天'), 2027, paper), /length mismatch/);
  const incomplete = JSON.parse(feedsFor([calendar2027]).get(calendar2027.data_url));
  incomplete.days.pop();
  assert.throws(() => crossCheck(incomplete, calendar2027, 2027), /differs from official/);
});

test('a transient transport error is retried once', async () => {
  const visited = [];
  const feeds = feedsFor(seed);
  const fetcher = service(feeds, visited);
  let failed = false;
  const flaky = async (url) => {
    if (url === calendar2027.data_url && !failed) {
      failed = true;
      visited.push(url);
      throw new TypeError('transient network error');
    }
    return fetcher(url);
  };
  assert.deepEqual(await collect({ now, fetcher: flaky }), buildSnapshot(seed));
  assert.equal(visited.filter((url) => url === calendar2027.data_url).length, 2);
});

test('future missing files end the probe but known-year fetch failures abort', async () => {
  const visited = [];
  const feeds = feedsFor(seed);
  assert.deepEqual(await collect({ now, fetcher: service(feeds, visited) }), buildSnapshot(seed));
  assert.match(visited.at(-1), /2028\.json$/);
  feeds.delete(calendar2027.data_url);
  await assert.rejects(collect({ now, fetcher: service(feeds) }), /2027\.json: HTTP 404/);
});

test('refresh is atomic on validation failure, unchanged on equal data, and --check is offline', async (t) => {
  const workDir = dirname(fileURLToPath(import.meta.url));
  const dir = await mkdtemp(join(workDir, '.test-refresh-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const output = join(dir, 'verified.json');
  const good = feedsFor(seed);
  const requested = [];
  assert.equal((await refresh({ output, now, fetcher: service(good) })).state, 'updated');
  const before = await readFile(output, 'utf8');
  assert.equal((await refresh({ output, now, fetcher: service(good, requested) })).state, 'unchanged');
  assert.ok(!requested.includes(seed[0].data_url), 'archived years should be reused');
  assert.equal((await refresh({ output, now, recheckAll: true, fetcher: service(good, requested) })).state, 'unchanged');
  assert.ok(requested.includes(seed[0].data_url), 'full recheck should fetch archived years');
  const wrong = feedsFor(seed, (raw) => {
    if (raw.year === 2027) raw.days.find((row) => row.date === '2027-02-14').isOffDay = true;
    return raw;
  });
  await assert.rejects(refresh({ output, now, fetcher: service(wrong) }), /differs from official/);
  assert.equal(await readFile(output, 'utf8'), before);
  await writeFile(output, JSON.stringify(JSON.parse(before)));
  assert.equal((await refresh({ output, now, fetcher: service(good) })).state, 'updated');
  assert.equal(await readFile(output, 'utf8'), before);
  assert.deepEqual(await readdir(dir), ['verified.json']);
  const noNet = async () => assert.fail('offline check should not access the network');
  assert.equal((await refresh({ output, check: true, fetcher: noNet })).state, 'valid (offline)');
  await writeFile(output, before.replace('"schema_version": 1', '"schema_version": 2'));
  await assert.rejects(refresh({ output, check: true, fetcher: noNet }), /inconsistent/);
});
