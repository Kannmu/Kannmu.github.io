// The seven keys never move into the reading pane. With scripts blocked the
// full, anchored sections stay readable in document order.
(() => {
  const main = document.currentScript.parentElement;
  const keys = main.querySelector('.profile-keys');
  const controls = [...keys.querySelectorAll('[aria-controls]')];
  function show(id) {
    for (const key of controls) {
      const panel = document.getElementById(key.getAttribute('aria-controls'));
      const open = panel.id === id;
      panel.hidden = !open;
      key.setAttribute('aria-expanded', String(open));
    }
  }
  function follow() {
    const id = location.hash.slice(1);
    const target = document.getElementById(id) || document.getElementById(id.replace(/^sp-about-/, ''));
    show(target?.closest('.profile-panel')?.id);
    if (target?.closest('.profile-panel')) target.scrollIntoView();
  }
  keys.addEventListener('click', event => {
    const key = event.target.closest('button');
    if (key) show(key.getAttribute('aria-expanded') === 'true' ? null : key.getAttribute('aria-controls'));
  });
  keys.hidden = false;
  follow();
  window.addEventListener('hashchange', follow);
  // A second visit to the current fragment does not fire hashchange.
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (link?.hash && link.hash === location.hash) follow();
  });
})();
