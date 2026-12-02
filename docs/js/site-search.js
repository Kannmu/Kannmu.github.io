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
  let updateFrame = null, renderedQuery, renderedState;

  async function loadLookup() {
    const [{ buildArticleSearch, findArticles }, entries] = await Promise.all([
      import('./article-search.mjs'),
      import(dialog.dataset.jsonModule || './fetch-json.mjs')
        .then(({ fetchJson }) => fetchJson(dialog.dataset.index)),
    ]);
    const index = buildArticleSearch(entries);
    return (query) => findArticles(index, query, lang);
  }

  function cancelUpdate() {
    if (updateFrame === null) return;
    cancelAnimationFrame(updateFrame);
    updateFrame = null;
  }

  function scheduleUpdate() {
    if (updateFrame !== null) return;
    updateFrame = requestAnimationFrame(() => {
      updateFrame = null;
      updateResults();
    });
  }

  const setStatus = (text) => { if (status.textContent !== text) status.textContent = text; };

  function updateResults({ retrying = false } = {}) {
    cancelUpdate();
    if (!dialog.open || composing) return;
    const query = input.value.trim();
    const state = !query ? 'empty' : lookup ? 'ready' : failed && !retrying ? 'failed' : 'loading';
    if (state === 'loading' && !request) {
      failed = false;
      request = loadLookup()
        .then((search) => { lookup = search; })
        .catch(() => { failed = true; })
        .finally(() => { request = undefined; updateResults(); });
    }
    if (query === renderedQuery && state === renderedState) return;
    if (query !== renderedQuery) {
      const url = new URL(archiveURL);
      if (query) url.searchParams.set('q', query);
      archive.href = url.href;
    }
    renderedQuery = query;
    renderedState = state;
    retry.hidden = state !== 'failed';
    if (state === 'loading') results.setAttribute('aria-busy', 'true');
    else results.removeAttribute('aria-busy');
    if (state !== 'ready') {
      if (results.firstChild) results.replaceChildren();
      setStatus(state === 'empty' ? '' : state === 'loading' ? (zh ? '正在载入文章索引…' : 'Loading articles…') :
        (zh ? '暂时无法搜索文章。' : 'Article search is temporarily unavailable.'));
      return;
    }
    const matches = lookup(query);
    const hits = matches.slice(0, 40);
    const fragment = document.createDocumentFragment();
    for (const entry of hits) {
      const item = document.createElement('div');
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
      if (entry.summary || (entry.lang && entry.lang !== lang)) {
        const badge = document.createElement('span');
        badge.className = 'note-card__tag';
        badge.textContent = entry.summary ? (zh ? '英文摘要' : 'English summary') :
          entry.lang === 'zh-CN' ? 'Chinese original' : '英文原文';
        link.append(badge);
      }
      const meta = document.createElement('div');
      meta.className = 'search-result__meta';
      const type = document.createElement('span');
      type.className = 'note-card__tag';
      type.textContent = types[entry.type] || types.article;
      meta.append(type);
      link.append(meta);
      item.append(link);
      fragment.append(item);
    }
    results.replaceChildren(fragment);
    setStatus(matches.length === 0 ? (zh ? '没有找到匹配的文章。' : 'No matching articles.') :
      matches.length > hits.length ? (zh ? `显示前 ${hits.length} 篇，共 ${matches.length} 篇。` : `Showing ${hits.length} of ${matches.length} articles.`) :
      zh ? `找到 ${hits.length} 篇文章。` : `${hits.length} ${hits.length === 1 ? 'article' : 'articles'} found.`);
  }

  function openSearch(trigger = document.activeElement) {
    if (dialog.open) return;
    opener = trigger;
    document.dispatchEvent(new Event('article-search:open'));
    dialog.showModal();
    document.body.classList.add('no-scroll');
    updateResults({ retrying: true });
  }

  input.addEventListener('input', (event) => { if (!composing && !event.isComposing) scheduleUpdate(); });
  input.addEventListener('compositionstart', () => { composing = true; cancelUpdate(); });
  input.addEventListener('compositionend', () => { composing = false; scheduleUpdate(); });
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
    if (dialog.open) return;
    cancelUpdate();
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
