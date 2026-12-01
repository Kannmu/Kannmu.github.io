(() => {
  const placements = document.querySelectorAll('[data-manual-ad][data-ad-origin]');
  if (placements.length !== 1) return;

  const placement = placements[0];
  const unit = placement.querySelector('ins.adsbygoogle');
  if (placement.dataset.adOrigin !== location.origin || !unit) return;

  function requestAd() {
    if (placement.hasAttribute('data-ad-requested')) return;
    placement.setAttribute('data-ad-requested', '');
    const script = document.createElement('script');
    script.async = true;
    script.setAttribute('fetchpriority', 'low');
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(unit.dataset.adClient)}`;
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.push({});
    document.head.append(script);
  }

  // Wait for this editorial position, not for the load of the tool or article.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || !unit.offsetWidth) return;
      observer.disconnect();
      requestAd();
    }, { rootMargin: '240px 0px' });
    observer.observe(placement.querySelector('.ad-slot__frame'));
  } else if (unit.offsetWidth) {
    requestAd();
  }
})();
