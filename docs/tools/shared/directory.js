import { directoryTerms, matchesDirectoryTerms } from './directory-search.mjs';
import { createDirectoryFavorites } from './directory-favorites.mjs';

const toolbox = document.querySelector('[data-toolbox]');
const toc = toolbox?.querySelector('.toolbox-toc');
if (toc) enhanceDirectory(toolbox, toc);

function enhanceDirectory(toolbox, toc) {
  const form = toolbox.querySelector('.toolbox-search');
  const input = form.elements.q;
  const clear = form.querySelector('[data-clear]');
  const status = toolbox.querySelector('#toolbox-status');
  const totalLabel = status.textContent;
  const empty = toolbox.querySelector('.toolbox-empty');
  const sidebar = toc.closest('details');
  const summary = sidebar.querySelector('summary');
  const compact = matchMedia('(max-width: 760px)');
  const overview = toc.querySelector('[data-toc-overview]');
  const overviewCount = overview.querySelector('[data-count]');
  const overviewText = overview.querySelector('[data-overview-text]');
  const heading = document.getElementById(overview.hash.slice(1));
  const links = new Map([...toc.querySelectorAll('[data-toc-link]')].map((link) => [link.hash.slice(1), link]));
  const targets = new Map([[heading.id, { element: heading, link: overview }]]);
  const groups = [...toolbox.querySelectorAll('[data-group]')].map((element) => {
    const link = links.get(element.id);
    const item = link.closest('[data-toc-group]');
    const button = element.querySelector('[data-more]');
    const group = {
      element, link, item, button, expanded: true,
      branch: item.querySelector('.toolbox-toc-sub'),
      branchToggle: item.querySelector('[data-toc-branch]'),
      count: element.querySelector('[data-group-count]'),
      tocCount: link.querySelector('[data-count]'),
      label: button?.querySelector('[data-more-text]'),
    };
    targets.set(element.id, group);
    group.shelves = [...element.querySelectorAll('[data-shelf]')].map((shelf) => {
      const shelfLink = links.get(shelf.id);
      const state = {
        element: shelf, group, link: shelfLink, item: shelfLink.closest('li'),
        tocCount: shelfLink.querySelector('[data-count]'),
        cards: [...shelf.querySelectorAll('[data-tool-card]')].map((card) => {
          const favoriteId = card.querySelector('[data-directory-favorite]')?.dataset.directoryFavorite;
          const entry = { element: card, group, link: shelfLink, preview: card.hasAttribute('data-preview'), id: favoriteId };
          targets.set(card.id, entry);
          return entry;
        }),
      };
      targets.set(shelf.id, state);
      return state;
    });
    return group;
  });
  const branchGroups = new Map(groups.map((group) => [group.branchToggle, group]));
  let activeLink = overview;
  let activeBranch = groups[0];
  let query = '';
  let favoritesOnly = false;
  let editEntry = false;
  let composing = false;
  let inputFrame = 0;
  let outlineFrame = 0;
  let announceTimer = 0;
  let visitedURL = new URL(location.href);
  let anchor = null;
  let visibleGroups = groups;
  const favoriteStore = createDirectoryFavorites();
  const favoritePanel = toolbox.querySelector('[data-directory-favorites]');
  const favoriteList = favoritePanel.querySelector('[data-favorite-list]');
  const favoriteEmpty = favoritePanel.querySelector('[data-favorite-empty]');
  const favoriteCount = favoritePanel.querySelector('[data-favorite-count]');
  const favoriteFilter = toolbox.querySelector('[data-favorites-only]');
  const favoriteEntries = new Map([...toolbox.querySelectorAll('[data-tool-card]')].map(card => {
    const button = card.querySelector('[data-directory-favorite]');
    const link = card.querySelector('.toolbox-open');
    const title = link?.querySelector('span:last-of-type')?.textContent.trim() || button?.dataset.directoryFavorite || '';
    return [button?.dataset.directoryFavorite, {
      id: button?.dataset.directoryFavorite,
      button,
      title,
      href: link?.href,
      icon: link?.querySelector('svg'),
    }];
  }).filter(([id]) => id));
  const section = toolbox.dataset.toolbox;
  const removeLabel = favoritePanel.dataset.removeLabel;

  function renderFavoriteList() {
    const entries = favoriteStore.list(section).map(id => favoriteEntries.get(id)).filter(Boolean);
    favoriteCount.textContent = String(entries.length);
    favoriteCount.setAttribute('aria-label', favoritePanel.dataset.countLabel.replace('{count}', String(entries.length)));
    hidden(favoriteEmpty, entries.length > 0);
    favoriteList.replaceChildren(...entries.map(entry => {
      const item = document.createElement('li');
      item.className = 'toolbox-favorite-item';
      const link = document.createElement('a');
      link.className = 'toolbox-favorite-link';
      link.href = entry.href;
      const title = document.createElement('span');
      title.textContent = entry.title;
      link.append(title);
      if (entry.icon) link.append(entry.icon.cloneNode(true));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'toolbox-favorite-remove';
      remove.dataset.favoriteRemove = favoriteStore.id(section, entry.button.dataset.directoryFavorite);
      remove.setAttribute('aria-label', `${removeLabel}: ${entry.title}`);
      remove.textContent = removeLabel;
      item.append(link, remove);
      return item;
    }));
  }

  const text = (node, value) => { if (node.textContent !== String(value)) node.textContent = value; };
  const hidden = (node, value) => { if (node.hidden !== value) node.hidden = value; };
  const expanded = (node, value) => {
    if (node.getAttribute('aria-expanded') !== String(value)) node.setAttribute('aria-expanded', value);
  };
  function syncFavorites() {
    for (const [id, entry] of favoriteEntries) {
      const { button, title } = entry;
      const saved = favoriteStore.has(section, id);
      button.setAttribute('aria-pressed', String(saved));
      button.classList.toggle('is-favorite', saved);
      button.title = saved ? button.dataset.labelRemove : button.dataset.labelAdd;
      button.setAttribute('aria-label', `${saved ? button.dataset.labelRemove : button.dataset.labelAdd}: ${title}`);
    }
    renderFavoriteList();
    if (favoritesOnly) render(query, false, true);
  }
  toolbox.addEventListener('click', event => {
    const button = event.target.closest('[data-directory-favorite]');
    if (button && toolbox.contains(button)) {
      event.preventDefault();
      event.stopPropagation();
      favoriteStore.toggle(section, button.dataset.directoryFavorite);
      return;
    }
    const remove = event.target.closest('[data-favorite-remove]');
    if (remove && favoriteList.contains(remove)) {
      event.preventDefault();
      favoriteStore.toggleId(remove.dataset.favoriteRemove);
    }
  });
  favoriteStore.subscribe(syncFavorites);
  favoritePanel.hidden = false;
  favoritePanel.inert = false;
  favoritePanel.removeAttribute('aria-hidden');
  for (const entry of favoriteEntries.values()) entry.button.hidden = false;
  favoriteFilter.addEventListener('change', () => {
    favoritesOnly = favoriteFilter.checked;
    render(query, false, true);
  });
  const restoreFocus = (previous) => {
    const destination = favoritesOnly ? favoriteFilter : input;
    if (previous !== destination && toolbox.contains(previous) && previous.closest('[hidden]')) destination.focus({ preventScroll: true });
  };

  function syncBranches() {
    for (const group of groups) {
      const open = group.branch.contains(document.activeElement) ||
        (group.branchChoice ?? (query ? !group.item.hidden : group === activeBranch));
      hidden(group.branch, !open);
      expanded(group.branchToggle, open);
    }
  }

  function scheduleOutline() {
    if (!outlineFrame) outlineFrame = requestAnimationFrame(() => {
      outlineFrame = 0;
      const line = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 26;
      let group;
      for (const candidate of visibleGroups) {
        if (candidate.element.getBoundingClientRect().top > line) break;
        group = candidate;
      }
      // Keep an explicit shelf/card choice while its start is still visible, including near page end.
      if (anchor && !anchor.element.closest('[hidden]')) {
        const top = anchor.element.getBoundingClientRect().top;
        if (top < line - 64 || top >= innerHeight) anchor = null;
      }
      const branch = anchor?.group ?? (anchor?.button !== undefined ? anchor : null) ?? group ?? visibleGroups[0];
      const next = anchor?.link ?? group?.link ?? overview;
      if (branch !== activeBranch) {
        activeBranch = branch;
        syncBranches();
      }
      if (next === activeLink) return;
      activeLink.removeAttribute('aria-current');
      next.setAttribute('aria-current', 'location');
      activeLink = next;
      if (!compact.matches && sidebar.open && !activeLink.closest('[hidden]')) {
        const bounds = toc.getBoundingClientRect();
        const row = activeLink.getBoundingClientRect();
        if (row.bottom > bounds.bottom) toc.scrollTop += row.bottom - bounds.bottom + 6;
        else if (row.top < bounds.top) toc.scrollTop -= bounds.top - row.top + 6;
      }
    });
  }

  function renderGroup(group, terms = []) {
    let groupCount = 0;
    let visible = false;
    for (const shelf of group.shelves) {
      let count = 0;
      let showing = 0;
      for (const entry of shelf.cards) {
        let matches = true;
        if (query) {
          entry.words ??= directoryTerms(`${group.element.dataset.categoryTerms} ${shelf.element.dataset.categoryTerms} ${entry.element.dataset.terms}`);
          matches = matchesDirectoryTerms(entry.words, terms);
        }
        if (matches && favoritesOnly && !favoriteStore.has(section, entry.id)) matches = false;
        const show = matches && (query || favoritesOnly || group.expanded || entry.preview);
        hidden(entry.element, !show);
        if (matches) count++;
        if (show) showing++;
      }
      hidden(shelf.element, showing === 0);
      // TOC links can reveal a shelf that has been manually collapsed, even when it has no previews.
      hidden(shelf.item, count === 0);
      if (shelf.showing !== showing) {
        if (showing === shelf.cards.length) shelf.element.style.removeProperty('--shelf-visible');
        else shelf.element.style.setProperty('--shelf-visible', showing);
        shelf.showing = showing;
      }
      text(shelf.tocCount, count);
      groupCount += count;
      visible ||= showing > 0;
    }
    hidden(group.element, !visible);
    hidden(group.item, !visible);
    text(group.count, groupCount);
    text(group.tocCount, groupCount);
    if (group.button) {
      hidden(group.button, Boolean(query || favoritesOnly));
      expanded(group.button, group.expanded);
      text(group.label, group.expanded ? toolbox.dataset.lessLabel
        : toolbox.dataset.moreLabel.replace('{count}', group.button.dataset.more));
    }
    return groupCount;
  }

  function render(nextQuery, announce = true, force = false) {
    clear.disabled = !input.value;
    if (nextQuery === query && !force) return;
    const focused = document.activeElement;
    query = nextQuery;
    const terms = directoryTerms(query);
    const matchedTotal = groups.reduce((total, group) => total + renderGroup(group, terms), 0);
    visibleGroups = groups.filter(({ element }) => !element.hidden);
    const noMatches = matchedTotal === 0;
    hidden(empty, !noMatches);
    if (anchor?.element.closest('[hidden]')) anchor = null;
    const filtering = Boolean(query || favoritesOnly);
    const label = !filtering ? totalLabel : noMatches
      ? favoritesOnly && !query ? toolbox.dataset.favoritesEmptyLabel : toolbox.dataset.emptyLabel
      : matchedTotal === 1 ? toolbox.dataset.singleLabel : toolbox.dataset.resultsLabel.replace('{count}', matchedTotal);
    const overviewLabel = query ? toolbox.dataset.matchesLabel : favoritesOnly
      ? toolbox.dataset.favoritesLabel.replace('{count}', matchedTotal)
      : toolbox.dataset.overviewLabel;
    text(overviewText, overviewLabel);
    text(overviewCount, matchedTotal);
    clearTimeout(announceTimer);
    if (announce) announceTimer = setTimeout(() => text(status, label), 180);
    else text(status, label);
    restoreFocus(focused);
    syncBranches();
    scheduleOutline();
  }

  function resolveTarget(url) {
    try { return targets.get(decodeURIComponent(url.hash.slice(1))); }
    catch { return undefined; }
  }

  function showTarget(target, focus = false) {
    if (!target) return false;
    const group = target.group;
    if (target.element.closest('[hidden]') && !query && group?.button) {
      group.expanded = true;
      renderGroup(group);
    }
    if (target.element.closest('[hidden]')) return false;
    anchor = target;
    const branch = group ?? (target.button !== undefined ? target : null);
    if (branch) {
      branch.branchChoice = undefined;
      activeBranch = branch;
      syncBranches();
    }
    if (focus) target.element.focus({ preventScroll: true });
    target.element.scrollIntoView({ behavior: 'instant' });
    scheduleOutline();
    return true;
  }

  function storeURL(url, push = false) {
    if (url.href === location.href) return false;
    try {
      history[push ? 'pushState' : 'replaceState'](history.state, '', url);
      visitedURL = url;
      return true;
    } catch {
      return false;
    }
  }

  function updateQuery() {
    if (inputFrame) cancelAnimationFrame(inputFrame);
    inputFrame = 0;
    const next = input.value.trim();
    const changed = query !== next;
    if (changed && compact.matches && !toc.contains(document.activeElement)) sidebar.open = false;
    render(next);
    if (!changed) return;
    const url = new URL(location.href);
    const target = resolveTarget(url);
    if (query && target?.element.closest('[hidden]')) {
      url.hash = '';
      anchor = null;
    } else if (!query && target?.element.closest('[hidden]')) {
      showTarget(target);
    }
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    if (storeURL(url, !editEntry)) editEntry = true;
  }

  function readURL(initial = false) {
    if (inputFrame) cancelAnimationFrame(inputFrame);
    inputFrame = 0;
    editEntry = false;
    const url = new URL(location.href);
    const previous = visitedURL;
    visitedURL = url;
    if (toolbox.dataset.toolbox === 'tools' && !url.hash) {
      // Keep old group-filter and directory position links working.
      const oldGroup = `sp-tools-${url.searchParams.get('group')}`;
      const floor = Number(url.searchParams.get('sp'));
      const legacy = ['index', 'visual', 'generative', 'index', 'data', 'life'];
      if (links.has(oldGroup)) url.hash = oldGroup;
      else if (Number.isInteger(floor) && floor > 0) url.hash = `sp-tools-${legacy[Math.min(floor, legacy.length) - 1]}`;
      if (url.hash) {
        url.searchParams.delete('group');
        url.searchParams.delete('sp');
        storeURL(url);
      }
    }
    const next = (url.searchParams.get('q') ?? '').trim().slice(0, input.maxLength).trimEnd();
    if (input.value !== next) input.value = next;
    render(next, !initial);
    const target = resolveTarget(url);
    if (target && (initial || previous.hash !== url.hash || previous.search !== url.search)) {
      if (!showTarget(target)) {
        anchor = null;
        if (initial) heading.scrollIntoView({ behavior: 'instant' });
      }
    } else if (!target) {
      anchor = null;
    }
    scheduleOutline();
  }

  for (const group of groups) {
    group.branchToggle.hidden = false;
    if (!group.button) continue;
    group.button.hidden = false;
    group.button.addEventListener('click', () => {
      group.expanded = !group.expanded;
      renderGroup(group);
      if (anchor?.element.closest('[hidden]')) anchor = null;
      scheduleOutline();
    });
  }
  toc.addEventListener('click', (event) => {
    const group = branchGroups.get(event.target.closest('[data-toc-branch]'));
    if (group) {
      group.branchChoice = group.branch.hidden;
      if (!group.branchChoice && group.branch.contains(document.activeElement)) {
        group.branchToggle.focus({ preventScroll: true });
      }
      syncBranches();
      scheduleOutline();
      return;
    }
    const link = event.target.closest('[data-toc-link]');
    if (!link || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const url = new URL(link.hash, location.href);
    const target = resolveTarget(url);
    if (!target) return;
    event.preventDefault();
    if (compact.matches) sidebar.open = false;
    showTarget(target, true);
    if (url.href !== location.href && !storeURL(url, true)) location.hash = url.hash;
    editEntry = false;
  });
  sidebar.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && sidebar.open) {
      event.preventDefault();
      sidebar.open = false;
      summary.focus();
    }
  });
  compact.addEventListener('change', () => {
    if (compact.matches && toc.contains(document.activeElement)) summary.focus({ preventScroll: true });
    sidebar.open = !compact.matches;
    scheduleOutline();
  });
  input.addEventListener('input', (event) => {
    if (!composing && !event.isComposing && !inputFrame) inputFrame = requestAnimationFrame(updateQuery);
  });
  input.addEventListener('compositionstart', () => {
    composing = true;
    if (inputFrame) cancelAnimationFrame(inputFrame);
    inputFrame = 0;
  });
  input.addEventListener('compositionend', () => { composing = false; updateQuery(); });
  input.addEventListener('blur', () => {
    if (inputFrame && !composing) updateQuery();
    editEntry = false;
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !composing && !event.isComposing && input.value) {
      event.preventDefault();
      clearSearch();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!composing) updateQuery();
    editEntry = false;
  });
  function clearSearch() {
    input.value = '';
    input.focus();
    updateQuery();
  }
  function reset() {
    input.value = '';
    favoritesOnly = false;
    favoriteFilter.checked = false;
    input.focus();
    if (query) updateQuery();
    else render('', false, true);
  }
  clear.addEventListener('click', clearSearch);
  toolbox.querySelector('[data-reset]').addEventListener('click', reset);
  window.addEventListener('popstate', () => readURL());
  window.addEventListener('hashchange', () => { if (visitedURL.href !== location.href) readURL(); });
  window.addEventListener('scroll', scheduleOutline, { passive: true });
  window.addEventListener('resize', scheduleOutline, { passive: true });

  sidebar.open = !compact.matches;
  form.hidden = false;
  toolbox.dataset.ready = '';
  syncBranches();
  readURL(true);
}
