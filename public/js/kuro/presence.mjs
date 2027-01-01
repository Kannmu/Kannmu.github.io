// Authored placements only. Both the static shell and event commentators use
// this same button; the player replaces its image, never the host element.
export function portrait(place,zh) {
  const labels={
    home:zh?'听 Kuro 介绍网站':'Hear Kuro introduce the site',
    about:zh?'听 Kuro 介绍本站':'Meet Kuro',
    error:zh?'这里什么都没有。':'There’s nothing here.',
  };
  const label=labels[place]??(zh?'听 Kuro 讲解':'Listen to Kuro');
  const note=['about','error','tip'].includes(place);
  return `<button type="button" class="kr-call" ${place==='tip'?'':`data-kuro-intro="${place}"`} aria-label="${label}" title="${label}">
    <span class="kr-projection"><span class="kr-face"><img width="320" height="320" alt="Kuro" src="/js/kuro/poster.webp"${place==='help'?' loading="lazy"':''}></span><i class="kr-wave" aria-hidden="true"></i></span>
    ${note?`<span class="kr-note">${labels[place]??''}</span>`:''}
  </button>`;
}

export function inView(el) {
  const rect=el.getBoundingClientRect();
  return !document.hidden && !document.prerendering && !document.querySelector('dialog[open]') &&
    rect.width>0 && rect.bottom>0 && rect.top<innerHeight;
}
export function quiet() {
  try { if(localStorage.getItem('kannmu-tools:kuro:muted')==='true') return true; } catch { /* optional */ }
  return navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType) ||
    document.querySelector('[data-site-sound]')?.getAttribute('aria-pressed')==='false' || window.top!==window;
}
