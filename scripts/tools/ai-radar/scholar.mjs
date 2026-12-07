const benchmarks = [
  ['allenai/ai2_arc', 'AI2 ARC'],
  ['allenai/hellaswag', 'HellaSwag'],
  ['facebook/flores', 'FLORES'],
  ['fancyzhx/ag_news', 'AG News'],
  ['google/boolq', 'BoolQ'],
  ['HuggingFaceM4/ChartQA', 'ChartQA'],
  ['Idavidrein/gpqa', 'GPQA'],
  ['openai/gsm8k', 'GSM8K'],
  ['openai/openai_humaneval', 'HumanEval'],
  ['rajpurkar/squad', 'SQuAD'],
  ['TIGER-Lab/MMLU-Pro', 'MMLU-Pro'],
];

const conferences = [
  ['CVPR', 'cvpr'], ['ICLR', 'iclr'], ['ICML', 'icml'], ['IJCAI', 'ijcai'], ['NeurIPS', 'nips'],
];
const conferenceYears = [2023, 2024];
const hitLimit = 100;

const journals = [
  ['2371-9621', 'AI Magazine'],
  ['0004-3702', 'Artificial Intelligence'],
  ['2691-4581', 'IEEE Transactions on Artificial Intelligence'],
  ['1076-9757', 'Journal of Artificial Intelligence Research'],
  ['0885-6125', 'Machine Learning'],
  ['0899-7667', 'Neural Computation'],
];
const publicationWindow = ['2024-01-01', '2024-12-31'];
const coverageFields = ['orcid', 'ror', 'license', 'references'];

const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const count = (n) => Number.isSafeInteger(n) && n >= 0;
const list = (v) => Array.isArray(v) ? v : [];
const asList = (v) => v == null ? [] : Array.isArray(v) ? v : [v];
const text = (s) => typeof s === 'string' && s.trim().length > 0 && !/[\x00-\x1f\x7f]/.test(s);
const doi = (s) => typeof s === 'string' && /^10\.\d{4,9}\/\S+$/i.test(s);
const percent = (n, total) => Math.round(n / total * 1000) / 10;
const displayCount = new Intl.NumberFormat('en-US');

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function withQuery(base, params) {
  return `${base}?${new URLSearchParams(params)}`;
}

function webUrl(value) {
  if (!text(value) || !/^https?:\/\//i.test(value) || /[\s\\]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function parseHubDataset(json, id) {
  expect(json?.id === id && json.private === false && json.disabled !== true, `Unexpected Hub dataset metadata: ${id}`);
  expect([false, 'auto', 'manual'].includes(json.gated), `Unrecognized Hub gated value: ${id}`);
  const licenses = json.cardData?.license == null
    ? list(json.tags).filter((tag) => typeof tag === 'string' && tag.startsWith('license:')).map((tag) => tag.slice(8))
    : asList(json.cardData.license);
  expect(licenses.every((license) => text(license) && !license.includes('|')), `Invalid Hub license declaration: ${id}`);
  return {
    license: [...new Set(licenses.map((license) => license.trim()))].sort(compareText).join('|') || 'not-declared',
    gate: json.gated === false ? 'ungated' : json.gated,
  };
}

export function parseViewerSize(json, id) {
  const { dataset, configs, splits } = json?.size ?? {};
  expect(json?.partial === false && Array.isArray(json.pending) && !json.pending.length &&
    Array.isArray(json.failed) && !json.failed.length, `Incomplete Viewer size: ${id}`);
  expect(dataset?.dataset === id && count(dataset.num_rows) && list(configs).length > 0 && list(splits).length > 0,
    `Invalid Viewer size: ${id}`);

  const configsByName = new Map();
  for (const config of configs) {
    expect(config?.dataset === id && text(config.config) && count(config.num_rows) && !configsByName.has(config.config),
      `Invalid Viewer configuration: ${id}`);
    configsByName.set(config.config, { rows: config.num_rows, splits: new Set(), observed: 0 });
  }
  const bySplit = new Map();
  let rows = 0;
  for (const split of splits) {
    const config = configsByName.get(split?.config);
    expect(split?.dataset === id && config && text(split.split) && count(split.num_rows) && !config.splits.has(split.split),
      `Invalid or duplicate Viewer split: ${id}`);
    config.splits.add(split.split);
    config.observed += split.num_rows;
    rows += split.num_rows;
    bySplit.set(split.split, (bySplit.get(split.split) ?? 0) + split.num_rows);
  }
  expect(rows === dataset.num_rows && [...configsByName.values()].every((c) => c.splits.size && c.rows === c.observed),
    `Viewer split rows do not match totals: ${id}`);
  return {
    rows,
    configs: configs.length,
    splits: splits.length,
    split_rows: [...bySplit].sort(([a], [b]) => compareText(a, b))
      .map(([name, n]) => `${name}: ${displayCount.format(n)}`).join('; '),
  };
}

async function collectBenchmarks({ getJson }) {
  const datasets = await Promise.all(benchmarks.map(async ([id, name]) => {
    const hub = `https://huggingface.co/api/datasets/${id}`;
    const { license, gate } = parseHubDataset(await getJson(hub), id);
    const sources = [{ name: `${name} - Hub metadata`, url: hub }];
    let scale = { rows: null, configs: null, splits: null, split_rows: null };
    if (gate === 'ungated') {
      const size = withQuery('https://datasets-server.huggingface.co/size', { dataset: id });
      scale = parseViewerSize(await getJson(size), id);
      sources.push({ name: `${name} - Dataset Viewer size`, url: size });
    }
    return { sources, row: { id, url: `https://huggingface.co/datasets/${id}`, cells: { benchmark: name, license, gate, ...scale } } };
  }));
  const rows = datasets.map(({ row }) => row);
  const measured = rows.filter(({ cells }) => cells.rows !== null);
  expect(measured.length > 0, 'No benchmarks with a complete Viewer size');
  return {
    sources: datasets.flatMap(({ sources }) => sources),
    metrics: [
      { key: 'datasets', value: rows.length },
      { key: 'gated_datasets', value: rows.length - measured.length },
      { key: 'viewer_datasets', value: measured.length },
      { key: 'viewer_splits', value: measured.reduce((sum, { cells }) => sum + cells.splits, 0) },
    ],
    chart: measured.map(({ cells }) => ({ label: cells.benchmark, value: cells.rows }))
      .sort((a, b) => b.value - a.value || compareText(a.label, b.label)),
    rows,
  };
}

export function parseDblpSample(json, venue, stream, year) {
  const results = json?.result?.hits;
  const hits = list(results?.hit);
  const total = Number(results?.['@total']);
  expect(String(json?.result?.status?.['@code']) === '200' && String(results?.['@first']) === '0' &&
    count(total) && hits.length > 0 && hits.length === Math.min(total, hitLimit) && hits.length === Number(results['@sent']),
  `Incomplete DBLP search page: ${venue} ${year}`);

  const records = new Set();
  let linked = 0;
  let withDoi = 0;
  const domains = new Map();
  for (const { info } of hits) {
    expect(text(info?.key) && text(info.type), `Invalid DBLP hit: ${venue} ${year}`);
    if (info.type !== 'Conference and Workshop Papers' || !info.key.startsWith(`conf/${stream}/`) ||
      !asList(info.venue).includes(venue) || String(info.year) !== String(year)) continue;
    expect(!records.has(info.key), `Duplicate DBLP key: ${info.key}`);
    records.add(info.key);
    if (asList(info.doi).some(doi)) withDoi += 1;

    // Count each literal electronic-edition hostname once per record, independently of DOI metadata.
    const hosts = new Set(asList(info.ee).map((value) => webUrl(value)?.hostname).filter(Boolean));
    if (hosts.size) linked += 1;
    for (const host of hosts) domains.set(host, (domains.get(host) ?? 0) + 1);
  }
  expect(records.size > 0, `No matching DBLP papers: ${venue} ${year}`);
  return { sampled: records.size, linked, withDoi, domains };
}

async function collectConferenceLinks({ getJson }) {
  const sources = [];
  const rows = [];
  const totals = new Map();
  let sampled = 0;
  let linked = 0;
  let withDoi = 0;
  for (const [venue, stream] of conferences) {
    for (const year of conferenceYears) {
      const url = withQuery('https://api.dblp.org/search/publ/api', {
        q: `venue:${venue}: year:${year}:`, format: 'json', h: hitLimit, f: 0,
      });
      const sample = parseDblpSample(await getJson(url), venue, stream, year);
      sources.push({ name: `DBLP Search - ${venue} ${year}`, url });
      sampled += sample.sampled;
      linked += sample.linked;
      withDoi += sample.withDoi;

      for (const [host, n] of sample.domains) totals.set(host, (totals.get(host) ?? 0) + n);
      const groups = [...sample.domains].sort(([a], [b]) => compareText(a, b));
      if (sample.linked < sample.sampled) groups.push(['no-domain', sample.sampled - sample.linked]);
      for (const [domain, papers] of groups) {
        rows.push({ id: `${stream}-${year}-${domain}`, url, cells: {
          venue, year, domain, papers, sampled: sample.sampled, doi_records: sample.withDoi,
        } });
      }
    }
  }
  expect(totals.size > 0, 'No DBLP hits with an indexed publication domain');
  return {
    sources,
    metrics: [
      { key: 'venues', value: conferences.length },
      { key: 'sampled', value: sampled },
      { key: 'linked', value: linked },
      { key: 'doi_records', value: withDoi },
    ],
    chart: [...totals].map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || compareText(a.label, b.label)),
    rows,
  };
}

const orcidId = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/i;
const rorId = /^0[a-hj-km-np-tv-z\d]{6}\d{2}$/i;

function hasIdentifier(value, host, idPattern, allowBare = false) {
  if (allowBare && typeof value === 'string' && idPattern.test(value)) return true;
  const url = webUrl(value);
  return Boolean(url?.hostname === host && idPattern.test(url.pathname.slice(1).replace(/\/$/, '')));
}

function hasAuthorRor(author) {
  return list(author?.affiliation).some((affiliation) => list(affiliation?.id).some((entry) => {
    const type = entry?.['id-type'];
    const isRor = typeof type === 'string' && type.toLowerCase() === 'ror';
    return (type == null || isRor) && hasIdentifier(entry?.id, 'ror.org', rorId, isRor);
  }));
}

export function parseCrossrefWorks(json, issn) {
  const { items, 'total-results': total } = json?.message ?? {};
  expect(json?.status === 'ok' && json['message-type'] === 'work-list' && count(total) &&
    total > 0 && Array.isArray(items) && items.length === total, `Incomplete Crossref DOI cohort: ${issn}`);
  const seen = new Set();
  const coverage = { orcid: 0, ror: 0, license: 0, references: 0 };
  for (const work of items) {
    expect(doi(work?.DOI), `Invalid Crossref DOI: ${issn}`);
    const id = work.DOI.toLowerCase();
    expect(!seen.has(id), `Duplicate Crossref DOI: ${id}`);
    seen.add(id);
    const authors = list(work.author);
    const references = work['references-count'];
    expect(references == null || count(references), `Invalid Crossref reference count: ${id}`);
    if (authors.some((author) => hasIdentifier(author?.ORCID, 'orcid.org', orcidId, true))) coverage.orcid += 1;
    if (authors.some(hasAuthorRor)) coverage.ror += 1;
    if (list(work.license).some((license) => webUrl(license?.URL))) coverage.license += 1;
    if (references > 0) coverage.references += 1;
  }
  return { total, coverage };
}

async function collectDoiMetadata({ getJson }) {
  const sources = [];
  const rows = [];
  const totals = Object.fromEntries(coverageFields.map((key) => [key, 0]));
  let dois = 0;
  const [start, end] = publicationWindow;
  for (const [issn, journal] of journals) {
    const url = withQuery(`https://api.crossref.org/journals/${issn}/works`, {
      filter: `from-pub-date:${start},until-pub-date:${end},type:journal-article`,
      rows: 1000,
      select: 'DOI,author,license,references-count',
    });
    const { total, coverage } = parseCrossrefWorks(await getJson(url), issn);
    sources.push({ name: `Crossref - ${journal} (${issn})`, url });
    dois += total;
    for (const key of coverageFields) totals[key] += coverage[key];
    rows.push({ id: issn, url, cells: { journal, issn, dois: total,
      ...Object.fromEntries(coverageFields.map((key) => [`${key}_pct`, percent(coverage[key], total)])),
    } });
  }
  return {
    sources,
    metrics: [{ key: 'journals', value: rows.length }, { key: 'dois', value: dois },
      ...coverageFields.map((key) => ({ key, value: totals[key] }))],
    chart: coverageFields.map((label) => ({ label, value: percent(totals[label], dois) })),
    rows,
  };
}

export const collectors = {
  'evaluation-dataset-audit': collectBenchmarks,
  'ai-review-visibility': collectConferenceLinks,
  'ai-doi-metadata': collectDoiMetadata,
};
