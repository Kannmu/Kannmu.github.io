import { snapshotQuery, text as textParam } from '../shared/data-query.mjs';

const SLOT_COUNT = 3;
const SVG = 'http://www.w3.org/2000/svg';

const searchKey = (text) => text.toLowerCase().normalize('NFKD').replace(/[^\p{Letter}\p{Number}]/gu, '');

export function matchesJournal(journal, query) {
  const key = searchKey(query);
  return !key || [journal.title, ...journal.aliases, ...journal.issns].some((value) => searchKey(value).includes(key));
}

export function selectJournal(selection, index, code) {
  if (index < 0 || index >= SLOT_COUNT || (!code && index < 2) || (code && selection.some((item, slot) => item === code && slot !== index))) {
    return selection;
  }
  return selection.map((item, slot) => slot === index ? code : item);
}

export function publicationRows(years, journals, range) {
  const start = Math.max(0, years.length - range);
  return years.slice(start).map((year, offset) => ({ year, counts: journals.map(({ counts }) => counts[start + offset]) }));
}

export function isSnapshot(data) {
  if (data?.schema_version !== 1 || data.tool_id !== 'journal-output-trends' || !Array.isArray(data.years) ||
      data.years.length < SLOT_COUNT || !data.years.every((year, index, years) => Number.isInteger(year) && (!index || year === years[index - 1] + 1)) ||
      !Array.isArray(data.journals) || data.journals.length !== data.record_count || !Array.isArray(data.default_journals) ||
      data.default_journals.length !== SLOT_COUNT) return false;
  const ids = new Set();
  for (const row of data.journals) {
    if (typeof row?.title !== 'string' || typeof row.query_issn !== 'string' || ids.has(row.query_issn) ||
        !Array.isArray(row.issns) || !row.issns.includes(row.query_issn) ||
        !Array.isArray(row.aliases) || ![...row.issns, ...row.aliases].every((value) => typeof value === 'string') ||
        !Array.isArray(row.counts) || row.counts.length !== data.years.length ||
        !row.counts.every((value) => value === null || (Number.isSafeInteger(value) && value >= 0))) return false;
    ids.add(row.query_issn);
  }
  return new Set(data.default_journals).size === SLOT_COUNT && data.default_journals.every((id) => ids.has(id));
}

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function svgNode(tag, attributes, text) {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderTable(table, journals, rows, text, format) {
  const heads = journals.map(({ title, query_issn }) => {
    const cell = element('th', undefined, { scope: 'col' });
    cell.append(element('span', title, { lang: 'en' }), element('br'),
      element('small', query_issn, { class: 'research-fine' }));
    return cell;
  });
  table.tHead.rows[0].replaceChildren(element('th', text.year, { scope: 'col' }), ...heads);
  table.tBodies[0].replaceChildren(...rows.map(({ year, counts }) => {
    const row = element('tr');
    row.append(element('th', year, { scope: 'row' }), ...counts.map((count) => element('td', count === null ? text.unknown : format.format(count))));
    return row;
  }));
}

function renderChart(target, journals, rows, format, dark) {
  const counts = rows.flatMap((row) => row.counts).filter((value) => value !== null);
  if (!counts.length) { target.hidden = true; return; }
  target.hidden = false;
  const width = Math.max(220, target.clientWidth);
  const height = 208;
  const originY = 181;
  const top = 15;
  const tickSize = Math.max(1, Math.ceil(Math.max(...counts, 1) / 4));
  const power = 10 ** Math.floor(Math.log10(tickSize));
  const step = [1, 2, 5, 10].map((factor) => factor * power).find((tick) => tick >= tickSize);
  const topValue = Math.max(step, Math.ceil(Math.max(...counts) / step) * step);
  const left = Math.max(36, format.format(topValue).length * 8 + 8);
  const colors = dark ? ['#87d8ac', '#88bdff', '#ffb679'] : ['#18734f', '#235ca2', '#a54a13'];
  const dashes = ['', '8 4', '2 4'];
  const x = (index) => left + (width - left - 20) * index / (rows.length - 1);
  const y = (value) => originY - (originY - top) * value / topValue;
  const chart = svgNode('svg', { viewBox: `0 0 ${width} ${height}` });
  chart.style.cssText = `display:block;width:100%;height:${height}px;`;
  const labelStyle = { fill: 'var(--kt-muted)', stroke: 'none', 'font-size': 12 };
  for (let tick = 0; tick <= topValue; tick += step) {
    chart.append(svgNode('line', { x1: left, x2: width - 12, y1: y(tick), y2: y(tick), stroke: 'var(--kt-line)', 'stroke-width': 1 }),
      svgNode('text', { ...labelStyle, x: left - 6, y: y(tick) + 4, 'text-anchor': 'end' }, format.format(tick)));
  }
  rows.forEach(({ year }, index) => {
    if (width < 350 && rows.length > 4 && index % 2 && index !== rows.length - 1) return;
    chart.append(svgNode('text', { ...labelStyle, x: x(index), y: height - 8, 'text-anchor': 'middle' }, year));
  });
  const legend = element('ul', undefined, { class: 'research-links research-fine' });
  journals.forEach(({ title }, slot) => {
    const color = colors[slot];
    let path = '';
    let adjacent = false;
    rows.forEach(({ counts: values }, index) => {
      const count = values[slot];
      if (count === null) { adjacent = false; return; }
      path += `${adjacent ? 'L' : 'M'}${x(index)},${y(count)} `;
      adjacent = true;
    });
    chart.append(svgNode('path', { d: path.trim(), fill: 'none', stroke: color, 'stroke-dasharray': dashes[slot], 'stroke-width': 2.3 }));
    rows.forEach(({ counts: values }, index) => {
      if (values[slot] !== null) chart.append(svgNode('circle', { cx: x(index), cy: y(values[slot]), r: 2.5, stroke: color, fill: 'var(--kt-panel)' }));
    });
    const name = element('li', undefined, { lang: 'en' });
    const key = svgNode('svg', { viewBox: '0 0 18 10' });
    key.style.cssText = 'height:10px;margin-inline-end:5px;';
    key.append(svgNode('line', { x1: 1, x2: 17, y1: 5, y2: 5, stroke: color, 'stroke-dasharray': dashes[slot], 'stroke-width': 2 }));
    name.append(key, document.createTextNode(title));
    legend.append(name);
  });
  target.replaceChildren(chart, legend);
}

function mount(root, data) {
  const zh = document.documentElement.lang === 'zh-CN';
  const text = zh ? {
    year: '出版年', unknown: '未知', none: '不选第三本', noResults: '未找到匹配的期刊', results: (n) => `${n} 本匹配期刊`,
    summary: (n, first, last) => `对比 ${n} 本期刊 · ${first}–${last} 年`,
  } : {
    year: 'Publication year', unknown: 'Unknown', none: 'No third journal', noResults: 'No journals match this search',
    results: (n) => `${n} matching ${n === 1 ? 'journal' : 'journals'}`,
    summary: (n, first, last) => `Comparing ${n} journals · ${first}–${last}`,
  };
  const table = root.querySelector('[data-jt-table]');
  const chart = root.querySelector('[data-jt-chart]');
  const controls = root.querySelector('[data-jt-controls]');
  const search = root.querySelector('#jt-search');
  const selects = [...root.querySelectorAll('[data-jt-journal]')];
  const status = root.querySelector('[data-jt-status]');
  const range = root.querySelector('#jt-range');
  const collator = new Intl.Collator('en', { sensitivity: 'base' });
  const list = [...data.journals].sort((a, b) => collator.compare(a.title, b.title));
  const lookup = new Map(list.map((row) => [row.query_issn, row]));
  const ranges = [...new Set([3, 5, data.years.length])].filter((value) => value <= data.years.length).sort((a, b) => a - b);
  snapshotQuery({
    name: 'kannmu_journal_output_trends_compare', description: 'Compare annual Crossref DOI article counts for selected journals by title, ISSN or field.',
    params: { query: textParam(140, 'Title, alias or ISSN. Omit to compare the three default journals.'),
      field: textParam(60, 'Exact subject field ID.'), years: { type: 'integer', enum: ranges } },
    fields: { year: 'integer', issn: 12, title: 160, field: 65, articleCount: 'integer' },
    select: ({ query = '', field, years = data.years.length }) => {
      const journals = query || field ? list.filter((item) => (!field || item.field === field) && matchesJournal(item, query))
        : data.default_journals.map((id) => lookup.get(id));
      return publicationRows(data.years, journals, years).flatMap(({ year, counts }) => journals.map((item, i) =>
        ({ year, issn: item.query_issn, title: item.title, field: item.field, articleCount: counts[i] })));
    },
  });
  const fieldNames = new Map(data.fields?.map((field) => [field.id, field[zh ? 'zh' : 'en']]));
  const format = new Intl.NumberFormat(zh ? 'zh-CN' : 'en');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let selection = [...data.default_journals];
  let plottedJournals;
  let plottedRows;

  function populateJournals() {
    const results = list.filter((row) => matchesJournal(row, search.value));
    selects.forEach((select, index) => {
      const current = selection[index];
      const inOtherSlot = new Set(selection.filter((_, slot) => slot !== index));
      const options = results.filter((row) => !inOtherSlot.has(row.query_issn));
      if (current && !options.some((row) => row.query_issn === current)) options.unshift(lookup.get(current));
      const groupByField = new Map();
      for (const row of options) {
        if (!groupByField.has(row.field)) groupByField.set(row.field, element('optgroup', undefined, { label: fieldNames.get(row.field) ?? row.field }));
        groupByField.get(row.field).append(element('option', `${row.title} (${row.query_issn})`, { value: row.query_issn, lang: 'en' }));
      }
      select.replaceChildren(...(index === 2 ? [element('option', text.none, { value: '' })] : []), ...groupByField.values());
      select.value = current;
    });
    return results.length;
  }

  const drawChart = () => renderChart(chart, plottedJournals, plottedRows, format, dark.matches);
  let drawnWidth;
  function redrawChart() {
    drawChart();
    drawnWidth = chart.clientWidth;
  }
  function redraw() {
    plottedJournals = selection.filter(Boolean).map((code) => lookup.get(code));
    plottedRows = publicationRows(data.years, plottedJournals, Number(range.value));
    renderTable(table, plottedJournals, plottedRows, text, format);
    redrawChart();
    status.textContent = text.summary(plottedJournals.length, plottedRows[0].year, plottedRows.at(-1).year);
  }

  for (const length of ranges) {
    range.append(element('option', `${data.years.at(-length)}–${data.years.at(-1)}`, { value: length }));
  }
  range.value = String(data.years.length);
  populateJournals();
  redraw();
  controls.hidden = false;
  search.addEventListener('input', () => {
    const count = populateJournals();
    status.textContent = count ? text.results(count) : text.noResults;
  });
  selects.forEach((select, index) => select.addEventListener('change', () => {
    selection = selectJournal(selection, index, select.value);
    search.value = '';
    populateJournals();
    redraw();
  }));
  range.addEventListener('change', redraw);
  dark.addEventListener('change', redrawChart);
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => {
      if (chart.clientWidth !== drawnWidth) redrawChart();
    }).observe(chart);
  }
}

async function enhance(root) {
  try {
    const response = await fetch(root.dataset.snapshotUrl);
    if (!response.ok) throw new Error(`Snapshot load: ${response.status}`);
    const data = await response.json();
    if (!isSnapshot(data)) throw new Error('Invalid snapshot');
    mount(root, data);
  } catch {
    root.querySelector('[data-jt-fallback]').hidden = false;
  }
}

if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-journal-trends]').forEach(enhance);
}
