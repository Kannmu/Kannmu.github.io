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
