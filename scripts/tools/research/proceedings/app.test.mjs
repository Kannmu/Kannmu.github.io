import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { filterRecords, filterURL, readFilters, searchWords, snapshotIndex } from '../../../../docs/tools/conference-proceedings/app.mjs';

const snapshot = JSON.parse(readFileSync(new URL('../../../../docs/tools/conference-proceedings/data.json', import.meta.url), 'utf8'));
const index = snapshotIndex(snapshot);
const filters = (query) => readFilters(new URLSearchParams(query), index);

test('official dataset indexes each volume and localized subject context', () => {
  assert.equal(index.records.length, snapshot.record_count);
  assert.equal(index.series.size, snapshot.series.length);
  const zhIndex = snapshotIndex(snapshot, 'zh');
  assert.equal(zhIndex.records.find(({record}) => record.series_id === 'nips').area, '机器学习');
});

test('filters combine series alias, title keyword, publication year and research area', () => {
  const rows = filterRecords(index, filters('q=NIPS+neural&series=nips&year=2025&area=ml'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].record.toc_url, 'https://dblp.org/db/conf/nips/neurips2025');
  assert.equal(filterRecords(index, filters('series=nips&area=security')).length, 0);
  const oakland = filterRecords(index, filters('q=Oakland&area=security'));
  assert.ok(oakland.length && oakland.every(({record}) => record.series_id === 'sp'));
});

test('search handles diacritics, Chinese substrings and acronyms with symbols', () => {
  assert.deepEqual(searchWords('IEEE S＆P Zürich'), ['ieee', 's', 'p', 'zurich']);
  const rows = filterRecords(index, filters(`q=${encodeURIComponent('人机')}&area=hci`));
  assert.ok(rows.some(({record}) => record.series_id === 'chi'));
  assert.ok(filterRecords(index, filters('q=IEEE+S%26P&series=sp')).length);
});

test('share links round-trip filters and keep unrelated URL parameters', () => {
  const origin = 'https://kannmu.top/tools/conference-proceedings/zh/?a=b#results';
  const state = filters('q=NIPS&series=nips&year=2025&area=ml');
  const url = filterURL(origin, state);
  assert.equal(url.pathname, '/tools/conference-proceedings/zh/');
  assert.equal(url.hash, '#results');
  assert.equal(url.searchParams.get('a'), 'b');
  assert.deepEqual(readFilters(url.searchParams, index), state);
  assert.equal(filterURL(url, filters('')).href, origin);
});

test('stale filter identifiers and malicious DBLP lookalike links are rejected', () => {
  assert.deepEqual(filters('series=invented&year=1782&area=nothing'), {q: '', series: '', year: '', area: ''});
  const malformed = structuredClone(snapshot);
  malformed.records[0].toc_url = 'https://dblp.org.fake.example/db/conf/icml/volume';
  assert.throws(() => snapshotIndex(malformed), /Invalid DBLP link/);
});
