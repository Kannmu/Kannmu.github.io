const dialog = document.getElementById('searchPage');
if (dialog && typeof dialog.showModal === 'function') setupSearch(dialog);

function setupSearch(dialog) {
  const input = dialog.querySelector('#search-input');
  const openButton = document.getElementById('searchOpen');
  const results = dialog.querySelector('#search-results');
  const status = dialog.querySelector('#search-status');
  const retry = dialog.querySelector('[data-search-retry]');
  const archive = dialog.querySelector('[data-search-archive]');
  const archiveURL = new URL(archive.href);
  const lang = document.documentElement.lang;
  const zh = lang === 'zh-CN';
  const types = zh ? { article: '文章', tool: '工具', game: '游戏', portfolio: '作品' } :
    { article: 'Article', tool: 'Tool', game: 'Game', portfolio: 'Portfolio' };
  let lookup, request, failed = false, opener, composing = false;

  async function loadLookup() {
    const [{ buildArticleSearch, findArticles }, entries] = await Promise.all([
      import('./article-search.mjs'),
      import(dialog.dataset.jsonModule || './fetch-json.mjs')
        .then(({ fetchJson }) => fetchJson(dialog.dataset.index)),
    ]);
    const index = buildArticleSearch(entries);
    return (query) => findArticles(index, query, lang);
  }

  function updateResults({ retrying = false } = {}) {
    if (!dialog.open || composing) return;
    const query = input.value.trim();
    const url = new URL(archiveURL);
    if (query) url.searchParams.set('q', query);
    archive.href = url.href;
    results.replaceChildren();
    retry.hidden = true;
    results.removeAttribute('aria-busy');
    if (!query) { status.textContent = ''; return; }
    if (!lookup) {
      if (failed && !retrying) {
        status.textContent = zh ? '暂时无法搜索。' : 'Site search is temporarily unavailable.';
        retry.hidden = false;
        return;
      }
      status.textContent = zh ? '正在载入搜索索引…' : 'Loading search index…';
      results.setAttribute('aria-busy', 'true');
      if (!request) {
        request = loadLookup()
          .then((search) => { lookup = search; failed = false; })
          .catch(() => { failed = true; })
          .finally(() => { request = undefined; updateResults(); });
      }
      return;
    }
    const matches = lookup(query);
    const hits = matches.slice(0, 40);
    status.textContent = matches.length === 0 ? (zh ? '没有找到匹配结果。' : 'No matching results.') :
      matches.length > hits.length ? (zh ? `显示前 ${hits.length} 项，共 ${matches.length} 项。` : `Showing ${hits.length} of ${matches.length} results.`) :
      zh ? `找到 ${hits.length} 项结果。` : `${hits.length} ${hits.length === 1 ? 'result' : 'results'} found.`;

    for (const entry of hits) {
      const item = document.createElement('li');
      item.className = 'search-result';
      const link = document.createElement('a');
      link.href = entry.url;
      if (entry.has_translation && entry.lang === 'en') {
        const destination = new URL(link.href);
        destination.searchParams.set('lang', 'en');
        link.href = destination.href;
      }
      if (entry.lang) link.hreflang = entry.lang;
      const title = document.createElement('h2');
      if (entry.lang) title.lang = entry.lang;
      title.textContent = entry.title;
      link.append(title);
      if (entry.subtitle) {
        const description = document.createElement('p');
        if (entry.lang) description.lang = entry.lang;
        description.textContent = entry.subtitle;
        link.append(description);
      }
      const meta = document.createElement('div');
      meta.className = 'search-result__meta';
      const type = document.createElement('span');
      type.className = 'note-card__tag';
      type.textContent = types[entry.type] || types.article;
      meta.append(type);
      if (entry.summary || ((!entry.type || entry.type === 'article') && entry.lang && entry.lang !== lang)) {
        const edition = document.createElement('span');
        edition.textContent = entry.summary ? (zh ? '英文摘要' : 'English summary') :
          entry.lang === 'zh-CN' ? 'Chinese original' : '英文原文';
        meta.append(edition);
      }
      link.append(meta);
      item.append(link);
      results.append(item);
    }
  }

  function openSearch(trigger = document.activeElement) {
    if (dialog.open) return;
    opener = trigger;
    document.dispatchEvent(new Event('article-search:open'));
    dialog.showModal();
    document.body.classList.add('no-scroll');
    updateResults({ retrying: true });
  }

  input.addEventListener('input', (event) => { if (!event.isComposing) updateResults(); });
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => { composing = false; updateResults(); });
  input.form.addEventListener('submit', (event) => { event.preventDefault(); updateResults({ retrying: true }); });
  retry.addEventListener('click', () => { input.focus(); updateResults({ retrying: true }); });
  openButton?.addEventListener('click', () => openSearch(openButton));
  if (openButton) openButton.hidden = false;
  dialog.addEventListener('cancel', (event) => { if (composing) event.preventDefault(); });
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || composing) return;
    // A native search field may consume Escape to clear its value first.
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    composing = false;
    document.body.classList.remove('no-scroll');
    if (opener && opener !== document.body && opener.getClientRects().length) opener.focus();
    else if (opener !== document.body) openButton?.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || document.querySelector('dialog[open]') || event.key !== '/' || event.isComposing ||
        event.ctrlKey || event.metaKey || event.altKey || event.target.isContentEditable ||
        event.target.closest?.('input, textarea, select')) return;
    event.preventDefault();
    openSearch();
  });
}
