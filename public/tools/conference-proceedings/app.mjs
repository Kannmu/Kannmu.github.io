import { fetchJson } from '../../js/fetch-json.mjs';
import { choice, snapshotQuery, text } from '../shared/data-query.mjs';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';

const FIELDS = ['q', 'series', 'year', 'area'];
const PAGE_SIZE = 24;
const DBLP_ORIGIN = 'https://dblp.org';

export function searchWords(value) {
  return String(value).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

export function snapshotIndex(data, locale = 'en') {
  if (data?.schema_version !== 1 || data.tool_id !== 'conference-proceedings' ||
      !Array.isArray(data.records) || !Array.isArray(data.series) || !Array.isArray(data.areas) ||
      !data.records.length || data.records.length !== data.record_count) {
    throw new TypeError('Unexpected proceedings snapshot');
  }
  const areas = new Map(data.areas.map((area) => [area.id, area]));
  const series = new Map(data.series.map((item) => [item.id, item]));
  const years = new Set();
  const records = data.records.map((record) => {
    const info = series.get(record.series_id);
    const area = areas.get(info?.area);
    if (!info || !area || !Number.isInteger(record.year) || !Number.isInteger(record.indexed_count) || record.indexed_count < 1) {
      throw new TypeError('Invalid proceedings record');
    }
    for (const [value, path] of [[record.toc_url, '/db/conf/'], [record.volume_url, '/rec/conf/'],
      [record.sample_url, '/rec/'], [info.index_url, '/db/conf/']]) {
      if (typeof value !== 'string' || !value.startsWith(`${DBLP_ORIGIN}${path}`) || new URL(value).origin !== DBLP_ORIGIN) {
        throw new TypeError('Invalid DBLP link');
      }
    }
    const search = [info.id, info.abbr, info.title, ...info.aliases, area.en, area.zh, record.year, record.title, record.sample_title];
    years.add(String(record.year));
    return {record, info, area: area[locale] || area.en, search: searchWords(search.join(' '))};
  });
  return {areas, series, years, records};
}

export function readFilters(params, index) {
  const value = (key) => params.get(key) ?? '';
  return {
    q: value('q').slice(0, 120),
    series: index.series.has(value('series')) ? value('series') : '',
    year: index.years.has(value('year')) ? value('year') : '',
    area: index.areas.has(value('area')) ? value('area') : '',
  };
}

export function filterRecords(index, filters) {
  const words = searchWords(filters.q);
  const hanWords = new Set(words.filter((word) => /\p{Script=Han}/u.test(word)));
  if (!words.length && !filters.series && !filters.year && !filters.area) return index.records;
  return index.records.filter(({record, info, search}) =>
    (!filters.series || record.series_id === filters.series) &&
    (!filters.year || String(record.year) === filters.year) &&
    (!filters.area || info.area === filters.area) &&
    words.every((word) => search.some((token) => token.startsWith(word) || (hanWords.has(word) && token.includes(word)))),
  );
}

export function filterURL(input, filters) {
  const url = new URL(input);
  for (const name of FIELDS) {
    const value = name === 'q' ? filters[name]?.trim() : filters[name];
    if (value) url.searchParams.set(name, value);
    else url.searchParams.delete(name);
  }
  return url;
}

const COPY = {
  en: {
    series: 'Series index', contents: 'Contents', volume: 'Volume record', sample: 'Example paper',
    empty: 'No volumes match. Try a different search term or clear the filters.', shown: (count, total, single) => `${count} of ${total} matching ${single ? 'volume' : 'volumes'}`,
    loadFailed: 'The full index could not load. You can open the DBLP links for the recent volumes below.',
  },
  zh: {
    series: '历届目录', contents: '目录', volume: '卷记录', sample: '论文样本',
    empty: '没有找到符合条件的卷。可以换个搜索词或清除筛选。', shown: (count, total) => `符合条件的 ${total} 卷，已显示 ${count} 卷`,
    loadFailed: '未能加载完整索引。仍可打开下方近期论文集的 DBLP 链接。',
  },
};

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(text, href, className) {
  const anchor = node('a', text, className);
  anchor.href = href;
  return anchor;
}

function resultRow({record, info, area}, copy, formatter) {
  const row = node('tr');
  const series = node('th');
  const volume = node('td');
  const title = node('strong', record.title);
  const sample = node('span', `${copy.sample}: `, 'research-fine');
  const paper = link(record.sample_title, record.sample_url);
  title.lang = paper.lang = 'en';
  series.scope = 'row';
  series.append(`${info.abbr} · ${record.year}`, node('br'), node('span', area, 'research-fine'), node('br'),
    link(copy.series, info.index_url, 'research-fine'));
  sample.append(paper);
  volume.append(title, node('br'), link(copy.contents, record.toc_url), ' · ', link(copy.volume, record.volume_url), node('br'), sample);
  row.append(series, volume, node('td', formatter.format(record.indexed_count)));
  return row;
}

async function enhance(root) {
  const zh = document.documentElement.lang === 'zh-CN';
  const locale = zh ? 'zh' : 'en';
  const copy = COPY[locale];
  const format = new Intl.NumberFormat(zh ? 'zh-CN' : 'en');
  const get = (name) => root.querySelector(`[data-${name}]`);
  const status = get('proceedings-status');
  let index;
  try {
    index = snapshotIndex(await fetchJson(root.dataset.snapshot, { timeout: null }), locale);
  } catch {
    status.hidden = false;
    status.textContent = copy.loadFailed;
    return;
  }

  snapshotQuery({
    name: 'kannmu_conference_proceedings_search', description: 'Find indexed DBLP computer science conference proceedings by series, year, area or keyword.',
    params: { query: text(120), series: choice(index.series.keys()), year: { type: 'integer', enum: [...index.years].map(Number) }, area: choice(index.areas.keys()) },
    fields: { series: 55, acronym: 45, year: 'integer', area: 80, title: 180, indexedPaperCount: 'integer', contentsUrl: 220, volumeUrl: 220 },
    select: ({ query = '', year, series, area }) => filterRecords(index, { q: query, year: year == null ? '' : String(year), series, area }),
    row: ({ record, info, area }) => ({ series: info.id, acronym: info.abbr, year: record.year, area, title: record.title,
      indexedPaperCount: record.indexed_count, contentsUrl: record.toc_url, volumeUrl: record.volume_url }),
  });
  const form = get('proceedings-form');
  const fields = Object.fromEntries(FIELDS.map((name) => [name, form.elements.namedItem(name)]));
  const language = document.querySelector('[data-tool-language]');
  const languageURL = language?.href;
  const rows = get('proceedings-rows');
  const moreWrap = get('proceedings-more-wrap');
  const shareFeedback = createCopyFeedback({ status: get('share-status'), field: get('share-link') });
  let filters;
  let matches = [];
  let shown = 0;

  for (const [value, {abbr, title}] of index.series) fields.series.add(new Option(`${abbr} · ${title}`, value));
  for (const year of [...index.years].sort((a, b) => Number(b) - Number(a))) fields.year.add(new Option(year, year));
  for (const [value, area] of index.areas) fields.area.add(new Option(area[locale], value));

  function appendPage() {
    const start = shown;
    shown = Math.min(start + PAGE_SIZE, matches.length);
    const entries = matches.slice(start, shown).map((item) => resultRow(item, copy, format));
    rows.append(...entries);
    status.textContent = matches.length ? copy.shown(format.format(shown), format.format(matches.length), matches.length === 1) : copy.empty;
    moreWrap.hidden = shown >= matches.length;
    return entries[0]?.querySelector('a');
  }

  function render() {
    if (language && languageURL) language.href = filterURL(languageURL, filters).href;
    shareFeedback.reset();
    matches = filterRecords(index, filters);
    shown = 0;
    rows.replaceChildren();
    appendPage();
  }

  function restore() {
    filters = readFilters(new URLSearchParams(window.location.search), index);
    for (const name of FIELDS) fields[name].value = filters[name];
    render();
  }

  function update() {
    filters = Object.fromEntries(FIELDS.map((name) => [name, fields[name].value]));
    const url = filterURL(window.location.href, filters);
    if (window.location.href !== url.href) history.replaceState(history.state, '', url);
    render();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    update();
  });
  fields.q.addEventListener('input', update);
  for (const name of FIELDS.slice(1)) fields[name].addEventListener('change', update);
  window.addEventListener('popstate', restore);
  get('reset').addEventListener('click', () => {
    form.reset();
    update();
    fields.q.focus();
  });
  get('proceedings-more').addEventListener('click', () => appendPage()?.focus());
  get('share').addEventListener('click', () => {
    shareFeedback.copy(filterURL(window.location.href, filters).href);
  });

  form.hidden = get('proceedings-actions').hidden = status.hidden = false;
  get('preview-caption').hidden = true;
  restore();
}

const root = typeof document === 'undefined' ? null : document.querySelector('[data-proceedings]');
if (root) enhance(root);
