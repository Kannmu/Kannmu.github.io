import { downloadFile, syncToolLanguageLinks } from '../shared/runtime.js';
import { quotedCsvField, serializeCsv } from '../shared/csv-export.mjs';
import { boolean, choice, snapshotQuery, text } from '../shared/data-query.mjs';
import { cohort, filterMarkets, median, platformCoverage, rate, selectPlatform } from './view-model.js';

const get = (id) => document.getElementById(`ap-${id}`);
const data = JSON.parse(get('data').textContent);
const ui = JSON.parse(get('language').textContent);
const root = document.getElementById('ai-prices');
const locale = document.documentElement.lang;
const lang = locale === 'zh-CN' ? 'zh' : 'en';
const displayDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
const marketCount = new Intl.NumberFormat(locale);
const platformButtons = [...root.querySelectorAll('[data-ap-channel]')];
const money = new Map();
const params = new URLSearchParams(location.search);
const plans = data.providers.flatMap((provider) => provider.plans.map((plan) => ({ ...plan, provider: provider.id })));
const marketNames = new Map(data.markets.map((market) => [market.code, market[lang]]));
const queryPlan = plans.find(({ id }) => id === params.get('plan'));
const state = {
  provider: queryPlan?.provider ?? 'gemini', plan: queryPlan?.id ?? 'gemini-pro',
  // Old plan links left the Web platform implicit.
  channel: params.get('platform') ?? (queryPlan ? 'web' : null), cycle: params.get('cycle') ?? 'month',
  currency: params.get('currency') ?? 'USD', history: params.get('market') ?? '',
  query: '', sort: ['asc', 'desc', 'name'].includes(params.get('sort')) ? params.get('sort') : 'asc',
  includeUnpriced: params.get('unpriced') === '1', limit: 12,
};

const svgNS = 'http://www.w3.org/2000/svg';
function svg(tag, attributes, text) {
  const node = document.createElementNS(svgNS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== undefined) node.textContent = text;
  return node;
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function sourceLink(url, label) {
  const node = element('a', undefined, 'ap-source');
  node.href = url;
  node.target = '_blank';
  node.rel = 'noopener';
  node.title = label;
  node.append(svg('svg', { 'aria-hidden': 'true' }));
  node.firstChild.append(svg('use', { href: `${root.dataset.sprite}#arrow-up-right` }));
  node.append(element('span', label, 'kt-visually-hidden'));
  return node;
}
function formatCurrency(amount, currency, style = 'narrowSymbol') {
  if (amount === null || !Number.isFinite(amount)) return '–';
  const key = `${currency}:${style}`;
  if (!money.has(key)) money.set(key, new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: style }));
  return money.get(key).format(amount);
}
const date = (iso) => displayDate.format(new Date(iso));
const labelMarket = (code) => marketNames.get(code) ?? ui.reference;
const choose = (node, options, active) => {
  const items = options.map(([value, label]) => new Option(label, value));
  node.replaceChildren(...items);
  if (items.some((item) => item.value === active)) node.value = active;
  node.disabled = items.length < 2;
  return node.value;
};

function describeQuote(row) {
  return (row.amounts ?? [row.amount]).map((amount) => formatCurrency(amount, row.currency, 'code').replace(/\u00a0(?=[\d−-])/, ' ')).join(' / ');
}

function marketTotal(count) {
  const value = marketCount.format(count);
  return lang === 'zh' ? `${value} 个地区` : `${value} ${count === 1 ? 'market' : 'markets'}`;
}

const cyclesAvailable = (plan, channel) => ['month', 'year', 'listed'].filter((cycle) =>
  data.quotes.some((row) => row.plan === plan && row.channel === channel && row.cycle === cycle));
const displayCurrencies = ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'CAD', 'AUD'];

snapshotQuery({
  name: 'kannmu_ai_prices_compare', description: 'Compare official public AI subscription prices across markets, purchase platforms and billing cycles.',
  params: { plan: choice(plans.map(({ id }) => id)), channel: choice(['web', 'ios']), cycle: choice(['month', 'year', 'listed']),
    currency: choice(displayCurrencies), query: text(), sort: choice(['asc', 'desc', 'name']), includeUnpriced: boolean },
  fields: { plan: 60, channel: 8, cycle: 10, market: 16, marketName: 100, currency: 3, amount: 'number', listedAmounts: 90,
    convertedPrice: 'number', convertedCurrency: 3, rank: 'integer', current: 'boolean', seenAt: 32, source: 200 },
  select({ plan = 'gemini-pro', channel, cycle, currency = 'USD', query = '', sort = 'asc', includeUnpriced = false }) {
    channel ??= selectPlatform(platformCoverage(data, plan));
    const cycles = cyclesAvailable(plan, channel);
    cycle ??= cycles[0] ?? 'month';
    const group = cohort(data, { plan, channel, cycle, currency });
    const offers = filterMarkets(data, group, { query, sort: cycle === 'listed' ? 'name' : sort, includeUnpriced }, lang)
      .map((item) => ({ ...item, plan, channel, cycle, currency }));
    if (!query.trim() && group.reference) offers.push({ row: group.reference, plan, channel, cycle, currency });
    return offers;
  },
  row: ({ market, row, plan, channel, cycle, currency }) => ({ ...row, plan, channel, cycle,
    market: market?.code, marketName: market?.[lang], listedAmounts: row?.amounts?.join(' / '),
    convertedPrice: row?.converted, convertedCurrency: row?.converted != null ? currency : null }),
});

function filters() {
  const provider = data.providers.find(({ id }) => id === state.provider);
  state.plan = choose(get('plan'), provider.plans.map(({ id, name }) => [id, name]), state.plan);
  const coverage = platformCoverage(data, state.plan);
  state.channel = selectPlatform(coverage, state.channel);
  for (const button of platformButtons) {
    const stats = coverage.find(({ channel }) => channel === button.dataset.apChannel);
    button.hidden = !stats;
    button.setAttribute('aria-pressed', button.dataset.apChannel === state.channel);
    if (stats) button.querySelector('small').textContent =
      !stats.marketCount && stats.hasReference ? ui.reference : marketTotal(stats.marketCount);
  }
  const cycles = cyclesAvailable(state.plan, state.channel);
  if (!cycles.length) cycles.push('month');
  state.cycle = choose(get('cycle'), cycles.map((cycle) => [cycle, ui[cycle]]), state.cycle);
  const currencies = displayCurrencies.filter((currency) => rate(data, currency));
  state.currency = choose(get('currency'), currencies.map((currency) => [currency, currency]), state.currency);
  if (state.cycle === 'listed') get('currency').disabled = true;
  for (const button of root.querySelectorAll('[data-ap-provider]')) button.setAttribute('aria-pressed', button.dataset.apProvider === state.provider);
}

function summary(group) {
  const { rows, ranked, reference } = group;
  const first = ranked[0];
  const value = first ?? (reference?.current ? reference : null);
  get('low-label').textContent = ranked.length > 1 ? ui.lowest : first ? ui.onePrice : reference ? ui.reference : ui.lowest;
  get('low-value').textContent = first ? formatCurrency(first.converted, state.currency) : formatCurrency(value?.amount, value?.currency);
  get('low-sub').textContent = first ? labelMarket(first.market) : '';
  get('mid-value').textContent = formatCurrency(median(ranked), state.currency);
  get('count').textContent = marketCount.format(rows.filter(({ current, market }) => current && market).length);
  const note = get('note');
  note.textContent = state.cycle === 'listed' ? ui.storeNote : reference && !rows.some((row) => row.current && row.market) ? ui.referenceNote : '';
  note.hidden = !note.textContent;
  const fx = data.fx.rates[state.currency];
  get('fx-column').textContent = state.cycle === 'listed' ? '–' : `${ui.converted} ${state.currency}`;
  get('fx-column').title = fx ? `${ui.fxDate}: ${date(fx.date)}` : '';
  root.dataset.listed = String(state.cycle === 'listed');
}

function renderRow(market, row, reference = false) {
  const tr = element('tr');
  const rank = element('td', row?.rank ?? '–', 'ap-rank');
  const name = element('th');
  name.scope = 'row';
  const marketText = reference ? ui.reference : market[lang];
  if (!reference && row) {
    const link = element('a', marketText, 'ap-market-link');
    link.href = '#price-history';
    link.dataset.apHistory = market.code;
    name.append(link);
  } else name.append(element('span', marketText));
  if (!reference) name.append(element('small', market.code));
  const local = element('td', row ? describeQuote(row) : '–', 'ap-number');
  const converted = element('td', row ? formatCurrency(row.converted, state.currency) : '–', 'ap-number ap-fx-cell');
  const info = !row ? ui.noQuote : !row.current ? ui.stale : (!reference && row.cycle !== 'listed' && row.usd === null) ? ui.noRate : '';
  if (info) name.append(element('small', info, 'ap-flag'));
  const source = element('td');
  if (row) source.append(sourceLink(row.source, `${ui.source}: ${marketText} · ${date(row.seenAt)}`));
  else source.textContent = '–';
  tr.append(rank, name, local, converted, source);
  return tr;
}

let visible = [];
let reference = null;
function renderTable(group) {
  const listed = state.cycle === 'listed';
  const sort = get('sort');
  sort.disabled = listed;
  sort.value = listed ? 'name' : state.sort;
  for (const header of get('rows').closest('table').tHead.rows[0].cells) header.removeAttribute('aria-sort');
  // Ranked prices are sorted by their common currency; name sorting uses the page locale.
  if (sort.value === 'name') get('rows').closest('table').tHead.rows[0].cells[1].setAttribute('aria-sort', 'ascending');
  else get('fx-column').setAttribute('aria-sort', sort.value === 'desc' ? 'descending' : 'ascending');
  visible = filterMarkets(data, group, { ...state, sort: sort.value }, lang);
  reference = state.query.trim() ? null : group.reference;
  const body = visible.slice(0, state.limit).map(({ market, row }) => renderRow(market, row));
  if (reference) body.push(renderRow(null, reference, true));
  const empty = get('empty');
  empty.hidden = body.length > 0;
  if (!empty.hidden) empty.textContent = state.query ? ui.empty : ui.noQuote;
  get('rows').replaceChildren(...body);
  const shown = marketCount.format(Math.min(state.limit, visible.length));
  const total = marketCount.format(visible.length);
  const count = lang === 'zh' ? `显示 ${shown} 个地区，共 ${total} 个` : `${shown} of ${total} ${visible.length === 1 ? 'market' : 'markets'}`;
  const results = get('results');
  if (results.textContent !== count) results.textContent = count;
  get('more').hidden = visible.length <= state.limit;
  get('download').disabled = !reference && !visible.some(({ row }) => row);
}

function renderChart(points) {
  const container = get('chart');
  container.replaceChildren();
  container.hidden = state.cycle === 'listed' || points.length < 2 || new Set(points.map(({ currency }) => currency)).size !== 1;
  if (container.hidden) return;
  const units = points[0].currency;
  const values = points.map(({ amount }) => amount);
  const dates = points.map((point) => Date.parse(point.date));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const plot = svg('svg', { viewBox: '0 0 680 155', role: 'img', 'aria-label': `${ui.history} · ${labelMarket(state.history)} · ${units}` });
  const lo = min === max ? min * 0.96 : min;
  const hi = min === max ? max * 1.04 : max;
  const x = (i) => dates.at(-1) === dates[0] ? 85 + i * 576 / (points.length - 1) : 85 + (dates[i] - dates[0]) * 576 / (dates.at(-1) - dates[0]);
  const y = (value) => 108 - (value - lo) * 86 / (hi - lo);
  for (const price of [lo, (lo + hi) / 2, hi]) {
    const lineY = y(price);
    plot.append(svg('line', { x1: 85, x2: 661, y1: lineY, y2: lineY, class: 'ap-gridline' }),
      svg('text', { x: 73, y: lineY + 4, 'text-anchor': 'end' }, formatCurrency(price, units)));
  }
  plot.append(svg('polyline', { points: values.map((value, i) => `${x(i)},${y(value)}`).join(' '), class: 'ap-graphline' }));
  points.forEach((point, i) => {
    const dot = svg('circle', { cx: x(i), cy: y(point.amount), r: 4, class: 'ap-dot' });
    dot.append(svg('title', {}, `${date(point.date)}: ${formatCurrency(point.amount, point.currency, 'code')}`));
    plot.append(dot);
  });
  plot.append(svg('text', { x: 85, y: 137 }, date(points[0].date)));
  if (dates[0] !== dates.at(-1)) plot.append(svg('text', { x: 661, y: 137, 'text-anchor': 'end' }, date(points.at(-1).date)));
  container.append(plot);
}

function renderHistory(group) {
  const records = data.history.filter((point) => point.plan === state.plan && point.channel === state.channel && point.cycle === state.cycle);
  const markets = [...new Set(records.map((point) => point.market ?? 'ref'))].sort((a, b) => labelMarket(a).localeCompare(labelMarket(b), locale));
  const fallback = group.ranked[0]?.market ?? (group.reference ? 'ref' : markets[0]);
  const active = markets.includes(state.history) ? state.history : fallback;
  state.history = choose(get('history-market'), markets.map((code) => [code, labelMarket(code)]), active);
  const points = records.filter((point) => (point.market ?? 'ref') === state.history).sort((a, b) => a.date.localeCompare(b.date));
  get('history-empty').hidden = Boolean(points.length);
  renderChart(points);
  get('events').replaceChildren(...points.map((point, index) => {
    const item = element('li');
    const stamp = element('time', date(point.date));
    stamp.dateTime = point.date;
    const previous = points[index - 1];
    const diff = previous?.currency === point.currency ? (point.amount - previous.amount) / previous.amount : 0;
    item.append(stamp, element('span', describeQuote(point), 'ap-number'),
      element('span', ui[point.event], 'ap-event-kind'));
    if (diff) item.append(element('span', new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'always' }).format(diff), 'ap-delta'));
    item.append(sourceLink(point.source, `${ui.source}: ${date(point.date)}`));
    return item;
  }).reverse());
}

function syncUrl() {
  const next = new URL(location.href);
  for (const [name, value, fallback] of [
    ['plan', state.plan, 'gemini-pro'], ['platform', state.channel, state.plan === 'gemini-pro' ? 'web' : null],
    ['cycle', state.cycle, 'month'], ['currency', state.currency, 'USD'],
    ['sort', state.sort, 'asc'], ['unpriced', state.includeUnpriced ? '1' : '', ''],
  ]) {
    if (value === fallback) next.searchParams.delete(name);
    else next.searchParams.set(name, value);
  }
  if (state.history && next.hash === '#price-history') next.searchParams.set('market', state.history);
  else next.searchParams.delete('market');
  history.replaceState(history.state, '', next);
  syncToolLanguageLinks(next);
}

let group;
function render(reset = false) {
  if (reset) { state.limit = 12; state.history = ''; }
  filters();
  group = cohort(data, state);
  summary(group);
  renderTable(group);
  renderHistory(group);
  syncUrl();
}

for (const button of root.querySelectorAll('[data-ap-provider]')) button.addEventListener('click', () => {
  if (button.dataset.apProvider === state.provider) return;
  state.provider = button.dataset.apProvider;
  state.plan = data.providers.find(({ id }) => id === state.provider).defaultPlan;
  state.channel = null;
  state.cycle = 'month';
  render(true);
});
for (const button of platformButtons) button.addEventListener('click', () => {
  if (state.channel === button.dataset.apChannel) return;
  state.channel = button.dataset.apChannel;
  render(true);
});
for (const key of ['plan', 'cycle', 'currency']) get(key).addEventListener('change', (event) => {
  state[key] = event.target.value;
  render(key !== 'currency');
});
const search = get('search');
function searchMarkets() {
  const query = search.value.trim();
  if (state.query === query) return;
  state.query = query;
  state.limit = 12;
  renderTable(group);
}
search.addEventListener('input', (event) => { if (!event.isComposing) searchMarkets(); });
search.addEventListener('compositionend', searchMarkets);
get('sort').addEventListener('change', (event) => { state.sort = event.target.value; state.limit = 12; renderTable(group); syncUrl(); });
get('unpriced').checked = state.includeUnpriced;
get('unpriced').addEventListener('change', (event) => { state.includeUnpriced = event.target.checked; state.limit = 12; renderTable(group); syncUrl(); });
get('more').addEventListener('click', () => {
  const firstNew = state.limit;
  state.limit += 30;
  renderTable(group);
  const cell = get('rows').rows[firstNew]?.querySelector('th');
  if (cell) {
    cell.tabIndex = -1;
    cell.focus();
  }
});
get('history-market').addEventListener('change', (event) => { state.history = event.target.value; renderHistory(group); syncUrl(); });
root.addEventListener('click', (event) => {
  const link = event.target.closest('[data-ap-history]');
  if (!link) return;
  state.history = link.dataset.apHistory;
  renderHistory(group);
  syncUrl();
});
window.addEventListener('hashchange', syncUrl);
get('download').addEventListener('click', () => {
  const rows = visible.filter(({ row }) => row).map(({ row }) => row);
  if (reference) rows.push(reference);
  const header = ['plan', 'platform', 'period', 'market', 'currency', 'local_prices', 'converted_currency', 'converted_price', 'rank', 'status', 'verified_at', 'source'];
  const fields = rows.map((row) => [row.plan, row.channel, row.cycle, row.market, row.currency,
    (row.amounts ?? [row.amount]).join(' / '), row.converted === null ? '' : state.currency, row.converted?.toFixed(2), row.rank,
    row.current ? 'observed' : 'last-known', row.seenAt, row.source]);
  const csv = serializeCsv([header, ...fields], { field: quotedCsvField, bom: true });
  downloadFile(csv, `${state.plan}-${state.channel}-${state.cycle}.csv`, 'text/csv;charset=utf-8');
});

render();
for (const node of root.querySelectorAll('[data-ap-live]')) node.hidden = false;
