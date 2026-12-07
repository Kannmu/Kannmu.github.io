import { boolean, choice, snapshotQuery, text } from '../shared/data-query.mjs';
import { fetchJson } from '../../js/fetch-json.mjs';
import { downloadFile } from '../shared/runtime.js';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';
import { MARKETS, currencyFor, historyFor, modelMatch, observations, priceStatus, quoteResult } from './logic.js';

const root = document.querySelector('#camera-tool');
const $ = (selector) => root.querySelector(selector);
const $$ = (selector) => [...root.querySelectorAll(selector)];
const t = JSON.parse(document.querySelector('#cp-labels').textContent);
const catalog = JSON.parse(document.querySelector('#cp-catalog').textContent);
const models = catalog.brands.flatMap((brand) => brand.models.map((model) => ({ ...model, brandId: brand.id, brand: brand.name, zh: brand.zh })));
const modelIds = new Map(models.map((model) => [model.id, model]));
const isZh = document.documentElement.lang === 'zh-CN';
const locale = isZh ? 'zh-CN' : 'en-US';
const sourceLabels = { soldcomps: t.soldcomps, retro: t.retro, film: t.filmSource, xianyu: t.partner };
const dateFormat = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric', month: 'short', day: 'numeric' });
const tickDate = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'short', day: 'numeric' });
const number = new Intl.NumberFormat(locale);
const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
const currencies = Object.fromEntries(['CNY', 'USD'].map((code) => [code, new Intl.NumberFormat(locale, { style: 'currency', currency: code, minimumFractionDigits: 0 })]));
const day = 86_400_000;
const fullName = (model) => `${isZh ? model.zh : model.brand} ${model.name}`;
const money = (value, market) => currencies[currencyFor(market)].format(value);
const period = (row) => `${dateFormat.format(Date.parse(row.start))} – ${dateFormat.format(Date.parse(row.end))}`;
const dateNode = (value) => Object.assign(node('time', dateFormat.format(Date.parse(value))), { dateTime: value });

function node(name, text, className) {
  const element = document.createElement(name);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function link(text, href) {
  return Object.assign(node('a', text), { href });
}

function metric(name, value) {
  const card = node('div');
  const detail = node('dd');
  detail.append(value);
  card.append(node('dt', name), detail);
  return card;
}

async function start() {
  const data = await fetchJson(new Request(root.dataset.marketUrl, { cache: 'no-cache' }), { timeout: 12_000 });
  if (data.schema !== 1 || !data.archive?.series || !data.models || !data.sources) throw new Error('Invalid price data');

  const params = new URLSearchParams(location.search);
  const requestedMarket = params.get('market');
  const availableChinaMarket = isZh && data.sources.xianyu?.status === 'ok' &&
    ['cn-sold', 'cn-ask'].find((segment) => models.some((model) => observations(data, model.id, segment).length));
  let market = MARKETS.includes(requestedMarket) ? requestedMarket : availableChinaMarket || root.dataset.initialMarket;
  let model = modelIds.get(params.get('model')) || (availableChinaMarket && market === availableChinaMarket && models.find((item) => observations(data, item.id, market).length)) || modelIds.get(root.dataset.initialModel);
  let windowDays = 0;
  let Chart;
  let chart;
  let chartRequested = false;
  let chartFailed = false;
  let history = [];
  const chartWrap = $('[data-chart-wrap]');
  const canvas = $('[data-chart]');
  const chartObserver = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => { if (entry.isIntersecting) loadChart(); }, { rootMargin: '200px 0px' })
    : null;
  chartObserver?.observe(chartWrap);
  const search = $('#cp-search');
  const brand = $('#cp-brand');
  const format = $('#cp-type');
  const covered = $('#cp-covered-only');
  const quote = $('#cp-quote');
  const list = $('[data-model-list]');
  const copyButton = $('[data-copy]');
  const shareFeedback = createCopyFeedback({
    status: $('[data-copy-status]'), field: $('[data-copy-field]'), copied: t.copied, clearAfter: 2400,
  });
  const coverage = new Map();
  const coveredInMarket = (item, segment) => {
    if (!coverage.has(segment)) coverage.set(segment, new Set(models.filter((model) => observations(data, model.id, segment).length).map((model) => model.id)));
    return coverage.get(segment).has(item.id);
  };
  const searchModels = ({ query = '', brand = '', type = '', coveredOnly = false, market: segment }) => models
    .map((item) => ({ item, rank: modelMatch(item, query), priced: coveredInMarket(item, segment) }))
    .filter(({ item, rank, priced }) => rank && (!brand || item.brandId === brand) && (!type || item.type === type) && (!coveredOnly || priced))
    .sort((a, b) => b.rank - a.rank || Number(b.priced) - Number(a.priced) || (a.item.featured ?? 999) - (b.item.featured ?? 999));
  snapshotQuery({
    name: 'kannmu_camera_prices_search', description: 'Look up published used camera price observations by model, brand and market segment.',
    params: { query: text(), market: choice(MARKETS), brand: choice(catalog.brands.map(({ id }) => id)),
      type: choice(new Set(models.map((item) => item.type))), coveredOnly: boolean },
    fields: { id: 75, model: 120, type: 30, market: 20, currency: 3, status: 20, date: 10, sampleCount: 'integer',
      low: 'number', median: 'number', high: 'number', archiveAskingMean: 'number', source: 50, sourceUrl: 220 },
    select: ({ market = 'us-sold', ...input }) => searchModels({ ...input, market }).map(({ item }) => ({ item, market })),
    row: ({ item, market }) => {
      const rows = observations(data, item.id, market);
      const archive = market === 'cn-archive';
      const latest = archive ? null : rows.at(-1);
      return { ...latest, id: item.id, model: fullName(item), type: item.type, market, currency: currencyFor(market),
        status: rows.length ? priceStatus(latest, market) : 'missing', date: rows.length && archive ? data.archive.asOf : latest?.date,
        sampleCount: archive ? rows.length : latest?.count, archiveAskingMean: archive ? rows.at(-1) : null,
        sourceUrl: data.sourceInfo[latest?.source]?.url };
    },
  });

  function refreshUrl() {
    const current = new URL(location.href);
    current.searchParams.set('model', model.id);
    current.searchParams.set('market', market);
    historyReplace(current);
    for (const localeLink of document.querySelectorAll('[data-tool-language]')) {
      const localeUrl = new URL(localeLink.href);
      localeUrl.searchParams.set('model', model.id);
      localeUrl.searchParams.set('market', market);
      localeLink.href = localeUrl.href;
    }
  }

  function renderList(restoreFocus = false) {
    const results = searchModels({ query: search.value, brand: brand.value, type: format.value, coveredOnly: covered.checked, market });
    $('[data-model-count]').textContent = t.countModels.replace('{n}', number.format(results.length));
    $('[data-clear-filters]').hidden = !(search.value || brand.value || format.value || covered.checked);
    const fragment = document.createDocumentFragment();
    let selected;
    for (const { item, priced } of results) {
      const button = node('button', undefined, 'cp-model-option');
      button.type = 'button';
      button.tabIndex = -1;
      button.dataset.model = item.id;
      button.setAttribute('role', 'option');
      button.setAttribute('aria-selected', String(item === model));
      button.append(node('span', fullName(item)), node('small', priced ? t.withData : t.withoutData, priced ? 'cp-has-data' : ''));
      fragment.append(button);
      if (item === model) selected = button;
    }
    const active = selected || fragment.firstElementChild;
    if (active) active.tabIndex = 0;
    else fragment.append(node('p', t.noneFound, 'cp-empty-list'));
    list.replaceChildren(fragment);
    if (restoreFocus && selected) selected.focus({ preventScroll: true });
  }

  function displaySource(row, archive, rows) {
    const wrapper = $('[data-provenance]');
    wrapper.replaceChildren();
    if (archive) {
      wrapper.append(node('p', rows.length ? t.archiveValue : t.noArchive));
      return;
    }
    if (!row) {
      wrapper.append(node('p', market.startsWith('cn-') && data.sources.xianyu?.status !== 'ok' ? t.noChina : t.noData));
      return;
    }
    const stamp = node('p');
    stamp.append(link(sourceLabels[row.source], data.sourceInfo[row.source].url), ` · ${t.checked}: `, dateNode(row.date), ` · ${t.scope[row.scope]}`);
    wrapper.append(stamp);
    if (row.start && row.end) wrapper.append(node('p', `${market === 'cn-ask' ? t.askWindow : t.endWindow}: ${period(row)}`));
    if (data.sources[row.source]?.status === 'unavailable') wrapper.append(node('p', t.failed, 'cp-source-warning'));
  }

  function renderQuote(row) {
    const verdict = $('[data-verdict]');
    const result = quoteResult(quote.value.trim(), row, market);
    const tips = { empty: t.offerEmpty, invalid: t.invalidPrice, missing: t.noQuote, archived: t.archiveQuote, small: t.smallQuote, stale: t.staleQuote, mixed: t.mixedQuote };
    const labels = { below: t.verdictBelow, within: t.verdictWithin, above: t.verdictAbove };
    const enabled = priceStatus(row, market) === 'fresh';
    $('[data-quote-field]').hidden = !enabled;
    $('[data-quote-currency]').textContent = currencyFor(market);
    quote.setAttribute('aria-invalid', String(result.status === 'invalid'));
    verdict.dataset.tone = result.status;
    verdict.replaceChildren();
    if (labels[result.status]) {
      verdict.append(node('strong', labels[result.status]));
      if (result.delta !== null) verdict.append(node('span', t.delta.replace('{pct}', percent.format(result.delta))));
    } else verdict.append(node('span', tips[result.status]));
  }

  function hideUnavailableChart() {
    chartFailed = true;
    chartWrap.hidden = true;
  }

  async function loadChart() {
    if (chartRequested || !history.length) return;
    chartRequested = true;
    chartObserver?.disconnect();
    try {
      // The bundled Chart.js UMD entry installs its constructor on globalThis.
      await import('../../assets/vendor/chart/chart.umd.min.js');
      if (typeof globalThis.Chart !== 'function') throw new Error('Chart.js is unavailable');
      Chart = globalThis.Chart;
      renderChart();
    } catch { hideUnavailableChart(); }
  }

  function renderChart() {
    chart?.destroy();
    chart = undefined;
    // Keep the existing chart height while loading without exposing an empty canvas.
    chartWrap.hidden = !history.length || chartFailed;
    if (chartWrap.hidden) return;
    if (!Chart) {
      if (!chartObserver) loadChart();
      return;
    }
    canvas.hidden = false;
    try { chart = plot(history, market === 'cn-archive'); }
    catch { hideUnavailableChart(); }
  }

  function plot(rows, archive) {
    const style = getComputedStyle(chartWrap);
    const color = (key) => style.getPropertyValue(key).trim();
    const mint = color('--cp-chart');
    const xs = rows.map((row, i) => archive ? i + 1 : Date.parse(row.date));
    const series = (key) => rows.map((row, i) => ({ x: xs[i], y: archive ? row : row[key] ?? null }));
    const median = market === 'cn-ask' ? t.askingMedian : t.median;
    const line = { borderWidth: 2, tension: 0, pointRadius: xs.length > 18 ? 0 : 3, pointHoverRadius: 5, parsing: false };
    const datasets = archive ? [{ ...line, label: t.archiveValue, data: series(), borderColor: mint, backgroundColor: mint }] : [
      { ...line, label: t.lower, data: series('low'), borderColor: color('--cp-range'), backgroundColor: color('--cp-range') },
      { ...line, label: t.upper, data: series('high'), borderColor: color('--cp-range'), backgroundColor: color('--cp-fill'), fill: '-1' },
      ...(rows.some((row) => row.median !== undefined) ? [{ ...line, label: median, data: series('median'), borderColor: mint, backgroundColor: mint }] : []),
    ];
    return new Chart(canvas, {
      type: 'line', data: { datasets },
      options: {
        responsive: true, maintainAspectRatio: false, animation: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: {
          x: { type: 'linear', min: xs.length === 1 ? xs[0] - (archive ? 1 : 3 * day) : undefined,
            max: xs.length === 1 ? xs[0] + (archive ? 1 : 3 * day) : undefined,
            grid: { display: false },
            afterBuildTicks(scale) {
              const count = Math.min(xs.length, 5);
              scale.ticks = [...new Set(Array.from({ length: count }, (_, index) => xs[Math.round(index * (xs.length - 1) / Math.max(count - 1, 1))]))].map((value) => ({ value }));
            },
            ticks: { color: color('--kt-muted'), maxRotation: 0, callback: (value) => archive ? value : tickDate.format(value) } },
          y: { grace: '12%', ticks: { maxTicksLimit: 5, color: color('--kt-muted'), callback: (value) => money(value, market) }, grid: { color: color('--kt-line') } },
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { title: ([item]) => archive ? `${t.sample} ${item.parsed.x}` : dateFormat.format(item.parsed.x), label: (item) => `${item.dataset.label}: ${money(item.parsed.y, market)}` } },
        },
      },
      plugins: [{
        id: 'single-snapshot-range',
        beforeDatasetsDraw(instance) {
          if (archive || rows.length !== 1) return;
          const { ctx, scales: { x, y } } = instance;
          const position = x.getPixelForValue(xs[0]);
          const min = y.getPixelForValue(rows[0].low);
          const max = y.getPixelForValue(rows[0].high);
          ctx.save();
          ctx.beginPath(); ctx.moveTo(position, min); ctx.lineTo(position, max);
          ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.strokeStyle = color('--cp-fill'); ctx.stroke();
          ctx.restore();
        },
      }],
    });
  }

  function renderHistory(rows, archive) {
    history = archive ? rows : historyFor(rows, windowDays);
    $('[data-period]').hidden = archive;
    for (const button of $$('[data-days]')) button.setAttribute('aria-pressed', String(Number(button.dataset.days) === windowDays));
    const caption = $('[data-chart-note]');
    caption.textContent = !history.length ? '' : archive ? t.order : history.length === 1 ? t.oneSnapshot : t.snapshots.replace('{n}', number.format(history.length));
    const chartEmpty = $('[data-chart-empty]');
    chartEmpty.hidden = !!history.length;
    chartEmpty.textContent = rows.length ? t.noneInRange : t.noTrend;
    const wrapper = $('[data-history-table]');
    wrapper.hidden = $('[data-csv]').hidden = !history.length;
    const showMedian = !archive && history.some((row) => row.median !== undefined);
    const headers = archive ? [t.sample, t.archiveValue] : [t.day, t.lower, ...(showMedian ? [market === 'cn-ask' ? t.askingMedian : t.median] : []), t.upper, market === 'cn-ask' ? t.listings : t.sales];
    const header = node('tr');
    header.append(...headers.map((label) => Object.assign(node('th', label), { scope: 'col' })));
    wrapper.querySelector('thead').replaceChildren(header);
    const records = history.map((row, i) => archive ? [String(i + 1), money(row, market)] : [dateNode(row.date), money(row.low, market), ...(showMedian ? [row.median === undefined ? '—' : money(row.median, market)] : []), money(row.high, market), number.format(row.count)]);
    const body = records.reverse().map((fields) => {
      const line = node('tr');
      line.append(...fields.map((value) => { const cell = node('td'); cell.append(value); return cell; }));
      return line;
    });
    wrapper.querySelector('tbody').replaceChildren(...body);
    renderChart();
  }

  function render() {
    const rows = observations(data, model.id, market);
    const archive = market === 'cn-archive';
    const row = archive ? null : rows.at(-1);
    const status = $('[data-state]');
    const state = !rows.length ? 'missing' : priceStatus(row, market);
    status.dataset.tone = state;
    status.textContent = t[state] || t.fresh;
    $('#cp-model-name').textContent = fullName(model);
    $('[data-model-kind]').textContent = t[model.type];
    $('[data-currency]').textContent = currencyFor(market);
    $('[data-photo]').hidden = model.id !== 'fujifilm-x100vi';
    $('[data-model-icon]').hidden = !$('[data-photo]').hidden;
    for (const button of $$('[data-market]')) button.setAttribute('aria-pressed', String(button.dataset.market === market));
    const metrics = $('[data-metrics]');
    if (!rows.length) metrics.replaceChildren(metric(t.missing, '—'));
    else if (archive) metrics.replaceChildren(metric(t.lastArchive, money(rows.at(-1), market)), metric(t.archivePoints, number.format(rows.length)), metric(t.archiveDate, dateNode(data.archive.asOf)));
    else {
      const label = market === 'cn-ask' ? t.askingMedian : t.median;
      metrics.replaceChildren(...(row.median === undefined ? [] : [metric(label, money(row.median, market))]),
        metric(t.middle, `${money(row.low, market)}–${money(row.high, market)}`), metric(market === 'cn-ask' ? t.listings : t.sales, number.format(row.count)));
    }
    const marketLink = $('[data-market-link]');
    const target = new URL(market === 'us-sold' ? 'https://www.ebay.com/sch/i.html' : 'https://www.goofish.com/search');
    if (market === 'us-sold') {
      target.search = new URLSearchParams({ _nkw: `${model.brand} ${model.name}`, LH_Sold: '1', LH_Complete: '1' });
    } else target.searchParams.set('q', `${model.zh} ${model.name}`);
    marketLink.href = target.href;
    marketLink.firstChild.textContent = `${market === 'us-sold' ? t.ebay : t.xianyu} `;
    displaySource(row, archive, rows);
    renderHistory(rows, archive);
    renderQuote(row);
  }

  function select(nextModel, nextMarket = market, focus = false) {
    if (!nextModel || !MARKETS.includes(nextMarket)) return;
    if (model !== nextModel || market !== nextMarket) {
      shareFeedback.reset();
      quote.value = '';
      windowDays = 0;
    }
    model = nextModel;
    market = nextMarket;
    refreshUrl();
    renderList(focus);
    render();
  }

  search.addEventListener('input', () => renderList());
  for (const input of [brand, format, covered]) input.addEventListener('change', () => renderList());
  $('[data-clear-filters]').addEventListener('click', () => {
    search.value = brand.value = format.value = '';
    covered.checked = false;
    renderList();
    search.focus();
  });
  list.addEventListener('click', (event) => {
    const id = event.target.closest('[data-model]')?.dataset.model;
    if (id) select(modelIds.get(id), market, true);
  });
  list.addEventListener('keydown', (event) => {
    const options = [...list.querySelectorAll('[role="option"]')];
    const index = options.indexOf(event.target);
    if (index < 0) return;
    const nextIndex = { ArrowUp: Math.max(0, index - 1), ArrowDown: Math.min(options.length - 1, index + 1), Home: 0, End: options.length - 1 }[event.key];
    if (!Number.isInteger(nextIndex)) return;
    event.preventDefault();
    options[index].tabIndex = -1;
    options[nextIndex].tabIndex = 0;
    options[nextIndex].focus();
  });
  for (const button of $$('[data-market]')) button.addEventListener('click', () => select(model, button.dataset.market));
  for (const pick of document.querySelectorAll('[data-pick]')) pick.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    select(modelIds.get(pick.dataset.pick), pick.dataset.pickMarket || market);
    const detail = $('#cp-detail');
    detail.focus({ preventScroll: true });
    detail.scrollIntoView({ block: 'start' });
  });
  for (const button of $$('[data-days]')) button.addEventListener('click', () => {
    windowDays = Number(button.dataset.days);
    renderHistory(observations(data, model.id, market), false);
  });
  quote.addEventListener('input', () => renderQuote(observations(data, model.id, market).at(-1)));
  copyButton.addEventListener('click', () => {
    refreshUrl();
    void shareFeedback.copy(location.href, { button: copyButton });
  });
  $('[data-csv]').addEventListener('click', () => {
    const escape = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    const columns = ['model', 'market', 'currency', 'snapshot_date', 'observation_order', 'p25', 'median', 'p75', 'count', 'archived_asking_mean', 'archive_last_saved', 'source', 'source_url'];
    const csv = history.map((row, i) => market === 'cn-archive'
      ? [model.id, market, 'CNY', '', i + 1, '', '', '', '', row, data.archive.asOf, 'Kannmu Xianyu archive', new URL('../../Data/Data.json', import.meta.url).href]
      : [model.id, market, currencyFor(market), row.date, '', row.low, row.median, row.high, row.count, '', '', sourceLabels[row.source], data.sourceInfo[row.source].url]);
    downloadFile([columns, ...csv].map((record) => record.map(escape).join(',')).join('\r\n') + '\r\n', `${model.id}-${market}.csv`, 'text/csv;charset=utf-8');
  });
  window.addEventListener('themechange', renderChart);

  for (const element of $$('[data-interactive]')) element.hidden = false;
  refreshUrl();
  renderList();
  render();
  $('[data-load-status]').hidden = true;
}

function historyReplace(url) {
  if (url.href !== location.href) window.history.replaceState(null, '', url);
}

start().catch((error) => {
  $('[data-load-status]').textContent = t.requestFailed;
  console.error(error);
});
