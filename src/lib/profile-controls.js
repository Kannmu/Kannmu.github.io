// The document owns navigation and history. Indicate the section at the reading edge.
(() => {
  const keys = document.querySelector('.profile-keys');
  const sections = [...keys.querySelectorAll('a')].map(link => ({
    link, target: document.getElementById(link.hash.slice(1)),
  }));
  let current;
  let frame;
  function update() {
    frame = 0;
    // A short last section may never reach the reading edge, even at maximum scroll.
    const atEnd = scrollY + innerHeight >= document.documentElement.scrollHeight - 1;
    const line = Math.max(keys.offsetHeight + 40, Math.min(240, innerHeight * .25));
    const active = atEnd ? sections.at(-1) : sections.findLast(({ target }) => target.getBoundingClientRect().top <= line) ?? sections[0];
    if (current === active.link) return;
    current?.removeAttribute('aria-current');
    current = active.link;
    current.setAttribute('aria-current', 'location');
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  // Older bookmarks used sp-about- prefixes even for sections without alias IDs.
  function legacyAnchor() {
    const id = location.hash.slice(1);
    if (id.startsWith('sp-about-') && !document.getElementById(id)) {
      document.getElementById(id.slice('sp-about-'.length))?.scrollIntoView();
    }
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('hashchange', legacyAnchor);
  legacyAnchor();
  schedule();
})();
