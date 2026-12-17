(() => {
  const button = document.getElementById('searchOpen');
  const dialog = document.getElementById('searchPage');
  if (typeof dialog?.showModal !== 'function') return;
  const input = dialog.querySelector('#search-input');
  // Composition can start while the results module is still in flight.
  input.addEventListener('compositionstart', () => { dialog.dataset.composing = ''; });
  input.addEventListener('compositionend', () => { delete dialog.dataset.composing; });
  let opener;
  function open(trigger = document.activeElement) {
    if (dialog.open) return;
    opener = trigger;
    document.dispatchEvent(new Event('article-search:open'));
    dialog.showModal();
    document.body.classList.add('no-scroll');
    dialog.dispatchEvent(new Event('site-search:open'));
  }
  button.addEventListener('click', () => open(button));
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    delete dialog.dataset.composing;
    document.body.classList.remove('no-scroll');
    if (opener && opener !== document.body && opener.getClientRects().length) opener.focus();
    else if (opener !== document.body) button.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'k') {
      if (document.querySelector('dialog[open]:not(#searchPage)')) return;
      event.preventDefault();
      if (!event.repeat) dialog.open ? dialog.close() : open();
      return;
    }
    if (dialog.open || document.querySelector('dialog[open]') || event.key !== '/' ||
        event.ctrlKey || event.metaKey || event.altKey || event.target.isContentEditable ||
        event.target.closest?.('input, textarea, select')) return;
    event.preventDefault();
    open();
  });
  // Don't reload the page if Enter arrives before the results module.
  dialog.querySelector('search form').addEventListener('submit', (event) => event.preventDefault());
  button.hidden = false;
})();
