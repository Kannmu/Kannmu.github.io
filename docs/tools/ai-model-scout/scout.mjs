import { downloadFile } from '../shared/runtime.js';
import { serializeCsv } from '../shared/csv-export.mjs';
import { choice, integer, snapshotQuery, text } from '../shared/data-query.mjs';
import { csvCell, defaults, gaps, outdated, rankModels, settings, updateQuery, views } from './ranking.mjs';

const root = document.querySelector('[data-model-scout]');
const by = (attr) => root.querySelector(`[data-${attr}]`);
const loc = JSON.parse(document.querySelector('#ab-locales').textContent);
const say = (key, values = {}) => loc.text[key].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
const language = document.documentElement.lang;
const number = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
const rating = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 4 });
const pageSize = 18;

async function load() {
  const response = await fetch(root.dataset.url, { cache: 'no-cache', signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`Snapshot unavailable: ${response.status}`);
  const snapshot = await response.json();
  if (snapshot?.version !== 1 || !snapshot.dates || !Array.isArray(snapshot.models) || !snapshot.models.length) {
    throw new Error('Unsupported model ranking snapshot');
  }
  mount(snapshot);
}

function mount(snapshot) {
  snapshotQuery({
    name: 'kannmu_ai_model_scout_rank', description: 'Rank models by public writing or coding scores, or compare estimated API cost above a coding-score threshold.',
    params: { view: choice(views), query: text(80),
      inputThousands: { ...integer(1, 1000), description: 'Thousands of input tokens per task (default 10).' },
      outputThousands: { ...integer(1, 1000), description: 'Thousands of output tokens per task (default 2).' },
      codingGap: { type: 'integer', enum: gaps, description: 'Maximum coding-score points below the best model in value mode (default 8).' } },
    fields: { id: 150, name: 140, maker: 80, rank: 'integer', writingRating: 'number', codingScore: 'number',
      estimatedUsdPer100Tasks: 'number', inputUsdPerMillion: 'number', outputUsdPerMillion: 'number' },
    metadata: { writingDate: 32, codingDate: 32, pricingDate: 32 },
    context: () => ({ writingDate: snapshot.dates.writing, codingDate: snapshot.dates.coding, pricingDate: snapshot.dates.pricing }),
    select: ({ view = defaults.view, query = '', inputThousands = defaults.input, outputThousands = defaults.output, codingGap = defaults.gap }) =>
      rankModels(snapshot.models, { view, q: query.trim(), input: inputThousands, output: outputThousands, gap: codingGap }).rows,
    row: ({ model, rank, cost }) => ({ id: model.id, name: model.name, maker: model.maker, rank, writingRating: model.writing?.rating,
      codingScore: model.codingScore, estimatedUsdPer100Tasks: cost, inputUsdPerMillion: model.price?.input, outputUsdPerMillion: model.price?.output }),
  });
  const current = settings(new URLSearchParams(location.search));
  const modeButtons = [...root.querySelectorAll('[data-mode]')];
  const languageLink = document.querySelector('[data-tool-language]');
  const defaultLanguageUrl = languageLink.href;
  const search = by('search');
  const input = by('input');
  const output = by('output');
  const gap = by('gap');
  const dialog = by('detail');
  const resultMessage = by('result');
  const empty = by('empty');
  const more = by('more');
  const exportButton = by('export');
  const resultBody = by('results');
  const rowTemplate = document.querySelector('#ab-row');
  const headings = [...root.querySelectorAll('th[data-sort]')];
  let limit = pageSize;
  let ranked = [];

  function reflectAddress() {
    const url = new URL(location.href);
    updateQuery(url.searchParams, current);
    if (url.href !== location.href) history.replaceState(null, '', url);
    const alt = new URL(defaultLanguageUrl);
    updateQuery(alt.searchParams, current);
    alt.hash = url.hash;
    languageLink.href = alt.href;
  }

  function addDetail(label, description, href) {
    const term = document.createElement('dt');
    if (href) {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      term.append(link);
    } else term.textContent = label;
    const detail = document.createElement('dd');
    detail.textContent = description;
    by('detail-body').append(term, detail);
  }

  function openDetail(model) {
    by('detail-name').textContent = model.name;
    by('detail-body').replaceChildren();
    addDetail(loc.variant, model.id);
    for (const [axis, [label, href]] of Object.entries(loc.sources)) {
      const score = model[axis];
      const description = score ? `${number.format(score.rating)} · ${loc.range} ${number.format(score.low)}–${number.format(score.high)} · ${loc.votes}: ${number.format(score.votes)} · ${snapshot.dates[axis]}` : say('noMatch');
      addDetail(label, description, href);
    }
    if (model.price) {
      addDetail(loc.inputRate, money.format(model.price.input));
      addDetail(loc.outputRate, money.format(model.price.output));
      const [provider, ...name] = model.price.slug.split('/').map(encodeURIComponent);
      addDetail(say('fetchPrice'), `${model.price.slug} · ${snapshot.dates.pricing}`, `https://github.com/anomalyco/models.dev/blob/dev/providers/${provider}/models/${name.join('/')}.toml`);
    }
    dialog.showModal();
  }

  function metric(cell, value, formatter) {
    if (value !== null) cell.textContent = formatter.format(value);
    else {
      const dash = document.createElement('span');
      dash.className = 'ab-na';
      dash.textContent = '–';
      dash.setAttribute('aria-label', loc.noData);
      cell.replaceChildren(dash);
    }
  }

  function buildRow({ model, rank, cost }) {
    const row = rowTemplate.content.cloneNode(true);
    const cell = (name) => row.querySelector(`[data-cell="${name}"]`);
    cell('rank').textContent = rank;
    cell('name').textContent = model.name;
    cell('name').addEventListener('click', () => openDetail(model));
    cell('maker').textContent = model.maker;
    const writingCell = cell('writing');
    metric(writingCell, model.writing?.rating ?? null, rating);
    if (model.writing && current.view === 'writing') {
      const track = document.createElement('span');
      const fill = document.createElement('span');
      track.className = 'ab-score-track';
      track.setAttribute('aria-hidden', 'true');
      fill.style.setProperty('--score', `${model.writing.percentile}%`);
      track.append(fill);
      writingCell.append(track);
    }
    metric(cell('coding'), model.codingScore, rating);
    metric(cell('cost'), cost, money);
    return row;
  }

  function render(reset = true) {
    if (reset) limit = pageSize;
    const { rows, cutoff, eligible } = rankModels(snapshot.models, current);
    ranked = rows;
    modeButtons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.mode === current.view)));
    headings.forEach((header) => {
      if (header.dataset.sort === current.view) header.setAttribute('aria-sort', current.view === 'value' ? 'ascending' : 'descending');
      else header.removeAttribute('aria-sort');
    });
    by('workload').hidden = current.view !== 'value';
    by('token-help').hidden = current.view !== 'value';
    const basis = say('costBasis', { input: number.format(current.input), output: number.format(current.output) });
    by('context').textContent = current.view === 'value' ? `${basis} ${say('floor', { min: number.format(cutoff) })}` : basis;
    resultMessage.textContent = say('shown', { shown: Math.min(limit, rows.length), total: rows.length });
    const items = document.createDocumentFragment();
    rows.slice(reset ? 0 : resultBody.rows.length, limit).forEach((row) => items.append(buildRow(row)));
    if (reset) resultBody.replaceChildren(items);
    else resultBody.append(items);
    empty.hidden = rows.length !== 0;
    if (!rows.length) empty.textContent = say(current.view === 'value' && !eligible ? 'valueEmpty' : 'empty');
    const remaining = rows.length - limit;
    more.hidden = remaining <= 0;
    if (remaining > 0) more.textContent = say('more', { count: Math.min(remaining, pageSize) });
    const leader = (current.view === 'value' && !current.q ? rows : rankModels(snapshot.models, { ...current, view: 'value', q: '' }).rows)[0];
    by('value-stat').hidden = !leader;
    root.querySelector('[data-pick="value"]').hidden = !leader;
    by('value-empty').hidden = Boolean(leader);
    if (leader) {
      by('value-name').textContent = leader.model.name;
      by('value-price').textContent = money.format(leader.cost);
    }
    exportButton.disabled = !rows.length;
    reflectAddress();
  }

  if (outdated(snapshot.dates)) {
    by('stale').textContent = say('stale');
    by('stale').hidden = false;
  }
  search.value = current.q;
  input.value = current.input;
  output.value = current.output;
  gap.value = current.gap;
  const view = (mode) => { current.view = mode; render(); };
  modeButtons.forEach((button) => button.addEventListener('click', () => view(button.dataset.mode)));
  root.querySelectorAll('[data-pick]').forEach((link) => link.addEventListener('click', (event) => {
    if (!(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) {
      search.value = current.q = '';
      view(link.dataset.pick);
    }
  }));
  const searchModels = () => {
    const query = search.value.trim();
    if (query === current.q) return;
    current.q = query;
    render();
  };
  search.addEventListener('input', (event) => { if (!event.isComposing) searchModels(); });
  search.addEventListener('compositionend', searchModels);
  const reviseWorkload = () => {
    const params = new URLSearchParams({ in: input.value, out: output.value, gap: gap.value });
    ({ input: current.input, output: current.output, gap: current.gap } = settings(params));
    input.value = current.input;
    output.value = current.output;
    gap.value = current.gap;
    render();
  };
  [input, output, gap].forEach((field) => field.addEventListener('change', reviseWorkload));
  more.addEventListener('click', () => {
    const previous = resultBody.rows.length;
    limit += pageSize;
    render(false);
    resultBody.rows[previous]?.querySelector('button')?.focus({ preventScroll: true });
  });
  exportButton.addEventListener('click', () => {
    const headers = [loc.rank, loc.model, loc.variant, loc.writing, loc.coding, loc.cost];
    const lines = [headers, ...ranked.map(({ model, rank, cost }) => [rank, model.name, model.id, model.writing?.rating, model.codingScore, cost === null ? null : +cost.toFixed(6)])];
    downloadFile(serializeCsv(lines, { field: csvCell, bom: true }), `ai-model-scout-${current.view}.csv`, 'text/csv;charset=utf-8');
  });
  window.addEventListener('hashchange', reflectAddress);
  render();
  [by('controls'), resultMessage, exportButton].forEach((element) => { element.hidden = false; });
}

load().catch(() => {
  by('load-error').textContent = say('fallback');
  by('load-error').hidden = false;
});
