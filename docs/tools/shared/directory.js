const toolbox = document.querySelector('[data-toolbox]');
const toc = toolbox?.querySelector('.toolbox-toc');
if (toc) {
  const form = toolbox.querySelector('.toolbox-search');
  const input = form.elements.q;
  const clear = form.querySelector('[data-clear]');
  const status = toolbox.querySelector('.toolbox-results');
  const empty = toolbox.querySelector('.toolbox-empty');
  const tocToggle = toolbox.querySelector('[data-toc-toggle]');
  const compact = matchMedia('(max-width: 760px)');
  const normalize = (value) => value.normalize('NFKC').toLowerCase();
<<<<<<< HEAD
  const links = new Map([...toc.querySelectorAll('[data-toc-link]')].map((link) => [link.hash, link]));
  const overview = links.get('#sp-tools-index');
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
      branch: item.querySelector('.toolbox-toc-sub'),
      button,
      label: button?.querySelector('[data-more-text]'),
      expanded: false,
      shelves: [...element.querySelectorAll('[data-shelf]')].map((shelf) => ({
        element: shelf,
        item: outlineLink(shelf).closest('li'),
        cards: [...shelf.querySelectorAll('[data-tool-card]')].map((card) => ({
          card,
          preview: card.hasAttribute('data-preview'),
          text: normalize(`${element.dataset.categoryTerms} ${shelf.dataset.categoryTerms} ${card.dataset.terms} ${card.textContent}`),
        })),
      })),
    };
  });
  const byElement = new Map(groups.map((group) => [group.element, group]));
  const byBranchToggle = new Map(groups.map((group) => [group.branchToggle, group]));
  let current = overview;
  let activeBranch;
  let frame = 0;
=======
  const alternate = document.querySelector('[data-site-language]');
  const alternateTarget = alternate ? new URL(alternate.href) : null;
  const groups = [...toolbox.querySelectorAll('[data-group]')].map((element) => {
    const title = element.querySelector('header').textContent;
    return { element, id: element.dataset.group,
      cards: [...element.querySelectorAll('[data-tool-card]')].map((card) => ({
        card,
        search: normalize(`${title} ${card.textContent} ${card.dataset.terms || ''}`),
      })),
    };
  });
>>>>>>> efc1ecd6cfd221164d85a20b51dffcefb542f14f

  function syncBranches() {
    for (const group of groups) {
      const open = group.branchChoice ?? (group === activeBranch);
      group.branch.hidden = !open;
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
    let next = nextGroup?.link ?? overview;
    // Several subcategories can share a row; highlight the one the reader chose.
    const selected = links.get(location.hash);
    const target = selected && hashTarget();
    if (target?.matches('[data-shelf]') && !target.hidden) {
      const top = target.getBoundingClientRect().top;
      if (top >= offset - 12 && top <= line) next = selected;
    }
    const branch = nextGroup ?? groups.find(({ element }) => !element.hidden);
    if (branch !== activeBranch) {
      activeBranch = branch;
      syncBranches();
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
    const terms = normalize(input.value.trim()).split(/\s+/).filter(Boolean);
    const searching = terms.length > 0;
    let total = 0;
    for (const group of groups) {
      let groupCount = 0;
      for (const shelf of group.shelves) {
        let visibleCount = 0;
        for (const { card, preview, text } of shelf.cards) {
          const matches = !searching || terms.every((term) => text.includes(term));
          card.hidden = !matches || (!searching && !group.expanded && !preview);
          if (!card.hidden) visibleCount++;
        }
        shelf.element.hidden = visibleCount === 0;
        shelf.element.style.setProperty('--shelf-size', Math.max(1, visibleCount));
        shelf.item.hidden = searching && visibleCount === 0;
        groupCount += visibleCount;
      }
      group.element.hidden = groupCount === 0;
      group.item.hidden = group.element.hidden;
      if (group.button) {
        group.button.hidden = searching;
        group.button.setAttribute('aria-expanded', String(group.expanded));
        group.label.textContent = group.expanded ? toolbox.dataset.lessLabel
          : toolbox.dataset.moreLabel.replace('{count}', group.button.dataset.more);
      }
      total += groupCount;
    }
    clear.hidden = input.value.length === 0;
<<<<<<< HEAD
    empty.hidden = !searching || total !== 0;
    status.hidden = !searching;
    status.textContent = toolbox.dataset.resultsLabel.replace('{count}', total);
    scheduleOutline();
  }

  function setTocOpen(open) {
    toc.hidden = !open;
    tocToggle.setAttribute('aria-expanded', String(open));
  }

  function writeQuery() {
    const url = new URL(location.href);
    const query = input.value.trim();
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    url.searchParams.delete('group');
    url.searchParams.delete('sp');
    url.hash = '';
    if (url.href !== location.href) history.replaceState(history.state, '', url);
=======
    empty.hidden = total !== 0;
    status.hidden = group === 'all' && terms.length === 0;
    status.textContent = (toolbox.dataset.resultsLabel || '{count} 项工具').replace('{count}', total);
    if (alternateTarget) alternate.href = setSearch(new URL(alternateTarget)).href;
  };

  function setSearch(url) {
    if (group === 'all') url.searchParams.delete('group');
    else url.searchParams.set('group', group);
    const query = input.value.trim();
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    return url;
  }

  function readLocation() {
    const params = new URLSearchParams(location.search);
    const selected = params.get('group');
    group = groups.some(({ id }) => id === selected) ? selected : 'all';
    input.value = (params.get('q') || '').slice(0, input.maxLength);
    render();
  }

  function updateLocation(push = false) {
    const url = setSearch(new URL(location.href));
    url.searchParams.delete('sp');
    url.hash = '';
    if (url.href !== location.href) {
      history[push ? 'pushState' : 'replaceState'](history.state, '', url);
    }
>>>>>>> efc1ecd6cfd221164d85a20b51dffcefb542f14f
    render();
  }

  function readQuery() {
    const next = (new URLSearchParams(location.search).get('q') || '').slice(0, input.maxLength);
    if (input.value !== next) {
      input.value = next;
      render();
    }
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
<<<<<<< HEAD
  toc.addEventListener('click', (event) => {
    const group = byBranchToggle.get(event.target.closest('[data-toc-branch]'));
    if (group) {
      group.branchChoice = group.branch.hidden;
      syncBranches();
      return;
    }
    const link = event.target.closest('[data-toc-link]');
    if (!link || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (link === overview && input.value) {
      input.value = '';
      writeQuery();
    }
    const target = document.getElementById(link.hash.slice(1));
    reveal(target);
    const branch = byElement.get(target.closest('[data-group]'));
    if (branch) {
      branch.branchChoice = undefined;
      activeBranch = branch;
      syncBranches();
    }
    if (compact.matches) setTocOpen(false);
    target.focus({ preventScroll: true });
  });
  tocToggle.addEventListener('click', () => setTocOpen(toc.hidden));
  toc.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && compact.matches) {
      setTocOpen(false);
      tocToggle.focus();
    }
  });
  compact.addEventListener('change', () => { setTocOpen(!compact.matches); scheduleOutline(); });
  input.addEventListener('input', writeQuery);
=======
  function onSearch(event) {
    if (!event.isComposing) updateLocation();
  }
  input.addEventListener('input', onSearch);
  input.addEventListener('compositionend', onSearch);
>>>>>>> efc1ecd6cfd221164d85a20b51dffcefb542f14f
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

  form.hidden = false;
  tocToggle.hidden = false;
  for (const { branchToggle } of groups) branchToggle.hidden = false;
  syncBranches();
  setTocOpen(!compact.matches);
  input.value = (new URLSearchParams(location.search).get('q') || '').slice(0, input.maxLength);
  render();

  // Migrate old group-filter and directory-position URLs to real anchors.
  const url = new URL(location.href);
  if (!url.hash && !input.value.trim()) {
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
  const initial = hashTarget();
  if (initial) {
    reveal(initial);
    if (!initial.closest('[hidden]')) initial.scrollIntoView({ behavior: 'instant' });
  }
}
