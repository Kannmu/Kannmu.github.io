const toolbox = document.querySelector('[data-toolbox]');
const toc = toolbox?.querySelector('.toolbox-toc');
if (toc) {
  const form = toolbox.querySelector('.toolbox-search');
  const input = form.elements.q;
  const clear = form.querySelector('[data-clear]');
  const status = toolbox.querySelector('.toolbox-results');
  const empty = toolbox.querySelector('.toolbox-empty');
  const sidebar = toc.closest('.toolbox-sidebar');
  const tocToggle = toolbox.querySelector('[data-toc-toggle]');
  const compact = matchMedia('(max-width: 760px)');
  // Use word prefixes for Latin terms, while Han terms can match inside a phrase.
  const tokens = (value) => value.normalize('NFKC').toLowerCase().normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/(\p{Script=Han}+)/gu, ' $1 ')
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const han = /^\p{Script=Han}/u;
  const matchesTerm = (words, term) => words.some((word) => han.test(term) ? word.includes(term) : word.startsWith(term));
  const links = new Map([...toc.querySelectorAll('[data-toc-link]')].map((link) => [link.hash, link]));
  const overview = links.get('#sp-tools-index');
  const overviewText = overview.querySelector('[data-overview-text]');
  const overviewCount = overview.querySelector('[data-count]');
  const outlineLink = (element) => links.get(`#${element.id}`);
  const groups = [...toolbox.querySelectorAll('[data-group]')].map((element) => {
    const button = element.querySelector('[data-more]');
    const link = outlineLink(element);
    const item = link.closest('[data-toc-group]');
    return {
      element,
      link,
      item,
      branchToggle: item.querySelector('[data-toc-branch]'),
      count: element.querySelector('[data-group-count]'),
      tocCount: link.querySelector('[data-count]'),
      branch: item.querySelector('.toolbox-toc-sub'),
      button,
      label: button?.querySelector('[data-more-text]'),
      expanded: false,
      shelves: [...element.querySelectorAll('[data-shelf]')].map((shelf) => {
        const shelfLink = outlineLink(shelf);
        return {
          element: shelf,
          item: shelfLink.closest('li'),
          tocCount: shelfLink.querySelector('[data-count]'),
          cards: [...shelf.querySelectorAll('[data-tool-card]')].map((card) => ({
            card,
            preview: card.hasAttribute('data-preview'),
            words: tokens(`${element.dataset.categoryTerms} ${shelf.dataset.categoryTerms} ${card.dataset.terms}`),
          })),
        };
      }),
    };
  });
  const byElement = new Map(groups.map((group) => [group.element, group]));
  const byBranchToggle = new Map(groups.map((group) => [group.branchToggle, group]));
  let current = overview;
  let activeBranch;
  let frame = 0;
  let searching = false;
  let composing = false;
  let renderedQuery;

  function syncBranches() {
    for (const group of groups) {
      const open = group.branch.contains(document.activeElement)
        || (group.branchChoice ?? (searching ? !group.item.hidden : group === activeBranch));
      group.branch.hidden = !open;
      group.branchToggle.hidden = false;
      group.branchToggle.setAttribute('aria-expanded', String(open));
    }
  }

  function updateOutline() {
    frame = 0;
    const offset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const line = offset + 24;
    let nextGroup;
    for (const group of groups) {
      if (group.element.hidden) continue;
      if (group.element.getBoundingClientRect().top > line) break;
      nextGroup = group;
    }
    const branch = nextGroup ?? groups.find(({ element }) => !element.hidden);
    if (branch !== activeBranch) {
      activeBranch = branch;
      syncBranches();
    }
    let next = nextGroup?.link ?? overview;
    // Several subcategories can share a row; highlight the one the reader chose.
    const selected = links.get(location.hash);
    const target = selected && hashTarget();
    if (target?.matches('[data-shelf]') && !target.hidden && !selected.closest('[hidden]')) {
      const top = target.getBoundingClientRect().top;
      if (top >= offset - 12 && top <= line) next = selected;
    }
    if (next === current) return;
    current.removeAttribute('aria-current');
    next.setAttribute('aria-current', 'location');
    current = next;
    if (!compact.matches) {
      const bounds = toc.getBoundingClientRect();
      const row = current.getBoundingClientRect();
      if (row.bottom > bounds.bottom) toc.scrollTop += row.bottom - bounds.bottom + 6;
      else if (row.top < bounds.top) toc.scrollTop -= bounds.top - row.top + 6;
    }
  }

  function scheduleOutline() {
    if (!frame) frame = requestAnimationFrame(updateOutline);
  }

  function render() {
    const query = input.value.trim();
    renderedQuery = query;
    const terms = [...new Set(tokens(query))];
    searching = query.length > 0;
    let total = 0;
    for (const group of groups) {
      let groupCount = 0;
      let groupVisible = false;
      for (const shelf of group.shelves) {
        let count = 0;
        let visibleCount = 0;
        for (const { card, preview, words } of shelf.cards) {
          const matches = !searching || (terms.length > 0 && terms.every((term) => matchesTerm(words, term)));
          card.hidden = !matches || (!searching && !group.expanded && !preview);
          if (matches) count++;
          if (!card.hidden) visibleCount++;
        }
        shelf.element.hidden = visibleCount === 0;
        shelf.element.style.setProperty('--shelf-size', Math.max(1, visibleCount));
        shelf.item.hidden = count === 0;
        shelf.tocCount.textContent = count;
        groupCount += count;
        groupVisible ||= visibleCount > 0;
      }
      group.element.hidden = !groupVisible;
      group.item.hidden = group.element.hidden;
      group.count.textContent = groupCount;
      group.tocCount.textContent = groupCount;
      if (group.button) {
        group.button.hidden = searching;
        group.button.setAttribute('aria-expanded', String(group.expanded));
        group.label.textContent = group.expanded ? toolbox.dataset.lessLabel
          : toolbox.dataset.moreLabel.replace('{count}', group.button.dataset.more);
      }
      total += groupCount;
    }
    overviewText.textContent = searching ? toolbox.dataset.matchesLabel : toolbox.dataset.overviewLabel;
    overviewCount.textContent = total;
    clear.hidden = input.value.length === 0;
    const noMatches = searching && total === 0;
    empty.hidden = !noMatches;
    sidebar.hidden = noMatches;
    if (noMatches && compact.matches) setTocOpen(false);
    status.classList.toggle('sr-only', !searching || noMatches);
    const text = !searching ? toolbox.dataset.totalLabel : noMatches ? toolbox.dataset.emptyLabel
      : total === 1 ? toolbox.dataset.singleLabel : toolbox.dataset.resultsLabel.replace('{count}', total);
    if (status.textContent !== text) status.textContent = text;
    syncBranches();
    scheduleOutline();
  }

  function setTocOpen(open) {
    toc.hidden = !open;
    tocToggle.setAttribute('aria-expanded', String(open));
  }

  function writeQuery() {
    const query = input.value.trim();
    const url = new URL(location.href);
    if (query !== renderedQuery) {
      if (compact.matches) setTocOpen(false);
      render();
      // A copied search URL should not point to a category or card it has filtered out.
      const target = hashTarget();
      if (!query) reveal(target);
      else if (target?.matches('[data-group], [data-shelf], [data-tool-card]') && target.closest('[hidden]')) url.hash = '';
    } else {
      clear.hidden = input.value.length === 0;
    }
    if (query && url.searchParams.get('q') !== query) url.searchParams.set('q', query);
    else if (!query && url.searchParams.has('q')) url.searchParams.delete('q');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function readQuery() {
    const next = (new URLSearchParams(location.search).get('q') || '').slice(0, input.maxLength);
    if (input.value !== next) input.value = next;
    if (next.trim() !== renderedQuery) render();
    else clear.hidden = next.length === 0;
  }

  function reveal(target) {
    if (!target?.closest('[hidden]') || input.value.trim()) return false;
    const group = byElement.get(target.closest('[data-group]'));
    if (!group?.button) return false;
    group.expanded = true;
    render();
    return true;
  }

  function hashTarget() {
    const target = document.getElementById(location.hash.slice(1));
    return toolbox.contains(target) ? target : null;
  }

  for (const group of groups) group.button?.addEventListener('click', () => {
    group.expanded = !group.expanded;
    render();
  });
  toc.addEventListener('click', (event) => {
    const group = byBranchToggle.get(event.target.closest('[data-toc-branch]'));
    if (group) {
      group.branchChoice = group.branch.hidden;
      syncBranches();
      scheduleOutline();
      return;
    }
    const link = event.target.closest('[data-toc-link]');
    if (!link || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = document.getElementById(link.hash.slice(1));
    reveal(target);
    const branch = byElement.get(target.closest('[data-group]'));
    if (branch) {
      branch.branchChoice = undefined;
      activeBranch = branch;
      syncBranches();
    }
    target.focus({ preventScroll: true });
    if (compact.matches) setTocOpen(false);
    scheduleOutline();
  });
  tocToggle.addEventListener('click', () => setTocOpen(toc.hidden));
  sidebar.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && compact.matches && !toc.hidden) {
      event.preventDefault();
      setTocOpen(false);
      tocToggle.focus();
    }
  });
  compact.addEventListener('change', () => {
    const focusInToc = toc.contains(document.activeElement);
    setTocOpen(!compact.matches);
    if (compact.matches && focusInToc) tocToggle.focus();
    scheduleOutline();
  });
  input.addEventListener('input', (event) => {
    if (!composing && !event.isComposing) writeQuery();
  });
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; writeQuery(); });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !composing && !event.isComposing && input.value) {
      event.preventDefault();
      reset();
    }
  });
  form.addEventListener('submit', (event) => event.preventDefault());
  function reset() {
    input.value = '';
    writeQuery();
    input.focus();
  }
  clear.addEventListener('click', reset);
  toolbox.querySelector('[data-reset]').addEventListener('click', reset);
  window.addEventListener('popstate', readQuery);
  window.addEventListener('hashchange', () => {
    const target = hashTarget();
    if (reveal(target)) target.scrollIntoView({ behavior: 'instant' });
    scheduleOutline();
  });
  window.addEventListener('scroll', scheduleOutline, { passive: true });
  window.addEventListener('resize', scheduleOutline, { passive: true });

  toolbox.querySelector('.toolbox-toolbar').hidden = false;
  tocToggle.hidden = false;
  setTocOpen(!compact.matches);

  // Migrate old group-filter and directory-position URLs to real anchors.
  const url = new URL(location.href);
  if (!url.hash) {
    const oldGroup = `#sp-tools-${url.searchParams.get('group')}`;
    const floor = Number(url.searchParams.get('sp'));
    const legacy = ['index', 'visual', 'generative', 'index', 'data', 'life'];
    if (links.has(oldGroup)) url.hash = oldGroup;
    else if (Number.isInteger(floor) && floor > 0) url.hash = `sp-tools-${legacy[Math.min(floor, legacy.length) - 1]}`;
    if (url.hash) {
      url.searchParams.delete('group');
      url.searchParams.delete('sp');
      history.replaceState(history.state, '', url);
    }
  }
  input.value = (url.searchParams.get('q') || '').slice(0, input.maxLength);
  render();
  const initial = hashTarget();
  if (initial) {
    reveal(initial);
    const visibleTarget = initial.closest('[hidden]') ? document.getElementById(overview.hash.slice(1)) : initial;
    visibleTarget.scrollIntoView({ behavior: 'instant' });
  }
}
