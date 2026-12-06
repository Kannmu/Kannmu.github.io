import { choice, number as numberParam, publicSnapshot, snapshotQuery, text } from '../shared/data-query.mjs';

const PAGE_SIZE = 20;
const MAX_SHORTLIST = 8;
const STORAGE_KEY = 'kannmu:journal-apc-shortlist:v1';

function normalized(value) {
  return value.normalize('NFKD').replace(/(\p{Script=Latin})\p{M}+/gu, '$1').toLowerCase().trim();
}
function issnKey(value) {
  return value.replace(/[\p{Pd}\s]/gu, '').toUpperCase();
}
export function indexCharges(records) {
  return records.map(row => {
    const quotes = new Map();
    for (const {currency, amount} of row.apc_amounts) {
      quotes.set(currency, Math.max(amount, quotes.get(currency) ?? 0));
    }
    return {
      row, quotes, titles: [normalized(row.title), normalized(row.alternate_title)],
      issns: [row.online_issn, row.print_issn].filter(Boolean).map(issnKey),
    };
  });
}
export function filterCharges(index, {q = '', apc = '', currency = '', min = '', max = '', sort = 'title'} = {}) {
  const query = normalized(q);
  const issn = issnKey(query);
  const matchesISSN = /^\d{7}[\dX]$/.test(issn);
  const low = currency && min !== '' ? Number(min) : 0;
  const high = currency && max !== '' ? Number(max) : Infinity;
  if (!(low >= 0 && low <= high)) return {valid: false, rows: []};
  const matching = index.filter(({row, quotes, titles, issns}) => {
    if (query && !titles.some(title => title.includes(query)) && !(matchesISSN && issns.includes(issn))) return false;
    if (apc && apc !== row.apc_status) return false;
    if (!currency) return true;
    const amount = quotes.get(currency);
    return amount != null && amount >= low && amount <= high;
  });
  if (currency && (sort === 'asc' || sort === 'desc')) {
    const sign = sort === 'asc' ? 1 : -1;
    matching.sort((a, b) => sign * (a.quotes.get(currency) - b.quotes.get(currency)));
  }
  return {valid: true, rows: matching.map(item => item.row)};
}

export function selectSavedIds(value, validIds) {
  return Array.isArray(value) ? [...new Set(value.filter(id => validIds.has(id)))].slice(0, MAX_SHORTLIST) : [];
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function link(href, ...label) {
  const node = el('a');
  node.href = href;
  node.append(...label);
  return node;
}
function isHttpLink(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function mount(root) {
  const $ = selector => root.querySelector(selector);
  const readSnapshot = publicSnapshot(new URL('./data.json', import.meta.url), (data) => {
    if (data.schema_version !== 1 || data.tool_id !== 'journal-apc-compare' || !Array.isArray(data.records) || !data.records.length || data.records.length > 50_000) throw new Error('Invalid charge snapshot');
    return { data, index: indexCharges(data.records) };
  });
  snapshotQuery({
    name: 'kannmu_journal_apc_compare_search', description: 'Compare DOAJ-indexed article processing charges by journal, currency or amount without using any personal shortlist.',
    params: { query: text(180, 'Journal title or ISSN.'), apc: choice(['none', 'priced', 'unknown']), currency: { ...text(3), pattern: '^[A-Z]{3}$' },
      min: numberParam(0, 100_000_000_000), max: numberParam(0, 100_000_000_000), sort: choice(['title', 'asc', 'desc']) },
    fields: { id: 100, title: 180, online_issn: 12, print_issn: 12, publisher: 150, apc_status: 15, charges: 170, apcUrl: 200 },
    select: async ({ query, apc, currency, min, max, sort }, signal) => {
      if (!currency && (min !== undefined || max !== undefined || (sort && sort !== 'title'))) throw new RangeError('Choose a currency when filtering or sorting by amount.');
      if (min !== undefined && max !== undefined && min > max) throw new RangeError('Minimum APC cannot exceed the maximum.');
      const { index } = await readSnapshot(signal);
      return filterCharges(index, { q: query, apc, currency, min, max, sort }).rows;
    },
    row: (row) => ({ ...row, charges: row.apc_amounts.map(({ amount, currency }) => `${amount} ${currency}`).join('; '), apcUrl: isHttpLink(row.apc_url) ? row.apc_url : null }),
  });
  const zh = document.documentElement.lang === 'zh-CN';
  const tr = (en, cn) => zh ? cn : en;
  const number = new Intl.NumberFormat(zh ? 'zh-CN' : 'en', {maximumFractionDigits: 4});
  const form = $('[data-filters]');
  const field = name => form.elements.namedItem(name);
  const search = field('q');
  const open = $('[data-open]');
  const status = $('[data-status]');
  const savedStatus = $('[data-saved-message]');
  const previous = $('[data-prev]');
  const next = $('[data-next]');
  const rows = $('[data-rows]');
  const savedRows = $('[data-saved-rows]');
  const actions = new WeakMap();
  let index;
  let records;
  let saved = [];
  let filtered = [];
  let validBudget = true;
  let loading = false;
  let page = 1;

  function journalLink(issn) {
    const url = new URL(zh ? '../oa-journal-finder/zh/' : '../oa-journal-finder/', import.meta.url);
    url.searchParams.set('q', issn);
    return url;
  }
  function addDetails(cell, url, label) {
    if (!isHttpLink(url)) return;
    const section = el('div', null, 'research-fine');
    section.append(link(url, label));
    cell.append(section);
  }
  function feeCell(value, url, label) {
    const cell = el('td', value == null ? tr('Unknown', '未知') : value ? tr('Yes', '有') : tr('No', '无'));
    addDetails(cell, url, label);
    return cell;
  }
  function renderRow(row, shortlist = false) {
    const record = el('tr');
    const title = el('th');
    title.scope = 'row';
    title.append(link(`https://doaj.org/toc/${row.id}`, el('bdi', row.title)));
    const issns = [...new Set([row.online_issn, row.print_issn].filter(Boolean))];
    const identifiers = el('div', null, 'research-fine');
    for (const [offset, value] of issns.entries()) {
      if (offset) identifiers.append(' · ');
      identifiers.append(link(journalLink(value), value));
    }
    title.append(identifiers);
    const prices = el('td');
    if (row.apc_status === 'priced') {
      const currency = field('currency').value;
      const quotes = row.apc_amounts.filter(quote => quote.currency === currency);
      const amounts = !shortlist && quotes.length ? quotes : row.apc_amounts;
      for (const {currency: code, amount} of amounts) {
        prices.append(el(!shortlist && quotes.length ? 'strong' : 'div', `${number.format(amount)} ${code}`));
        if (!shortlist && quotes.length) prices.append(el('br'));
      }
    } else {
      prices.textContent = row.apc_status === 'none' ? tr('No APC', '无 APC') : tr('APC price unknown', 'APC 金额未知');
    }
    addDetails(prices, row.apc_url, tr('APC details', 'APC 详情'));
    const itemSaved = saved.includes(row.id);
    const action = el('td');
    const button = el('button', itemSaved ? tr('Remove', '移除') : tr('Add', '加入'), 'kt-button');
    button.type = 'button';
    button.setAttribute('aria-label', itemSaved
      ? tr(`Remove ${row.title} from shortlist`, `从比较清单移除 ${row.title}`)
      : tr(`Add ${row.title} to shortlist`, `将 ${row.title} 加入比较清单`));
    button.disabled = !itemSaved && saved.length >= MAX_SHORTLIST;
    button.dataset.actionId = row.id;
    actions.set(button, row.id);
    action.append(button);
    record.append(title, prices,
      feeCell(row.has_other_fees, row.other_fees_url, tr('Fee details', '费用详情')),
      feeCell(row.has_waiver, row.waiver_url, tr('Waiver details', '减免详情')), action);
    return record;
  }

  function render() {
    const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const start = (page - 1) * PAGE_SIZE;
    const end = Math.min(start + PAGE_SIZE, filtered.length);
    rows.replaceChildren(...filtered.slice(start, end).map(row => renderRow(row)));
    $('[data-table]').hidden = !filtered.length;
    $('[data-pager]').hidden = pages <= 1;
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
    $('[data-page]').textContent = `${number.format(page)} / ${number.format(pages)}`;
    if (!validBudget) {
      status.textContent = tr('Enter a nonnegative range with the minimum at or below the maximum.', '请输入非负金额，且最低金额不高于最高金额。');
    } else if (filtered.length) {
      status.textContent = tr(`${number.format(start + 1)}–${number.format(end)} of ${number.format(filtered.length)} journals`, `${number.format(filtered.length)} 本期刊，第 ${number.format(start + 1)}–${number.format(end)} 条`);
    } else {
      status.textContent = tr('No journals match these filters.', '没有符合条件的期刊。');
    }
  }

  function renderSaved() {
    savedRows.replaceChildren(...saved.map(id => renderRow(records.get(id), true)));
    $('[data-saved-table]').hidden = !saved.length;
    savedStatus.textContent = saved.length ? tr(`${saved.length} / ${MAX_SHORTLIST} journals saved`, `已选 ${saved.length} / ${MAX_SHORTLIST} 本期刊`)
      : tr('No journals added.', '尚无期刊。');
  }

  function updateUrl(q) {
    const url = new URL(window.location.href);
    if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
    if (url.href !== window.location.href) window.history.replaceState(null, '', url);
    const languageLink = document.querySelector('[data-tool-language]');
    if (languageLink) {
      const alternate = new URL(languageLink.href);
      if (q) alternate.searchParams.set('q', q); else alternate.searchParams.delete('q');
      languageLink.href = alternate.href;
    }
  }

  function filter(event) {
    const currency = field('currency');
    const selectedStatus = field('apc');
    const disallowsPrice = ['none', 'unknown'].includes(selectedStatus.value);
    if (event?.target === selectedStatus && disallowsPrice) currency.value = '';
    currency.disabled = disallowsPrice;
    const sort = field('sort');
    const hasCurrency = Boolean(currency.value);
    for (const name of ['min', 'max']) {
      const bound = field(name);
      if (event?.target === currency || !hasCurrency) bound.value = '';
      bound.disabled = !hasCurrency;
    }
    for (const option of sort.options) if (option.value !== 'title') option.disabled = !hasCurrency;
    if (!hasCurrency) sort.value = 'title';
    const values = Object.fromEntries(new FormData(form));
    updateUrl(values.q.trim());
    const result = filterCharges(index, values);
    validBudget = result.valid && !field('min').validity.badInput && !field('max').validity.badInput;
    filtered = validBudget ? result.rows : [];
    page = 1;
    render();
  }

  function toggleSaved(event) {
    const button = event.target.closest('button');
    const id = actions.get(button);
    if (!id) return;
    if (saved.includes(id)) saved = saved.filter(item => item !== id);
    else if (saved.length < MAX_SHORTLIST) saved = [...saved, id];
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // In-memory comparison works when storage is unavailable.
    }
    render();
    renderSaved();
    (event.currentTarget.querySelector(`[data-action-id="${id}"]`) ||
      rows.querySelector(`[data-action-id="${id}"]`) || $('[data-shortlist] h2')).focus();
  }

  async function load(focus = false) {
    if (loading || index) return;
    loading = true;
    open.disabled = true;
    status.hidden = false;
    status.textContent = tr('Loading journal charges…', '正在加载期刊费用…');
    try {
      const prepared = await readSnapshot();
      const { data } = prepared;
      index = prepared.index;
      records = new Map(data.records.map(row => [row.id, row]));
      const currencies = [...new Set(index.flatMap(item => [...item.quotes.keys()]))].sort();
      field('currency').append(...currencies.map(code => new Option(code, code)));
      try {
        saved = selectSavedIds(JSON.parse(window.localStorage.getItem(STORAGE_KEY)), records);
      } catch {
        saved = [];
      }
      filter();
      renderSaved();
      form.hidden = false;
      $('[data-shortlist]').hidden = false;
      $('[data-action-heading]').hidden = false;
      $('[data-launch]').hidden = true;
      $('[data-preview]').hidden = true;
      if (focus) field('currency').focus();
    } catch (error) {
      index = null;
      status.textContent = tr('The full snapshot did not load. Try again.', '完整费用数据未能加载，请重试。');
      console.error(error);
    } finally {
      open.disabled = false;
      loading = false;
    }
  }

  form.addEventListener('input', filter);
  form.addEventListener('submit', event => event.preventDefault());
  form.addEventListener('reset', () => setTimeout(filter, 0));
  function navigate(offset) {
    page += offset;
    render();
    $('#ja-heading').focus();
  }
  previous.addEventListener('click', () => navigate(-1));
  next.addEventListener('click', () => navigate(1));
  rows.addEventListener('click', toggleSaved);
  savedRows.addEventListener('click', toggleSaved);
  open.addEventListener('click', () => load(true));
  $('[data-launch]').hidden = false;
  search.value = (new URLSearchParams(window.location.search).get('q') || '').trim().slice(0, 180);
  if (search.value) load();
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-journal-apc]');
  if (root) mount(root);
}
