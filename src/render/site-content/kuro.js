// A single, stable portrait. Playback upgrades the image in place.
export default function presence(place, zh) {
  const labels={
    home:zh?'听 Kuro 介绍网站':'Hear Kuro introduce the site',
    about:zh?'听 Kuro 介绍本站':'Meet Kuro',
    error:zh?'这里什么都没有。':'There’s nothing here.',
  };
  return `<div class="kr-presence kr-${place}">
    <button type="button" class="kr-call" data-kuro-intro="${place}" aria-label="${labels[place]}" title="${labels[place]}">
      <span class="kr-projection"><span class="kr-face"><img width="320" height="320" alt="Kuro" src="/js/kuro/poster.webp"></span><i class="kr-wave" aria-hidden="true"></i></span>
      ${place==='home'?'':`<span class="kr-note">${labels[place]}</span>`}
    </button>
  </div>`;
}
