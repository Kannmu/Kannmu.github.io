import assert from 'node:assert/strict';
import test from 'node:test';
import { collectors, parseCrossrefWorks, parseDblpSample, parseHubDataset, parseViewerSize } from './scholar.mjs';

function viewer(id) {
  return {
    partial: false,
    pending: [],
    failed: [],
    size: {
      dataset: { dataset: id, num_rows: 15 },
      configs: [{ dataset: id, config: 'a', num_rows: 10 }, { dataset: id, config: 'b', num_rows: 5 }],
      splits: [
        { dataset: id, config: 'a', split: 'train', num_rows: 10 },
        { dataset: id, config: 'b', split: 'train', num_rows: 3 },
        { dataset: id, config: 'b', split: 'test', num_rows: 2 },
      ],
    },
  };
}

const repo = 'org/benchmark';

test('Hub distinguishes missing and unknown licenses and parses only explicit gates', () => {
  const base = { id: repo, private: false, gated: false, tags: [] };
  assert.deepEqual(parseHubDataset(base, repo), { license: 'not-declared', gate: 'ungated' });
  assert.deepEqual(parseHubDataset({ ...base, gated: 'manual', tags: ['license:unknown'] }, repo),
    { license: 'unknown', gate: 'manual' });
  assert.deepEqual(parseHubDataset({ ...base, gated: 'auto', cardData: { license: ['mit', 'apache-2.0', 'mit'] } }, repo),
    { license: 'apache-2.0|mit', gate: 'auto' });
  assert.throws(() => parseHubDataset({ ...base, gated: true }, repo), /gated value/);
  assert.throws(() => parseHubDataset({ ...base, id: 'org/canonical' }, repo), /Hub dataset metadata/);
});

test('Viewer adds split rows across configurations with deterministic split names', () => {
  const json = viewer(repo);
  json.size.splits.reverse();
  assert.deepEqual(parseViewerSize(json, repo), { rows: 15, configs: 2, splits: 3, split_rows: 'test: 2; train: 13' });
});

test('Viewer refuses incomplete, estimated-only, duplicated, or inconsistent data', () => {
  const json = viewer(repo);
  assert.throws(() => parseViewerSize({ ...json, partial: true }, repo), /Incomplete Viewer size/);
  assert.throws(() => parseViewerSize({ ...json, failed: [{ config: 'a' }] }, repo), /Incomplete Viewer size/);
  json.size.dataset.num_rows = null;
  json.size.dataset.estimated_num_rows = 15;
  assert.throws(() => parseViewerSize(json, repo), /Invalid Viewer size/);
  json.size.dataset.num_rows = 16;
  assert.throws(() => parseViewerSize(json, repo), /do not match totals/);
  json.size.splits.push(structuredClone(json.size.splits[0]));
  assert.throws(() => parseViewerSize(json, repo), /duplicate Viewer split/);
});

test('Benchmark collector skips Viewer for a metadata gate and propagates ungated fetch failure', async () => {
  const gated = 'Idavidrein/gpqa';
  const getJson = (fail = false) => async (input) => {
    const url = new URL(input);
    if (url.hostname === 'huggingface.co') {
      const id = url.pathname.slice('/api/datasets/'.length);
      return { id, private: false, gated: id === gated ? 'auto' : false, cardData: { license: 'mit' } };
    }
    assert.equal(url.hostname, 'datasets-server.huggingface.co');
    assert.equal(url.pathname, '/size');
    const id = url.searchParams.get('dataset');
    assert.notEqual(id, gated);
    if (fail && id === 'google/boolq') throw new Error('Viewer HTTP 503');
    return viewer(id);
  };
  const collect = collectors['evaluation-dataset-audit'];
  const result = await collect({ getJson: getJson() });
  assert.deepEqual(result.rows.find(({ id }) => id === gated).cells, {
    benchmark: 'GPQA', license: 'mit', gate: 'auto', rows: null, configs: null, splits: null, split_rows: null,
  });
  assert.ok(!result.chart.some(({ label }) => label === 'GPQA'));
  await assert.rejects(collect({ getJson: getJson(true) }), /Viewer HTTP 503/);
});

function dblp(infos, { total = infos.length, code = '200' } = {}) {
  return { result: { status: { '@code': code }, hits: {
    '@first': '0', '@total': `${total}`, '@sent': `${infos.length}`, hit: infos.map((info) => ({ info })),
  } } };
}

function paper(id, metadata = {}) {
  return { key: `conf/cvpr/${id}`, venue: 'CVPR', year: '2024', type: 'Conference and Workshop Papers', ...metadata };
}

test('DBLP counts only indexed hostnames and the separate DOI field, once per paper', () => {
  const json = dblp([
    paper('1', { doi: '10.1109/one', ee: [
      'https://openaccess.thecvf.com/one', 'http://openaccess.thecvf.com/two', 'https://doi.org/10.1109/one',
    ] }),
    paper('2', { doi: '10.1109/two', url: 'https://dblp.org/rec/conf/cvpr/2' }),
    paper('3', { ee: 'https://doi.org/10.1109/three' }),
    paper('4', { ee: ['https://ieeexplore.ieee.org@wrong.example', 'javascript:publisher'] }),
    paper('5', { type: 'Editorship', ee: 'https://ieeexplore.ieee.org/volume' }),
    paper('6', { key: 'conf/iclr/six', ee: 'https://openreview.net/forum?id=six' }),
    paper('7', { year: '2023', ee: 'https://openaccess.thecvf.com/old' }),
  ]);
  assert.deepEqual(parseDblpSample(json, 'CVPR', 'cvpr', 2024), {
    sampled: 4, linked: 2, withDoi: 2,
    domains: new Map([['openaccess.thecvf.com', 1], ['doi.org', 2]]),
  });
});

test('DBLP rejects incomplete pages, API errors, and duplicate matching records', () => {
  assert.throws(() => parseDblpSample(dblp([paper('1')], { total: 1234 }), 'CVPR', 'cvpr', 2024), /Incomplete DBLP/);
  assert.throws(() => parseDblpSample(dblp([paper('1')], { code: '400' }), 'CVPR', 'cvpr', 2024), /Incomplete DBLP/);
  assert.throws(() => parseDblpSample(dblp([paper('1'), paper('1')]), 'CVPR', 'cvpr', 2024), /Duplicate DBLP key/);
});

function crossref(items, total = items.length) {
  return { status: 'ok', 'message-type': 'work-list', message: { 'total-results': total, items } };
}

test('Crossref detects only recorded author IDs, license URLs and deposited references', () => {
  const author = { ORCID: 'https://orcid.org/0000-0002-1825-0097', affiliation: [
    { id: [{ id: 'https://ror.org/05bp8ka05', 'id-type': 'ROR', 'asserted-by': 'publisher' }] },
  ] };
  const items = [
    { DOI: '10.4321/A', author: [author, author], license: [{ URL: 'http://creativecommons.org/licenses/by/4.0/' }], 'references-count': 3 },
    { DOI: '10.4321/B', author: [{ ORCID: 'https://other.example/0000-0002-1825-0097', affiliation: [
      { name: 'A university (https://ror.org/05bp8ka05)' },
      { id: [{ id: 'https://ror.org/05bp8ka05', 'id-type': 'Ringgold' }] },
    ] }], license: [{ 'content-version': 'vor' }], 'references-count': 0, 'is-referenced-by-count': 20 },
    { DOI: '10.4321/C' },
  ];
  assert.deepEqual(parseCrossrefWorks(crossref(items), '0004-3702'), {
    total: 3, coverage: { orcid: 1, ror: 1, license: 1, references: 1 },
  });
});

test('Crossref rejects empty or partial cohorts and case-insensitive DOI duplicates', () => {
  const item = { DOI: '10.4321/A' };
  assert.throws(() => parseCrossrefWorks(crossref([], 0), '0004-3702'), /Incomplete Crossref DOI cohort/);
  assert.throws(() => parseCrossrefWorks(crossref([item], 2), '0004-3702'), /Incomplete Crossref DOI cohort/);
  assert.throws(() => parseCrossrefWorks(crossref([item, { DOI: '10.4321/a' }]), '0004-3702'), /Duplicate Crossref DOI/);
});
