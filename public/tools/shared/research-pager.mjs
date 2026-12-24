// Pair with research/pager.html. The caller still owns results and their status text.
export function createResearchPager(pager, { heading, format, render, size = 20 }) {
  const previous = pager.querySelector('[data-prev]');
  const next = pager.querySelector('[data-next]');
  const label = pager.querySelector('[data-page]');
  let page = 1;
  let pages = 1;

  function update(total) {
    pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(page, pages);
    pager.hidden = pages <= 1;
    previous.disabled = page <= 1;
    next.disabled = page >= pages;
    label.textContent = `${format(page)} / ${format(pages)}`;
    const start = (page - 1) * size;
    return { start, end: Math.min(start + size, total) };
  }

  function navigate(offset) {
    const target = page + offset;
    if (target < 1 || target > pages) return;
    page = target;
    render();
    heading.focus();
  }

  previous.addEventListener('click', () => navigate(-1));
  next.addEventListener('click', () => navigate(1));
  return { update, reset() { page = 1; } };
}

export function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export function link(href, ...label) {
  const node = el('a');
  node.href = href;
  node.append(...label);
  return node;
}
export function isHttpLink(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function updateJournalQuery(q) {
  const url = new URL(window.location.href);
  if (q) url.searchParams.set('q', q); else url.searchParams.delete('q');
  if (url.href !== window.location.href) window.history.replaceState(null, '', url);
  const languageLink = document.querySelector('[data-tool-language]');
  if (languageLink) {
    const alternate = new URL(languageLink.href);
    if (q) alternate.searchParams.set('q', q); else alternate.searchParams.delete('q');
    languageLink.href = alternate.href;
  }
}
