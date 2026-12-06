import { choice, snapshotQuery, text } from '../shared/data-query.mjs';

const create = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const textAt = (node, selector) => node.querySelector(selector)?.textContent ?? '';
const normalize = (text) => text.normalize('NFKC').toLowerCase().trim();

function createSplitView(unified, caption, labels) {
  const table = create('table', 'pd-table pd-table--split');
  table.append(create('caption', 'kt-visually-hidden', caption));
  const titleRow = create('tr');
  for (const selector of ['[data-pd-before]', '[data-pd-after]']) {
    const columns = create('colgroup');
    columns.append(create('col', 'pd-number-col'), create('col'));
    table.append(columns);
    const header = create('th', '', textAt(unified, selector));
    header.scope = 'colgroup';
    header.colSpan = 2;
    titleRow.append(header);
  }
  table.createTHead().append(titleRow);

  function addSide(row, line, side) {
    const type = line?.type ?? 'empty';
    const tone = `pd-line--${type}`;
    const cell = create('td', `pd-line-text ${tone}`);
    row.append(create('td', `pd-number ${tone}`, line?.[side]), cell);
    if (!line) return;
    if (type === 'add' || type === 'remove') {
      const sign = create('span', 'pd-sign', type === 'add' ? '+' : '\u2212');
      sign.setAttribute('aria-hidden', 'true');
      cell.append(sign, create('span', 'kt-visually-hidden', `${labels[type]}: `));
    }
    cell.append(create('code', '', line.text));
  }

  for (const hunk of unified.querySelectorAll('[data-pd-hunk]')) {
    const body = table.createTBody();
    const header = create('th', 'pd-hunk', textAt(hunk, '[data-pd-range]'));
    header.scope = 'rowgroup';
    header.colSpan = 4;
    body.insertRow().append(header);
    const removed = [];
    const added = [];
    const addRow = (before, after) => {
      const row = body.insertRow();
      addSide(row, before, 'old');
      addSide(row, after, 'new');
    };
    // Pair edits within each block; context lines anchor both versions.
    const flush = () => {
      for (let i = 0; i < Math.max(removed.length, added.length); i++) addRow(removed[i], added[i]);
      removed.length = 0;
      added.length = 0;
    };
    for (const row of hunk.querySelectorAll('[data-pd-line]')) {
      const line = {
        type: row.dataset.pdLine,
        text: textAt(row, '[data-pd-text]'),
        old: textAt(row, '[data-pd-old]'),
        new: textAt(row, '[data-pd-new]'),
      };
      if (line.type === 'remove') removed.push(line);
      else if (line.type === 'add') added.push(line);
      else {
        flush();
        addRow(line, line);
      }
    }
    flush();
  }
  return table;
}

function enhance(root) {
  const filter = root.querySelector('[data-pd-filter]');
  const timeline = root.querySelector('[data-pd-timeline]');
  if (!filter || !timeline) return;
  const events = Array.from(timeline.querySelectorAll('[data-pd-event]'));
  const byId = new Map(events.map((event) => [event.id, event]));
  const searchCache = new WeakMap();
  const query = filter.elements.namedItem('q');
  const facets = ['provider', 'category', 'kind'].map((name) => filter.elements.namedItem(name));
  const clearButton = filter.querySelector('button[type="reset"]');
  const status = root.querySelector('[data-pd-status]');
  const empty = root.querySelector('[data-pd-empty]');
  const format = new Intl.NumberFormat(document.documentElement.lang || 'en');
  const languageLink = document.querySelector('[data-tool-language]');
  const languageUrl = languageLink && new URL(languageLink.href);
  const labels = { add: root.dataset.pdAdded, remove: root.dataset.pdRemoved };

  function searchText(event) {
    if (!searchCache.has(event)) {
      const changedLines = Array.from(event.querySelectorAll('[data-pd-unified] [data-pd-text]'), (line) => line.textContent);
      searchCache.set(event, normalize([
        event.id, event.dataset.provider, event.dataset.category, event.dataset.kind, event.dataset.pdOther,
        textAt(event, 'time'), textAt(event, '.pd-tags'), textAt(event, 'h3'), textAt(event, '.pd-summary'),
        ...changedLines,
      ].join(' ')));
    }
    return searchCache.get(event);
  }

  function selectEvents(query, filters) {
    const terms = normalize(query).split(/\s+/u).filter(Boolean);
    return events.filter((event) => filters.every(([key, value]) => event.dataset[key] === value)
      && (!terms.length || terms.every((term) => searchText(event).includes(term))));
  }

  snapshotQuery({
    name: 'kannmu_ai_policy_diff_search', description: 'Search dated AI policy, API deprecation and official prompt changes by provider, category or evidence type.',
    params: { query: text(), ...Object.fromEntries(facets.map((field) => [field.name, choice([...field.options].map((item) => item.value).filter(Boolean))])) },
    fields: { id: 120, provider: 55, category: 55, kind: 55, date: 32, title: 180, summary: 340 },
    select: ({ query = '', limit, offset, ...filters }) => selectEvents(query, Object.entries(filters)),
    row: (event) => ({ id: event.id, provider: event.dataset.provider, category: event.dataset.category, kind: event.dataset.kind,
      date: event.querySelector('time')?.dateTime, title: textAt(event, 'h3'), summary: textAt(event, '.pd-summary') }),
  });

  function linkedEvent() {
    try {
      return byId.get(decodeURIComponent(location.hash.slice(1)));
    } catch {
      return undefined;
    }
  }

  function updateLanguageLink() {
    if (!languageUrl) return;
    languageUrl.hash = location.hash;
    languageLink.href = languageUrl.href;
  }

  let lastQuery = '';

  function applyFilters(clearHiddenHash = true) {
    lastQuery = normalize(query.value);
    const active = facets.filter((field) => field.value);
    const shownEvents = new Set(selectEvents(lastQuery, active.map((field) => [field.name, field.value])));
    for (const event of events) {
      const matches = shownEvents.has(event);
      if (event.hidden === matches) event.hidden = !matches;
    }
    const shown = shownEvents.size;
    const count = root.dataset.pdResults.replace('{shown}', format.format(shown)).replace('{total}', format.format(events.length));
    if (status.textContent !== count) status.textContent = count;
    empty.hidden = shown !== 0;
    clearButton.disabled = !query.value && !active.length;
    if (clearHiddenHash && linkedEvent()?.hidden) {
      const url = new URL(location.href);
      url.hash = '';
      history.replaceState(history.state, '', url.href);
      updateLanguageLink();
    }
  }

  function resetFilters() {
    query.value = '';
    for (const field of facets) field.value = '';
    applyFilters(false);
  }

  function openDiff(event) {
    const panel = event.querySelector('[data-pd-diff]');
    if (panel) panel.open = true;
  }

  function followHash() {
    const event = linkedEvent();
    if (event) {
      const wasHidden = event.hidden;
      if (wasHidden) resetFilters();
      openDiff(event);
      if (wasHidden) event.scrollIntoView({ block: 'start' });
    }
    updateLanguageLink();
  }

  filter.addEventListener('submit', (event) => event.preventDefault());
  filter.addEventListener('reset', (event) => {
    event.preventDefault();
    resetFilters();
    query.focus();
  });
  const searchChanges = () => {
    const key = normalize(query.value);
    if (key === lastQuery) return;
    applyFilters();
  };
  query.addEventListener('input', (event) => { if (!event.isComposing) searchChanges(); });
  query.addEventListener('compositionend', searchChanges);
  for (const field of facets) field.addEventListener('change', () => applyFilters());

  timeline.addEventListener('click', (click) => {
    const link = click.target.closest('[data-pd-permalink]');
    if (link && !click.altKey && !click.ctrlKey && !click.metaKey && !click.shiftKey) openDiff(link.closest('[data-pd-event]'));

    const button = click.target.closest('[data-pd-mode]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    const panel = button.closest('[data-pd-diff]');
    const unified = panel.querySelector('[data-pd-unified]');
    const split = panel.querySelector('[data-pd-split]');
    const showSplit = button.dataset.pdMode === 'split';
    if (showSplit && !split.firstElementChild) {
      const title = textAt(panel.closest('[data-pd-event]'), 'h3');
      split.append(createSplitView(unified, `${button.textContent}: ${title}`, labels));
    }
    unified.hidden = showSplit;
    split.hidden = !showSplit;
    for (const choice of panel.querySelectorAll('[data-pd-mode]')) choice.setAttribute('aria-pressed', String(choice === button));
    panel.querySelector('.pd-diff-scroll').scrollTo(0, 0);
  });

  applyFilters(false);
  followHash();
  window.addEventListener('hashchange', followHash);
  filter.hidden = false;
  status.hidden = false;
  for (const controls of timeline.querySelectorAll('[data-pd-modes]')) controls.hidden = false;
}

const root = document.querySelector('[data-pd]');
if (root) enhance(root);
