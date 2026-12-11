import { archiveStateUrl, readArchiveState, searchTerms, searchText } from './article-search.mjs';

const controls = document.querySelector('[data-arc-controls]');
if (controls) setupArchive(controls);

function setupArchive(controls) {
  const chips = new Map([...controls.querySelectorAll('[data-arc-filter]')].map((chip) => [chip.dataset.arcFilter, chip]));
  const tags = [...chips.keys()];
  const aliases = JSON.parse(controls.dataset.topicAliases || '{}');
  const search = controls.querySelector('#ar-q');
  const status = controls.querySelector('[data-arc-status]');
  const empty = controls.querySelector('[data-arc-empty]');
  const disclosure = controls.querySelector('[data-arc-more]');
  const activeTopic = disclosure?.querySelector('[data-arc-active-topic]');
  const main = controls.closest('main');
  const yearIndex = main.querySelector('[data-arc-years]');
  const links = new Map([...yearIndex.querySelectorAll('[data-arc-year-link]')].map((link) => [link.dataset.arcYearLink, link]));
  const years = [...main.querySelectorAll('[data-arc-station]')].map((section) => {
    const link = links.get(section.dataset.arcStation);
    return {
      section, link,
      counts: [section.querySelector('[data-arc-year-label]'), link.querySelector('[data-arc-year-label]')],
      rows: [...section.querySelectorAll('[data-arc-row]')].map((node) => ({ node, tags: node.dataset.tags.split('|') }))
    };
  });

  let tag, currentChip, timer, appliedKey;
  let composing = false;
  let query = '';
  const countLabel = (count) => `${count} ${count === 1 ? controls.dataset.one : controls.dataset.many}`;
  const text = (node, value) => { if (node.textContent !== value) node.textContent = value; };
  const hide = (node, hidden) => { if (node.hidden !== hidden) node.hidden = hidden; };

  function apply() {
    const terms = searchTerms(query);
    const key = JSON.stringify([tag, terms]);
    if (key === appliedKey) return;
    appliedKey = key;
    const focused = document.activeElement;
    main.toggleAttribute('data-arc-filtered', tag !== '*' || terms.length > 0);
    const chip = chips.get(tag);
    if (chip !== currentChip) {
      currentChip?.setAttribute('aria-pressed', 'false');
      chip.setAttribute('aria-pressed', 'true');
      currentChip = chip;
      if (activeTopic) {
        const minorSelected = disclosure.contains(chip);
        hide(activeTopic, !minorSelected);
        if (minorSelected) text(activeTopic, `: ${chip.textContent}`);
      }
    }

    let total = 0;
    for (const year of years) {
      let shown = 0;
      for (const row of year.rows) {
        const topicMatches = tag === '*' || row.tags.includes(tag);
        const matches = topicMatches && (!terms.length || terms.every((word) =>
          (row.text ??= searchText(row.node.dataset.arcSearch)).includes(word)));
        hide(row.node, !matches);
        if (matches) shown++;
      }
      const count = countLabel(shown);
      for (const counter of year.counts) text(counter, count);
      hide(year.link, shown === 0);
      hide(year.section, shown === 0);
      total += shown;
    }
    hide(yearIndex, total === 0);
    hide(empty, total !== 0);
    text(status, total ? countLabel(total) : controls.dataset.noResults);
    // Back/forward can remove the link a keyboard user was on.
    if (!controls.hidden && focused?.closest('[hidden]')) search.focus({ preventScroll: true });
  }

  function commit() {
    clearTimeout(timer);
    if (!composing) query = search.value;
    apply();
    const url = archiveStateUrl(location.href, { tag, query });
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(commit, 130);
  }

  function syncLocation() {
    const state = readArchiveState(location.href, tags, aliases);
    if (state.tag === tag && state.query === query.trim()) return;
    clearTimeout(timer);
    tag = state.tag;
    search.value = query = state.query;
    if (tag !== '*') controls.querySelector('[data-topic-bank]').open = true;
    if (disclosure?.contains(chips.get(tag))) disclosure.open = true;
    apply();
  }

  for (const [key, chip] of chips) {
    chip.addEventListener('click', () => {
      tag = tag === key ? '*' : key;
      commit();
    });
  }
  search.addEventListener('input', (event) => { if (!composing && !event.isComposing) schedule(); });
  search.addEventListener('compositionstart', () => { composing = true; clearTimeout(timer); });
  search.addEventListener('compositionend', () => { composing = false; schedule(); });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !composing && !event.isComposing) commit();
  });
  empty.querySelector('[data-arc-reset]').addEventListener('click', () => {
    tag = '*';
    search.value = '';
    search.focus();
    commit();
  });
  window.addEventListener('popstate', syncLocation);
  const draft = search.value;
  const dirty = draft !== search.defaultValue;
  syncLocation();
  if (dirty) { search.value = draft; commit(); }
}
