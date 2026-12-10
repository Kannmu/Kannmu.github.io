import { bindMechanicalClickSounds, bindSoundToggles } from '../tools/shared/ui-sound.mjs';
import { isEditableTarget, moveFocus } from '../tools/shared/ui-controls.mjs';
import { bindDialogDismiss } from '../tools/shared/dialog-events.mjs';

bindSoundToggles();
bindMechanicalClickSounds();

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
  const types = zh ? { article: '文章', tool: '工具', game: '游戏', gym: '训练场', portfolio: '摄影' } :
    { article: 'Article', tool: 'Tool', game: 'Game', gym: 'Gym', portfolio: 'Photography' };
  let lookup, request, failed = false, opener, composing = false;
  let updateFrame = null, renderedQuery, renderedState, activeResult = null;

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

  function resultLinks() {
    return [...results.querySelectorAll('a[href]')];
  }

  function clearActiveResult() {
    if (!activeResult) return;
    activeResult.removeAttribute('data-search-active');
    activeResult = null;
  }

  function setActiveResult(link) {
    clearActiveResult();
    if (!link) return;
    activeResult = link;
    link.dataset.searchActive = 'true';
    link.focus();
    link.scrollIntoView?.({ block: 'nearest' });
  }

  function moveResultFocus(delta) {
    const links = resultLinks();
    if (!links.length) return false;
    const current = document.activeElement;
    const index = links.indexOf(activeResult || current);
    const next = index < 0 ? links[delta < 0 ? links.length - 1 : 0] : moveFocus(links, links[index], delta);
    if (!next) return false;
    setActiveResult(next);
    return true;
  }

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
    renderedQuery = query;
    renderedState = state;
    clearActiveResult();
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

  function openSearch(trigger = document.activeElement) {
    if (dialog.open) {
      input.focus();
      input.select();
      return;
    }
    opener = trigger;
    document.dispatchEvent(new Event('article-search:open'));
    dialog.showModal();
    document.body.classList.add('no-scroll');
    input.focus();
    updateResults({ retrying: true });
  }

  input.setAttribute('aria-keyshortcuts', '/ Control+K Meta+K');
  input.addEventListener('input', (event) => { if (!composing && !event.isComposing) scheduleUpdate(); });
  input.addEventListener('compositionstart', () => { composing = true; cancelUpdate(); });
  input.addEventListener('compositionend', () => { composing = false; scheduleUpdate(); });
  input.form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (activeResult && document.activeElement === activeResult) activeResult.click();
    else updateResults({ retrying: true });
  });
  retry.addEventListener('click', () => { input.focus(); updateResults({ retrying: true }); });
  openButton?.addEventListener('click', () => openSearch(openButton));
  if (openButton) openButton.hidden = false;
  bindDialogDismiss(dialog, () => { if (!composing) dialog.close(); });
  dialog.addEventListener('keydown', (event) => {
    if (event.isComposing || composing) return;
    if (event.key === 'ArrowDown') {
      if (moveResultFocus(1)) event.preventDefault();
      return;
    }
    if (event.key === 'ArrowUp') {
      if (moveResultFocus(-1)) event.preventDefault();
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
    clearActiveResult();
    document.body.classList.remove('no-scroll');
    if (opener && opener !== document.body && opener.getClientRects().length) opener.focus();
    else if (opener !== document.body) openButton?.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || document.querySelector('dialog[open]') && !dialog.open) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && key === 'k') {
      event.preventDefault();
      openSearch();
      return;
    }
    if (dialog.open || key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
        event.isComposing || isEditableTarget(event.target)) return;
    event.preventDefault();
    openSearch();
  });
}
