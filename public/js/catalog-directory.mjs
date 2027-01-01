import { readArchiveState, archiveStateUrl, directoryTerms, matchesDirectoryTerms } from '/js/catalog-search.mjs';
import { createDirectoryFavorites } from '/js/catalog-favorites.mjs';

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
  const favoriteEntries = new Map();
  const groups = [...toolbox.querySelectorAll('[data-group]')].map((element) => {
    const link = links.get(element.id);
    const item = link.closest('[data-toc-group]');
    const group = {
      element, link, item, bank: element.querySelector('.toolbox-bank'),
      branch: item.querySelector('.toolbox-toc-sub'),
      branchToggle: item.querySelector('[data-toc-branch]'),
      count: element.querySelector('[data-group-count]'),
      tocCount: link.querySelector('[data-count]'),
    };
    targets.set(element.id, group);
    group.shelves = [...element.querySelectorAll('[data-shelf]')].map((shelf) => {
      const shelfLink = links.get(shelf.id);
      const state = {
        element: shelf, group, link: shelfLink, item: shelfLink.closest('li'),
        tocCount: shelfLink.querySelector('[data-count]'),
        cards: [...shelf.querySelectorAll('[data-tool-card]')].map((card) => {
          const entry = { element: card, group, link: shelfLink };
          targets.set(card.id, entry);
          const button = card.querySelector('[data-directory-favorite]');
          if (button) {
            const link = card.querySelector('.toolbox-open');
            favoriteEntries.set(button.dataset.directoryFavorite, {
              button, title: link.querySelector('h3').textContent.trim(), href: link.href,
            });
          }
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
  const topic = toolbox.querySelector('[data-topic]');
  const topicIds = topic && Array.from(topic.options, option => option.value);
  const aliases = topic && JSON.parse(topic.dataset.aliases);
  let tag = '', query = '';
  const filtering = () => Boolean(query || tag);
  let editEntry = false;
  let composing = false;
  let inputFrame = 0;
  let outlineFrame = 0;
  let visitedURL = new URL(location.href);
  let anchor = null;
  let visibleGroups = groups;
  const favoriteStore = createDirectoryFavorites();
  const favoritePanel = toolbox.querySelector('[data-directory-favorites]');
  const favoriteKey = favoritePanel.querySelector('summary');
  const favoriteContent = favoritePanel.querySelector('.toolbox-favorites-panel');
  const favoriteEmpty = favoritePanel.querySelector('[data-favorite-empty]');
  const favoriteList = favoritePanel.querySelector('[data-favorite-list]');
  const favoriteCount = favoritePanel.querySelector('[data-favorite-count]');
  const section = toolbox.dataset.toolbox;
  // A cross-document snapshot can stall the first animation frame of an incremental game.
  if (section === 'games') {
    const incremental = toolbox.querySelectorAll('[data-group="incremental"] .toolbox-open');
    window.addEventListener('pageswap', ({ activation, viewTransition }) => {
      if (viewTransition && [...incremental].some(link => link.href === activation?.entry.url)) {
        // skipTransition rejects ready even when the navigation succeeds.
        viewTransition.ready.catch(error => { if (error.name !== 'AbortError') throw error; });
        viewTransition.skipTransition();
      }
    });
  }
  const removeLabel = favoritePanel.dataset.removeLabel;

  function renderFavoriteList() {
    const entries = favoriteStore.list(section).map(id => favoriteEntries.get(id)).filter(Boolean);
    favoriteEmpty.hidden = entries.length !== 0;
    favoriteCount.hidden = entries.length === 0;
    favoritePanel.toggleAttribute('data-saved', entries.length !== 0);
    favoriteCount.textContent = String(entries.length);
    favoriteCount.setAttribute('aria-label', favoritePanel.dataset.countLabel.replace('{count}', String(entries.length)));
    favoriteList.replaceChildren(...entries.map(entry => {
      const item = document.createElement('li');
      item.className = 'toolbox-favorite-item';
      const link = document.createElement('a');
      link.className = 'toolbox-favorite-link';
      link.href = entry.href;
      const title = document.createElement('span');
      title.textContent = entry.title;
      link.append(title);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'toolbox-favorite-remove';
      remove.dataset.favoriteRemove = favoriteStore.id(section, entry.button.dataset.directoryFavorite);
      remove.setAttribute('aria-label', `${removeLabel}: ${entry.title}`);
      remove.textContent = removeLabel;
      item.append(link, remove);
      return item;
    }));
    favoriteContent.removeAttribute('aria-busy');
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
      if (entry.saved === saved) continue;
      entry.saved = saved;
      button.setAttribute('aria-pressed', String(saved));
      button.classList.toggle('is-favorite', saved);
      button.title = saved ? button.dataset.labelRemove : button.dataset.labelAdd;
      button.setAttribute('aria-label', `${saved ? button.dataset.labelRemove : button.dataset.labelAdd}: ${title}`);
    }
    renderFavoriteList();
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
      const index = [...favoriteList.querySelectorAll('[data-favorite-remove]')].indexOf(remove);
      favoriteStore.toggleId(remove.dataset.favoriteRemove);
      const remaining = favoriteList.querySelectorAll('[data-favorite-remove]');
      (remaining[Math.min(index, remaining.length - 1)] || favoriteKey).focus();
    }
  });
  favoritePanel.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !favoritePanel.open) return;
    event.preventDefault();
    favoritePanel.open = false;
    favoriteKey.focus();
  });
  document.addEventListener('pointerdown', (event) => {
    if (favoritePanel.open && !favoritePanel.contains(event.target)) favoritePanel.open = false;
    if (sidebar.open && !sidebar.contains(event.target)) sidebar.open = false;
  });
  for (const panel of [sidebar, favoritePanel]) {
    panel.addEventListener('focusout', ({ relatedTarget }) => {
      if (panel.open && relatedTarget && !panel.contains(relatedTarget)) panel.open = false;
    });
  }
  favoriteStore.subscribe(syncFavorites);
  for (const entry of favoriteEntries.values()) entry.button.disabled = false;
  const restoreFocus = (previous) => {
    if (previous !== input && toolbox.contains(previous) && (previous.closest('[hidden]') || !previous.getClientRects().length)) input.focus({ preventScroll: true });
  };

  function syncBranches() {
    for (const group of groups) {
      const open = group.branch.contains(document.activeElement) ||
        (group.branchChoice ?? (filtering() ? !group.item.hidden : group === activeBranch));
      hidden(group.branch, !open);
      expanded(group.branchToggle, open);
    }
  }

  // Shelves use display: contents. Keep their stable URLs but anchor keyboard
  // focus, scroll and outline tracking to the first matching card's real box.
  const anchorBox = target => target.cards?.find(card => !card.element.hidden)?.element ?? target.element;

  function scheduleOutline() {
    if (!outlineFrame) outlineFrame = requestAnimationFrame(() => {
      outlineFrame = 0;
      if (sidebar.open) return;
      const line = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 26;
      let group;
      for (const candidate of visibleGroups) {
        if (candidate.element.getBoundingClientRect().top > line) break;
        group = candidate;
      }
      // A smooth jump can take several frames to bring the chosen shelf into view.
      // Track the passing groups without discarding the explicit destination.
      let selected;
      if (anchor && !anchor.element.closest('[hidden]')) {
        const { top, height } = anchorBox(anchor).getBoundingClientRect();
        if (height && top >= line - 64 && top < innerHeight) selected = anchor;
      }
      const branch = selected?.group ?? group ?? visibleGroups[0];
      const next = selected?.link ?? group?.link ?? overview;
      if (branch !== activeBranch) {
        activeBranch = branch;
        syncBranches();
      }
      if (next === activeLink) return;
      activeLink.removeAttribute('aria-current');
      next.setAttribute('aria-current', 'location');
      activeLink = next;
    });
  }

  function renderGroup(group, terms = []) {
    if (filtering() && group.beforeSearch === undefined) group.beforeSearch = group.bank.open;
    if (filtering()) group.bank.open = true;
    else if (group.beforeSearch !== undefined) {
      group.bank.open = group.beforeSearch;
      delete group.beforeSearch;
    }
    let groupCount = 0;
    for (const shelf of group.shelves) {
      let count = 0;
      for (const entry of shelf.cards) {
        let matches = true;
        if (query) {
          entry.words ??= directoryTerms(`${group.element.dataset.categoryTerms} ${shelf.element.dataset.categoryTerms} ${entry.element.dataset.terms}`);
          matches = matchesDirectoryTerms(entry.words, terms);
        }
        if (tag) matches &&= (entry.tags ??= entry.element.dataset.tags?.split('|') ?? []).includes(tag);
        hidden(entry.element, !matches);
        if (matches) count++;
      }
      hidden(shelf.element, count === 0);
      hidden(shelf.item, count === 0);
      text(shelf.tocCount, count);
      groupCount += count;
    }
    hidden(group.element, !groupCount);
    hidden(group.item, !groupCount);
    text(group.count, groupCount);
    text(group.tocCount, groupCount);
    return groupCount;
  }

  function render(nextQuery) {
    clear.disabled = !input.value;
    const nextTag = topic?.value ?? '';
    if (nextQuery === query && nextTag === tag) return;
    tag = nextTag;
    const focused = document.activeElement;
    query = nextQuery;
    const terms = directoryTerms(query);
    const matchedTotal = groups.reduce((total, group) => total + renderGroup(group, terms), 0);
    visibleGroups = groups.filter(({ element }) => !element.hidden);
    const noMatches = matchedTotal === 0;
    hidden(empty, !noMatches);
    const label = !filtering() ? totalLabel : noMatches ? toolbox.dataset.emptyLabel : matchedTotal === 1
      ? toolbox.dataset.singleLabel : toolbox.dataset.resultsLabel.replace('{count}', matchedTotal);
    text(overviewText, filtering() ? toolbox.dataset.matchesLabel : toolbox.dataset.overviewLabel);
    text(overviewCount, matchedTotal);
    toolbox.toggleAttribute('data-filtering', filtering());
    text(status, label);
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
    const bank = group?.bank ?? target.bank;
    if (bank) bank.open = true;
    if (target.element.closest('[hidden]')) return false;
    anchor = target;
    activeLink.removeAttribute('aria-current');
    activeLink = target.link;
    activeLink.setAttribute('aria-current', 'location');
    const branch = group;
    if (branch) {
      branch.branchChoice = undefined;
      activeBranch = branch;
      syncBranches();
    }
    const box = anchorBox(target);
    if (focus) box.focus({ preventScroll: true });
    box.scrollIntoView({ behavior: focus ? 'auto' : 'instant' });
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
    const changed = query !== next || tag !== (topic?.value ?? '');
    if (changed && compact.matches && !toc.contains(document.activeElement)) sidebar.open = false;
    render(next);
    if (!changed) return;
    const url = topic ? archiveStateUrl(location.href, { tag: tag || '*', query }) : new URL(location.href);
    const target = resolveTarget(url);
    if (filtering() && target?.element.closest('[hidden]')) {
      url.hash = '';
      anchor = null;
    } else if (!filtering() && target?.element.closest('[hidden]')) {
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
    if (topic) {
      const state = readArchiveState(url.href, topicIds, aliases);
      topic.value = state.tag === '*' ? '' : state.tag;
    }
    const next = (url.searchParams.get('q') ?? '').trim().slice(0, input.maxLength).trimEnd();
    if (input.value !== next) input.value = next;
    render(next);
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
    sidebar.open = false;
    showTarget(target, true);
    if (url.href !== location.href && !storeURL(url, true)) location.hash = url.hash;
    editEntry = false;
  });
  sidebar.addEventListener('toggle', () => {
    if (!sidebar.open) { scheduleOutline(); return; }
    if (activeLink.closest('[hidden]')) return;
    const bounds = toc.getBoundingClientRect();
    const row = activeLink.getBoundingClientRect();
    if (row.bottom > bounds.bottom) toc.scrollTop += row.bottom - bounds.bottom + 6;
    else if (row.top < bounds.top) toc.scrollTop -= bounds.top - row.top + 6;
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
    sidebar.open = false;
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
      reset();
    }
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!composing) updateQuery();
    editEntry = false;
  });
  if (topic) topic.disabled = false;
  topic?.addEventListener('change', () => { editEntry = false; updateQuery(); editEntry = false; });
  function reset() {
    if (topic) topic.value = '';
    input.value = '';
    input.focus();
    updateQuery();
  }
  clear.addEventListener('click', reset);
  toolbox.querySelector('[data-reset]').addEventListener('click', reset);
  window.addEventListener('popstate', () => readURL());
  window.addEventListener('hashchange', () => { if (visitedURL.href !== location.href) readURL(); });
  window.addEventListener('scroll', scheduleOutline, { passive: true });
  window.addEventListener('resize', scheduleOutline, { passive: true });

  sidebar.open = false;
  toolbox.dataset.ready = '';
  syncBranches();
  const draft = input.value;
  const dirty = draft !== input.defaultValue;
  readURL(true);
  if (dirty) { input.value = draft; updateQuery(); }
}
