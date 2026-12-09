(() => {
  'use strict';
  const header = document.getElementById('siteHeader');
  const nav = document.getElementById('siteNav');
  const burger = document.getElementById('navBurger');
  if (!header || !nav || !burger) return;

  const mobile = matchMedia('(max-width: 1023px)');
  const firstLink = nav.querySelector('a');
  const native = 'popover' in HTMLElement.prototype;
  const expanded = () => burger.getAttribute('aria-expanded') === 'true';

  function setExpanded(open) {
    header.classList.toggle('nav-open', open);
    burger.setAttribute('aria-expanded', String(open));
  }

  function closeMenu() {
    if (native && nav.matches(':popover-open')) nav.hidePopover();
    else if (!native) setExpanded(false);
  }

  if (native) {
    // Keep the explicit state for the button icons and browsers' accessibility trees.
    nav.addEventListener('beforetoggle', (event) => setExpanded(event.newState === 'open'));
  } else {
    burger.addEventListener('click', () => {
      setExpanded(!expanded());
      if (expanded()) firstLink?.focus();
    });
    document.addEventListener('pointerdown', (event) => {
      if (expanded() && !nav.contains(event.target) && !burger.contains(event.target)) closeMenu();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.isComposing && expanded()) {
        event.preventDefault();
        closeMenu();
        burger.focus();
      }
    });
  }

  // Give the next control a clear view when keyboard focus leaves the disclosure.
  function closeOnBlur({ relatedTarget }) {
    if (!expanded()) return;
    const closeIfOutside = (target) => {
      if (expanded() && !nav.contains(target) && target !== burger) closeMenu();
    };
    if (relatedTarget) closeIfOutside(relatedTarget);
    // WebKit can omit the next target when Tab leaves the document.
    else requestAnimationFrame(() => closeIfOutside(document.activeElement));
  }
  nav.addEventListener('focusout', closeOnBlur);
  burger.addEventListener('focusout', closeOnBlur);
  nav.addEventListener('click', (event) => {
    if (expanded() && event.target.closest('a')) closeMenu();
  });
  document.addEventListener('article-search:open', closeMenu);

  function syncLayout() {
    if (mobile.matches) {
      burger.hidden = false;
      // Move focus before CSS or the popover hides the desktop links.
      if (nav.contains(document.activeElement)) burger.focus();
      if (native) {
        nav.setAttribute('popover', 'auto');
        firstLink?.setAttribute('autofocus', '');
        burger.setAttribute('popovertarget', nav.id);
      }
      header.classList.add('nav-compact');
    } else {
      const focused = document.activeElement;
      header.classList.remove('nav-compact');
      if (native) {
        // Removing the attribute also closes a popover already in the top layer.
        burger.removeAttribute('popovertarget');
        firstLink?.removeAttribute('autofocus');
        nav.removeAttribute('popover');
      }
      setExpanded(false);
      if (nav.contains(focused)) {
        if (document.activeElement !== focused) focused.focus();
      } else if (focused === burger) firstLink?.focus();
      burger.hidden = true;
    }
  }
  header.classList.add('nav-ready');
  document.documentElement.classList.add('site-nav-ready');
  syncLayout();
  if (mobile.addEventListener) mobile.addEventListener('change', syncLayout);
  else mobile.addListener(syncLayout);
})();
