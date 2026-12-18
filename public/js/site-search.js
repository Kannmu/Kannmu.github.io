const dialog = document.getElementById('searchPage');
if (dialog && typeof dialog.showModal === 'function') setupSearch(dialog);

function setupSearch(dialog) {
  dialog.dataset.searchReady = '';
  const input = dialog.querySelector('#search-input');
  const results = dialog.querySelector('#search-results');
  const status = dialog.querySelector('#search-status');
  const retry = dialog.querySelector('[data-search-retry]');
  const archive = dialog.querySelector('[data-search-archive]');
  const archiveURL = new URL(archive.href);
  const lang = document.documentElement.lang;
  const zh = lang === 'zh-CN';
  const types = zh ? { dataset: '下载 JSON', article: '文章', tool: '工具', game: '游戏', gym: '训练场', portfolio: '摄影' } :
    { dataset: 'Download JSON', article: 'Article', tool: 'Tool', game: 'Game', gym: 'Gym', portfolio: 'Photography' };
  let lookup, request, failed = false, composing = dialog.hasAttribute('data-composing');
  let updateFrame = null, renderedQuery, renderedState;

  // Failed imports stay in the browser module map. Retry just the failed URL,
  // preserving fingerprints and any sibling request still running or resolved.
  function dependency(path) {
    const url = new URL(path, import.meta.url);
    let pending, attempts = 0;
    return () => pending ??= import(url.href).catch(error => {
      pending = undefined;
      url.searchParams.set('retry', ++attempts);
      throw error;
    });
  }
  const searchModule = dependency('./article-search.mjs');
  const jsonModule = dependency(dialog.dataset.jsonModule || './fetch-json.mjs');

  let indexRequest;
  async function loadLookup() {
    // Keep the index in flight if only the ranking module needs retrying.
    indexRequest ??= jsonModule().then(({ fetchJson }) => fetchJson(dialog.dataset.index))
      .catch(error => { indexRequest = undefined; throw error; });
    const [{ buildArticleSearch, findArticles }, entries] = await Promise.all([searchModule(), indexRequest]);
    indexRequest = undefined;
    const downloads = entries.filter(entry => entry.dataset).map(entry => ({
      ...entry, type: 'dataset', note: `data:${entry.note}`, url: entry.dataset, has_translation: false,
      title: `${zh ? '下载' : 'Download'} ${entry.title}`, subtitle: entry.dataset,
      keywords: `${entry.keywords} 数据集 下载 xiazai shujuji dataset download json`,
    }));
    const index = buildArticleSearch([...entries, ...downloads]);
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
    results.scrollTop = 0;
    renderedQuery = query;
    renderedState = state;
    const matches = state === 'ready' ? lookup(query) : [];
    const archiveTarget = new URL(archiveURL);
    // The archive can also serve as a fallback if the site index fails to load.
    if (state === 'failed' || matches.some(({ type }) => type === 'article')) {
      archiveTarget.searchParams.set('q', query);
    }
    archive.href = archiveTarget.href;
    retry.hidden = state !== 'failed';
    if (state === 'loading') results.setAttribute('aria-busy', 'true');
    else results.removeAttribute('aria-busy');
    if (state !== 'ready') {
      if (results.firstChild) results.replaceChildren();
      setStatus(state === 'empty' ? '' : state === 'loading' ? (zh ? '正在载入搜索索引…' : 'Loading search index…') :
        (zh ? '暂时无法搜索。' : 'Search is temporarily unavailable.'));
      return;
    }
    const hits = matches.slice(0, 40);
    const fragment = document.createDocumentFragment();
    for (const entry of hits) {
      const item = document.createElement('li');
      item.className = 'search-result';
      const link = document.createElement('a');
      link.href = entry.url;
      if (entry.type === 'dataset') link.download = entry.url.split('/').slice(-2).join('-');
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
    setStatus(matches.length === 0 ? (zh ? '没有找到结果。' : 'No results found.') :
      matches.length > hits.length ? (zh ? `显示前 ${hits.length} 条，共 ${matches.length} 条。` : `Showing ${hits.length} of ${matches.length} results.`) :
      zh ? `找到 ${hits.length} 条结果。` : `${hits.length} ${hits.length === 1 ? 'result' : 'results'} found.`);
  }

  if (dialog.closedBy !== 'any') {
    import('../tools/shared/dialog-events.mjs').then(({ bindDialogDismiss }) => {
      bindDialogDismiss(dialog, () => { if (!composing) dialog.close(); });
    }).catch(() => {}); // Native close button and Escape remain available offline.
  }
  dialog.addEventListener('site-search:open', () => updateResults({ retrying: true }));
  if (dialog.open) updateResults();

  input.addEventListener('input', (event) => { if (!composing && !event.isComposing) scheduleUpdate(); });
  input.addEventListener('compositionstart', () => { composing = true; cancelUpdate(); });
  input.addEventListener('compositionend', () => { composing = false; scheduleUpdate(); });
  input.form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (composing) return;
    updateResults({ retrying: true });
    results.querySelector('a')?.click();
  });
  retry.addEventListener('click', () => { input.focus(); updateResults({ retrying: true }); });
  dialog.addEventListener('cancel', (event) => { if (composing) event.preventDefault(); });
  dialog.addEventListener('keydown', (event) => {
    if (event.isComposing || composing || event.defaultPrevented) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const down = event.key === 'ArrowDown';
      let next;
      if (event.target === input && down) {
        if (updateFrame !== null) updateResults();
        next = results.querySelector('a');
      } else if (results.contains(event.target)) {
        const row = event.target.closest('li');
        next = down ? row?.nextElementSibling?.firstElementChild : row?.previousElementSibling?.firstElementChild ?? input;
      }
      if (next) { event.preventDefault(); next.focus(); }
      return;
    }
    if (event.key !== 'Escape') return;
    // A native search field may consume Escape to clear its value first.
    event.preventDefault();
    dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    cancelUpdate();
    composing = false;
  });
}
