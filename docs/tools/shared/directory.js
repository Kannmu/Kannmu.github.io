const toolbox = document.querySelector('[data-toolbox]');
if (toolbox) {
  const form = toolbox.querySelector('form');
  const input = form.elements.q;
  const clear = toolbox.querySelector('[data-clear]');
  const status = toolbox.querySelector('.toolbox-results');
  const empty = toolbox.querySelector('.toolbox-empty');
  const filters = [...toolbox.querySelectorAll('[data-filter]')];
  const normalize = (value) => value.normalize('NFKC').toLowerCase();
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

  let group = 'all';
  const render = () => {
    const terms = normalize(input.value.trim()).split(/\s+/).filter(Boolean);
    let total = 0;
    for (const { id, element, cards } of groups) {
      let count = 0;
      for (const { card, search } of cards) {
        const visible = (group === 'all' || id === group) && terms.every((term) => search.includes(term));
        card.hidden = !visible;
        if (visible) count++;
      }
      element.hidden = count === 0;
      total += count;
    }
    for (const link of filters) {
      if (link.dataset.filter === group) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
    clear.hidden = input.value.length === 0;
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
    render();
  }

  for (const link of filters) link.addEventListener('click', (event) => {
    if (event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    group = link.dataset.filter;
    updateLocation(true);
  });
  function onSearch(event) {
    if (!event.isComposing) updateLocation();
  }
  input.addEventListener('input', onSearch);
  input.addEventListener('compositionend', onSearch);
  form.addEventListener('submit', (event) => event.preventDefault());
  clear.addEventListener('click', () => {
    input.value = '';
    updateLocation();
    input.focus();
  });
  toolbox.querySelector('[data-reset]').addEventListener('click', () => {
    input.value = '';
    group = 'all';
    updateLocation(true);
    input.focus();
  });
  window.addEventListener('popstate', readLocation);

  form.hidden = false;
  readLocation();
  const floor = Number(new URLSearchParams(location.search).get('sp'));
  if (!location.hash && !input.value && group === 'all' && Number.isInteger(floor) && floor > 0) {
    // Old share links used positions in the directory before categories were reordered.
    const legacyAnchors = ['index', 'visual', 'generative', 'index', 'data', 'life'];
    const anchor = legacyAnchors[Math.min(floor, legacyAnchors.length) - 1];
    toolbox.querySelector(`#sp-tools-${anchor}`)?.scrollIntoView();
  }
}
