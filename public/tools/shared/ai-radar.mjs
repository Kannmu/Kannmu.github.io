import { createCopyFeedback } from './copy-feedback.mjs';
import { choice, snapshotQuery, text as textParam } from './data-query.mjs';
import { hasWebMCP } from './webmcp.mjs';

const limit = 160;
const directions = new Set(['asc', 'desc']);
const missing = (value) => value == null || value === '';
const text = (value) => value == null ? '' : String(value);
const facetParam = (key) => `f.${key}`;
const collator = (locale) => new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });

export function normalizeSearch(value, locale = 'en') {
  return text(value).normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase(locale);
}

export function facetValues(value, separator) {
  if (missing(value)) return [];
  if (separator !== '|') return [String(value)];
  return [...new Set(String(value).split('|').map((token) => token.trim()).filter(Boolean))];
}

export function buildFacetOptions(rows, facets, locale = 'en') {
  const compare = collator(locale).compare;
  return new Map(facets.map(({ key, separator }) => {
    const labels = new Map();
    for (const row of rows) {
      for (const raw of facetValues(row.cells[key], separator)) {
        const label = separator === '|'
          ? (row.tokenIndex ?? row.tokens)?.[key]?.get(raw)
          : row.display?.[key];
        if (!labels.has(raw)) labels.set(raw, label || raw);
      }
    }
    return [key, new Map([...labels].sort(([a, labelA], [b, labelB]) => compare(labelA, labelB) || compare(a, b)))];
  }));
}

export function filterRows(rows, state, facets, locale = 'en') {
  const terms = normalizeSearch(state.query, locale).trim().split(/\s+/u).filter(Boolean);
  const picked = facets.filter(({ key }) => state.filters.has(key));
  if (!terms.length && !picked.length) return rows;
  return rows.filter((row) => {
    for (const { key, separator } of picked) {
      const selected = state.filters.get(key);
      const value = row.cells[key];
      if (separator === '|') {
        if (!(row.tokenIndex?.[key]?.has(selected) ?? facetValues(value, separator).includes(selected))) return false;
      } else if (missing(value) || String(value) !== selected) return false;
    }
    if (!terms.length) return true;
    const searchable = row.searchable ?? normalizeSearch([row.id, ...Object.values(row.cells), ...Object.values(row.display ?? {})].join(' '), locale);
    return terms.every((term) => searchable.includes(term));
  });
}

function sortValue(row, { key, type }) {
  const raw = row.cells[key];
  if (missing(raw)) return null;
  if (type === 'number') return Number.isFinite(raw) ? raw : null;
  if (type === 'date') {
    const timestamp = Date.parse(raw);
    return Number.isFinite(timestamp) ? timestamp : null;
  }
  return text(row.display?.[key] || raw);
}

export function sortRows(rows, column, direction, locale = 'en') {
  if (!column || !directions.has(direction)) return rows;
  const compareText = collator(locale).compare;
  const ordered = rows.map((row) => ({ row, value: sortValue(row, column) }));
  ordered.sort(({ value: a }, { value: b }) => {
    if (a == null) return b == null ? 0 : 1;
    if (b == null) return -1;
    const order = column.type === 'text' ? compareText(a, b) : a - b;
    return direction === 'desc' ? -order : order;
  });
  return ordered.map(({ row }) => row);
}

export function nextSort(state, column) {
  const dir = state.sort === column.key && state.dir === 'asc' ? 'desc' : 'asc';
  return { ...state, sort: column.key, dir };
}

export function readQueryState(search, columns, options) {
  const params = new URLSearchParams(search);
  const query = text(params.get('q')).slice(0, limit);
  const rawSort = params.get('sort');
  const sort = columns.some(({ key }) => key === rawSort) ? rawSort : '';
  const rawDir = params.get('dir');
  const dir = sort && directions.has(rawDir) ? rawDir : 'asc';
  const filters = new Map();
  for (const [key, values] of options) {
    const picked = params.get(facetParam(key));
    if (values.has(picked)) filters.set(key, picked);
  }
  return { query, filters, sort, dir };
}

export function writeQueryState(search, state) {
  const params = new URLSearchParams(search);
  for (const key of new Set(params.keys())) {
    if (key === 'q' || key === 'sort' || key === 'dir' || key.startsWith('f.')) params.delete(key);
  }
  if (state.query.trim()) params.set('q', state.query.trim().slice(0, limit));
  for (const [key, value] of state.filters) if (!missing(value)) params.set(facetParam(key), value);
  if (state.sort) {
    params.set('sort', state.sort);
    params.set('dir', directions.has(state.dir) ? state.dir : 'asc');
  }
  return params.toString();
}

const copy = {
  en: {
    count: (n, total, format) => n === total ? `${format(n)} ${n === 1 ? 'row' : 'rows'}` : `${format(n)} of ${format(total)} rows`,
    noMatch: 'No rows match. Try changing your search or filters.',
    sortBy: (label) => `Sort by ${label}`,
  },
  'zh-CN': {
    count: (n, total, format) => n === total ? `${format(n)} 条记录` : `显示 ${format(n)} 条记录，共 ${format(total)} 条`,
    noMatch: '没有符合条件的记录。可以试着换个搜索词或调整筛选条件。',
    sortBy: (label) => `按${label}排序`,
  },
};

const radarTopics = {
  'model-license-trail': 'Hugging Face models and their linked base models, including declared licenses and access requirements',
  'gguf-size-planner': 'GGUF quantization variants, with total download sizes and shard counts',
  'browser-onnx-payload': 'ONNX download sizes for browser use, by model and data type (dtype)',
  'ai-modality-map': 'OpenRouter models, with supported input and output types (modalities), context lengths, and listed features',
  'ai-status-recovery': 'service provider incidents, with dates and reported recovery times',
  'ai-sdk-release-gap': 'stable Python and JavaScript SDK releases, with release dates and the gap in days',
  'ai-wheel-coverage': 'published Python wheels, with platform, architecture, and ABI tags',
  'evaluation-dataset-audit': 'benchmark datasets, with declared licenses, access requirements, and indexed row counts by split',
  'ai-review-visibility': 'DBLP links to conference papers and counts of papers with a DOI',
  'ai-doi-metadata': 'how often Crossref DOI records include ORCID, ROR, license links, and references for selected AI journals',
};

export function registerRadarQuery({ id, rows, columns, facets, options, locale, updatedAt }) {
  if (!Object.hasOwn(radarTopics, id) || !hasWebMCP()) return;
  const params = {
    query: textParam(limit, 'Enter search terms to find in the table. A row must match every term.'),
    sort: choice(columns.map(({ key }) => key), 'Table column to sort by.'),
    direction: choice(directions, 'Use asc for ascending order (the default) or desc for descending order.'),
  };
  for (const { key } of facets) {
    const values = [...options.get(key).keys()];
    if (!values.length) continue;
    params[key] = values.length <= 30
      ? choice(values, `Filter by an exact value for ${key}.`)
      : textParam(160, `Filter by an exact value for ${key}. Use a raw table value.`);
  }
  snapshotQuery({
    name: `kannmu_${id.replaceAll('-', '_')}_search`,
    description: `Search and sort the current public table. It shows ${radarTopics[id]}.`,
    params,
    fields: { id: 150, sourceUrl: 240, ...Object.fromEntries(columns.map(({ key, type }) => [key, type === 'number' ? 'number' : 150])) },
    metadata: { updatedAt: 32 }, context: () => ({ updatedAt }),
    select({ query, sort, direction = 'asc', ...input }) {
      const filters = new Map(facets.filter(({ key }) => Object.hasOwn(input, key)).map(({ key }) => [key, input[key]]));
      return sortRows(filterRows(rows, { query, filters }, facets, locale), columns.find(({ key }) => key === sort), direction, locale);
    },
    row: ({ id, sourceUrl, cells }) => ({ id, sourceUrl, ...cells }),
  });
}

function readRows(body, columns, facets, locale) {
  // Token combinations repeat across rows. Read their localized labels once
  // per combination, not once per cell or per keystroke.
  const labels = JSON.parse(body.dataset.radarLabels ?? '{}');
  const dictionaries = new Map(facets.filter(facet => facet.separator === '|').map(({ key }) => [key, new Map()]));
  return Array.from(body.querySelectorAll('tr[data-radar-row]'), (node) => {
    const id = node.dataset.radarRow;
    const cells = Object.create(null);
    const display = Object.create(null);
    const tokenIndex = Object.create(null);
    for (const [i, { key }] of columns.entries()) {
      const cell = node.cells[i];
      cells[key] = JSON.parse(cell.dataset.radarRaw);
      if (missing(cells[key])) continue;
      display[key] = cell.textContent.trim();
      const dictionary = dictionaries.get(key);
      if (!dictionary) continue;
      if (!dictionary.has(cells[key])) {
        const values = facetValues(cells[key], '|');
        dictionary.set(cells[key], new Map(values.map(value =>
          [value, Object.hasOwn(labels, value) ? labels[value] : value])));
      }
      tokenIndex[key] = dictionary.get(cells[key]);
    }
    const searchable = normalizeSearch([id, ...Object.values(cells), ...Object.values(display)].join(' '), locale);
    const sourceUrl = node.cells[0]?.querySelector('a')?.href;
    return { id, node, sourceUrl, cells, display, tokenIndex, searchable };
  });
}

function sortButton(header, label, icons, activate) {
  const button = document.createElement('button');
  const title = document.createElement('span');
  title.textContent = header.textContent.trim();
  button.type = 'button';
  button.className = 'ai-radar__sort';
  button.setAttribute('aria-label', label(title.textContent));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  svg.setAttribute('aria-hidden', 'true');
  glyph.setAttribute('href', `${icons}#chevron-down`);
  svg.append(glyph);
  button.append(title, svg);
  button.addEventListener('click', activate);
  header.replaceChildren(button);
}

function enhance(root) {
  const form = root.querySelector('[data-radar-form]');
  const search = form.querySelector('[data-radar-search]');
  const share = form.querySelector('[data-radar-share]');
  const shareField = form.querySelector('[data-radar-share-field]');
  const shareFeedback = createCopyFeedback({
    status: form.querySelector('[data-radar-share-status]'),
    field: form.querySelector('[data-radar-share-url]'),
    reveal: shareField,
    clearAfter: 2400,
  });
  const alternate = document.querySelector('[data-tool-language]');
  const count = root.querySelector('[data-radar-count]');
  const body = root.querySelector('[data-radar-body]');
  const empty = root.querySelector('[data-radar-empty]');
  const locale = document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en';
  const labels = copy[locale];
  const formatter = new Intl.NumberFormat(locale);
  const columns = Array.from(root.querySelectorAll('th[data-radar-key]'), (header) => ({
    key: header.dataset.radarKey, type: header.dataset.radarType, header,
  }));
  const facets = Array.from(form.querySelectorAll('[data-radar-filter]'), (select) => ({
    key: select.dataset.radarFilter, separator: select.dataset.radarSeparator, select,
  }));
  // Use the indexed HTML and its raw cell values together; no extra fetch or reconstruction.
  const rows = readRows(body, columns, facets, locale);
  if (!rows.length || !columns.length) return;
  const options = buildFacetOptions(rows, facets, locale);
  registerRadarQuery({ id: root.dataset.radarTool, rows, columns, facets, options, locale,
    updatedAt: root.querySelector('.ai-radar__updated time')?.dateTime,
  });
  for (const { key, select } of facets) {
    for (const [value, label] of options.get(key)) select.add(new Option(label, value));
    if (!options.get(key).size) select.disabled = true;
  }
  let state = readQueryState(location.search, columns, options);
  let previousSort = '';
  let urlTimer;

  function syncControls() {
    search.value = state.query;
    for (const { key, select } of facets) select.value = state.filters.get(key) ?? '';
  }

  function viewUrl(base = location.href) {
    const url = new URL(base, location.href);
    url.search = writeQueryState(url.search, state);
    return url;
  }

  function commitView() {
    clearTimeout(urlTimer);
    const url = viewUrl();
    if (url.href !== location.href) {
      try { history.replaceState(history.state, '', url); } catch { /* The explicit share link still works. */ }
    }
    return url;
  }

  function render() {
    const next = state.sort ? `${state.sort}:${state.dir}` : '';
    if (previousSort !== next) {
      const column = columns.find(({ key }) => key === state.sort);
      const order = sortRows(rows, column, state.dir, locale);
      for (const { key, header } of columns) {
        if (key === state.sort) header.setAttribute('aria-sort', state.dir === 'asc' ? 'ascending' : 'descending');
        else header.removeAttribute('aria-sort');
      }
      // A connected move retains the cell layout and focus across a sort.
      if (body.moveBefore) {
        let cursor = body.firstElementChild;
        for (const { node } of order) {
          if (node === cursor) cursor = cursor.nextElementSibling;
          else body.moveBefore(node, cursor);
        }
      } else {
        const fragment = document.createDocumentFragment();
        for (const { node } of order) fragment.append(node);
        body.append(fragment);
      }
      previousSort = next;
    }
    const visible = filterRows(rows, state, facets, locale);
    // Filtering preserves source order even when the displayed table is sorted.
    let index = 0;
    for (const row of rows) {
      const hidden = visible[index] !== row;
      if (!hidden) index++;
      if (row.node.hidden !== hidden) row.node.hidden = hidden;
    }
    empty.hidden = visible.length !== 0;
    const summary = labels.count(visible.length, rows.length, formatter.format);
    if (count.textContent !== summary) count.textContent = summary;
    if (alternate) alternate.href = viewUrl(alternate.href).href;
    shareFeedback.reset(shareField.hidden ? undefined : { manualValue: viewUrl().href });
  }

  empty.textContent = labels.noMatch;
  for (const column of columns) {
    sortButton(column.header, labels.sortBy, root.dataset.radarIcons, () => {
      state = nextSort(state, column);
      render();
      commitView();
    });
  }
  form.addEventListener('submit', (event) => { event.preventDefault(); commitView(); });
  function updateSearch(event) {
    if (event.isComposing || state.query === search.value) return;
    state.query = search.value;
    render();
    clearTimeout(urlTimer);
    urlTimer = setTimeout(commitView, 140);
  }
  search.addEventListener('input', updateSearch);
  search.addEventListener('compositionend', updateSearch);
  for (const { key, select } of facets) {
    select.addEventListener('change', () => {
      if (select.value) state.filters.set(key, select.value);
      else state.filters.delete(key);
      render();
      commitView();
    });
  }
  form.querySelector('[data-radar-reset]').addEventListener('click', () => {
    state = readQueryState('', columns, options);
    shareFeedback.reset();
    syncControls();
    render();
    commitView();
  });
  share.addEventListener('click', () => shareFeedback.copy(commitView().href));
  window.addEventListener('popstate', () => {
    clearTimeout(urlTimer);
    state = readQueryState(location.search, columns, options);
    syncControls();
    render();
  });
  syncControls();
  render();
  form.hidden = false;
}

if (typeof document !== 'undefined') document.querySelectorAll('[data-ai-radar]').forEach(enhance);
