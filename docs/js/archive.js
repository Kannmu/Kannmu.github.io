import { archiveStateUrl, readArchiveState, searchTerms, searchText } from './article-search.mjs';

const controls = document.querySelector('[data-arc-controls]');
if (controls) setupArchive(controls);

function setupArchive(controls) {
  const chips = [...controls.querySelectorAll('[data-arc-filter]')];
  const tags = chips.map((chip) => chip.dataset.arcFilter);
  const aliases = JSON.parse(controls.dataset.topicAliases || '{}');
  const search = controls.querySelector('#ar-q');
  const status = controls.querySelector('[data-arc-status]');
  const empty = controls.querySelector('[data-arc-empty]');
  const more = controls.querySelector('[data-arc-more]');
  const yearIndex = document.querySelector('[data-arc-years]');
  const links = new Map([...yearIndex.querySelectorAll('[data-arc-year-link]')].map((link) => [link.dataset.arcYearLink, link]));
  const years = [...document.querySelectorAll('[data-arc-station]')].map((section) => {
    const link = links.get(section.dataset.arcStation);
    return {
      section, link,
      counts: [section.querySelector('[data-arc-year-label]'), link.querySelector('[data-arc-year-label]')],
      rows: [...section.querySelectorAll('[data-arc-row]')].map((node) => ({
        node, tags: node.dataset.tags.split('|').filter(Boolean), text: searchText(node.dataset.arcSearch)
      }))
    };
  });
  const totals = new Map();
  for (const year of years) {
    for (const row of year.rows) {
      for (const tag of row.tags) totals.set(tag, (totals.get(tag) || 0) + 1);
    }
  }
  for (const chip of chips) {
    const key = chip.dataset.arcFilter;
    if (key === '*') continue;
    const count = totals.get(key) || 0;
    chip.querySelector('sup').textContent = count;
    chip.dataset.arcMinor = count === 1 ? '1' : '0';
  }

  let tag, expanded = false, composing = false;
  const countLabel = (count) => `${count} ${count === 1 ? controls.dataset.one : controls.dataset.many}`;

  function visible(node, show) {
    node.hidden = !show;
    // Some existing layout rules override the browser's `[hidden]` display.
    node.style.display = show ? '' : 'none';
  }

  function applyChips() {
    for (const chip of chips) {
      const key = chip.dataset.arcFilter;
      chip.setAttribute('aria-pressed', String(tag === key));
      visible(chip, key === '*' || (totals.get(key) > 0 && (expanded || chip.dataset.arcMinor !== '1' || key === tag)));
    }
    more.setAttribute('aria-expanded', String(expanded));
    more.textContent = expanded ? more.dataset.hide : more.dataset.show;
  }

  function apply() {
    const terms = searchTerms(search.value);
    let total = 0;
    for (const year of years) {
      let shown = 0;
      for (const row of year.rows) {
        const matches = (tag === '*' || row.tags.includes(tag)) && terms.every((word) => row.text.includes(word));
        row.node.hidden = !matches;
        if (matches) shown++;
      }
      for (const counter of year.counts) counter.textContent = countLabel(shown);
      visible(year.link, shown > 0);
      visible(year.section, shown > 0);
      total += shown;
    }
    visible(yearIndex, total > 0);
    empty.hidden = total !== 0;
    status.textContent = total ? countLabel(total) : controls.dataset.noResults;
    applyChips();
  }

  function updateUrl() {
    const url = archiveStateUrl(location.href, { tag, query: search.value });
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function syncLocation() {
    const state = readArchiveState(location.href, tags, aliases);
    tag = state.tag;
    search.value = state.query;
    expanded ||= chips.some((chip) => chip.dataset.arcMinor === '1' && chip.dataset.arcFilter === tag);
    apply();
  }

  function applySearch() {
    if (composing) return;
    apply();
    updateUrl();
  }

  more.hidden = !chips.some((chip) => chip.dataset.arcMinor === '1');
  more.addEventListener('click', () => { expanded = !expanded; applyChips(); });
  chips.forEach((chip) => chip.addEventListener('click', () => {
    tag = tag === chip.dataset.arcFilter ? '*' : chip.dataset.arcFilter;
    apply();
    updateUrl();
    if (chip.hidden) chips[0].focus();
  }));
  search.addEventListener('input', (event) => { if (!event.isComposing) applySearch(); });
  search.addEventListener('compositionstart', () => { composing = true; });
  search.addEventListener('compositionend', () => { composing = false; applySearch(); });
  empty.querySelector('[data-arc-reset]').addEventListener('click', () => {
    tag = '*';
    search.value = '';
    search.focus();
    applySearch();
  });
  window.addEventListener('popstate', syncLocation);
  syncLocation();
  controls.hidden = false;
}
